<?php

declare(strict_types=1);

namespace App\Tests\Integration\Infrastructure\Persistence\Doctrine\Appointment\Repository;

use App\Domain\Appointment\Entity\SlotLock;
use App\Domain\Appointment\Repository\SlotLockRepositoryInterface;
use App\Domain\Appointment\Enum\AppointmentModality;
use App\Domain\Appointment\Id\SlotLockId;
use App\Domain\Appointment\ValueObject\TimeSlot;
use App\Tests\Helper\IntegrationTestCase;
use App\Tests\Helper\UsesUtcInstants;

final class DoctrineSlotLockRepositoryTest extends IntegrationTestCase
{
    use UsesUtcInstants;

    private SlotLockRepositoryInterface $repository;

    protected function setUp(): void
    {
        parent::setUp();
        // The active-lock queries compare against this instant. Frozen before the repository
        // is resolved, since it takes the clock at construction.
        $this->freezeClock('2026-05-30 09:00:00');
        $this->repository = self::getContainer()->get(SlotLockRepositoryInterface::class);
    }

    public function testSaveAndFindByLockToken(): void
    {
        $lock = SlotLock::create(
            id: SlotLockId::generate(),
            timeSlot: TimeSlot::create(self::utc('2026-06-02 09:00:00'), 50),
            modality: AppointmentModality::ONLINE,
            lockToken: 'test-lock-token-123',
            ttlSeconds: 600,
            now: self::utc('2026-05-30 08:55:00'),
        );
        $this->repository->save($lock);

        $this->entityManager->clear();

        $found = $this->repository->findByLockToken('test-lock-token-123');

        $this->assertNotNull($found);
        $this->assertTrue($lock->getId()->equals($found->getId()));
        $this->assertSame(hash('sha256', 'test-lock-token-123'), $found->getLockToken());
        $this->assertSame(AppointmentModality::ONLINE, $found->getModality());
    }

    public function testFindByLockTokenNonExistentReturnsNull(): void
    {
        $result = $this->repository->findByLockToken('nonexistent-token');
        $this->assertNull($result);
    }

    public function testFindActiveByTimeSlotReturnsActiveLock(): void
    {
        $durationMinutes = self::getContainer()->getParameter('app.appointment_duration_minutes');

        $activeLock = SlotLock::create(
            id: SlotLockId::generate(),
            timeSlot: TimeSlot::create(self::utc('2026-06-02 09:00:00'), $durationMinutes),
            modality: AppointmentModality::ONLINE,
            lockToken: 'active-token',
            ttlSeconds: 600,
            now: self::utc('2026-05-30 08:55:00'),
        );
        $this->repository->save($activeLock);

        $found = $this->repository->findActiveByTimeSlot(
            $activeLock->getTimeSlot()->getStartTime(),
            $activeLock->getTimeSlot()->getEndTime(),
        );

        $this->assertNotNull($found);
        $this->assertTrue($activeLock->getId()->equals($found->getId()));
    }

    public function testFindActiveByTimeSlotIgnoresExpiredLock(): void
    {
        $durationMinutes = self::getContainer()->getParameter('app.appointment_duration_minutes');

        $expiredLock = SlotLock::reconstitute(
            id: SlotLockId::generate(),
            timeSlot: TimeSlot::create(self::utc('2026-06-02 10:00:00'), $durationMinutes),
            modality: AppointmentModality::ONLINE,
            lockToken: 'expired-token',
            createdAt: self::utc('2026-05-30 08:40:00'),
            expiresAt: self::utc('2026-05-30 08:50:00'),
        );
        $this->repository->save($expiredLock);

        $found = $this->repository->findActiveByTimeSlot(
            $expiredLock->getTimeSlot()->getStartTime(),
            $expiredLock->getTimeSlot()->getEndTime(),
        );

        $this->assertNull($found);
    }

    public function testFindActiveByTimeSlotReturnsOneOfTwoLocksOverlappingTheWindow(): void
    {
        $durationMinutes = self::getContainer()->getParameter('app.appointment_duration_minutes');

        // A minute apart, so the locks do not touch. A session-long window from a minute before
        // the first ends reaches past the second's start.
        $earlierLock = SlotLock::create(
            id: SlotLockId::generate(),
            timeSlot: TimeSlot::create(self::utc('2026-06-02 09:00:00'), $durationMinutes),
            modality: AppointmentModality::ONLINE,
            lockToken: 'earlier-token',
            ttlSeconds: 600,
            now: self::utc('2026-05-30 08:55:00'),
        );
        $this->repository->save($earlierLock);

        $earlierEnd = $earlierLock->getTimeSlot()->getEndTime();
        $laterLock = SlotLock::create(
            id: SlotLockId::generate(),
            timeSlot: TimeSlot::create($earlierEnd->modify('+1 minute'), $durationMinutes),
            modality: AppointmentModality::IN_PERSON,
            lockToken: 'later-token',
            ttlSeconds: 600,
            now: self::utc('2026-05-30 08:55:00'),
        );
        $this->repository->save($laterLock);

        $window = TimeSlot::create($earlierEnd->modify('-1 minute'), $durationMinutes);
        $found = $this->repository->findActiveByTimeSlot($window->getStartTime(), $window->getEndTime());

        $this->assertNotNull($found);
        $this->assertContains(
            $found->getId()->getValue(),
            [$earlierLock->getId()->getValue(), $laterLock->getId()->getValue()],
        );
    }

    public function testDeleteExpiredRemovesOnlyExpiredLocks(): void
    {
        $activeLock = SlotLock::create(
            id: SlotLockId::generate(),
            timeSlot: TimeSlot::create(self::utc('2026-06-02 09:00:00'), 50),
            modality: AppointmentModality::ONLINE,
            lockToken: 'keep-active-token',
            ttlSeconds: 600,
            now: self::utc('2026-05-30 08:55:00'),
        );
        $this->repository->save($activeLock);

        $expiredLock = SlotLock::reconstitute(
            id: SlotLockId::generate(),
            timeSlot: TimeSlot::create(self::utc('2026-06-02 11:00:00'), 50),
            modality: AppointmentModality::IN_PERSON,
            lockToken: 'remove-expired-token',
            createdAt: self::utc('2026-05-30 08:30:00'),
            expiresAt: self::utc('2026-05-30 08:45:00'),
        );
        $this->repository->save($expiredLock);

        $deletedCount = $this->repository->deleteExpired();

        $this->assertGreaterThanOrEqual(1, $deletedCount);
        $this->assertNotNull($this->repository->findByLockToken('keep-active-token'));
        $this->assertNull($this->repository->findByLockToken('remove-expired-token'));
    }

    public function testDeleteRemovesLock(): void
    {
        $lock = SlotLock::create(
            id: SlotLockId::generate(),
            timeSlot: TimeSlot::create(self::utc('2026-06-02 14:00:00'), 50),
            modality: AppointmentModality::IN_PERSON,
            lockToken: 'delete-me-token',
            ttlSeconds: 600,
            now: self::utc('2026-05-30 08:55:00'),
        );
        $this->repository->save($lock);

        $this->repository->delete($lock);

        $this->assertNull($this->repository->findByLockToken('delete-me-token'));
    }
}
