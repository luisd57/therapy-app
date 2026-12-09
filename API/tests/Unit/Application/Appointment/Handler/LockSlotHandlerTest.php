<?php

declare(strict_types=1);

namespace App\Tests\Unit\Application\Appointment\Handler;

use App\Application\Appointment\DTO\Input\LockSlotInputDTO;
use App\Application\Appointment\Handler\LockSlotHandler;
use App\Application\Appointment\Service\SlotGenerationRulesFactory;
use App\Domain\Appointment\Entity\SlotLock;
use App\Domain\Appointment\Exception\SlotNotAvailableException;
use App\Domain\Appointment\Repository\SlotLockRepositoryInterface;
use App\Domain\Appointment\Enum\AppointmentModality;
use App\Domain\Appointment\Id\SlotLockId;
use App\Domain\Appointment\ValueObject\TimeSlot;
use App\Domain\Appointment\Exception\InvalidInstantException;
use App\Domain\User\Service\TokenGeneratorInterface;
use App\Infrastructure\Config\EnvPracticeTimezoneProvider;
use App\Tests\Helper\UsesUtcInstants;
use Symfony\Component\Clock\ClockInterface;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\TestCase;

final class LockSlotHandlerTest extends TestCase
{
    use UsesUtcInstants;

    private SlotLockRepositoryInterface&MockObject $slotLockRepository;
    private TokenGeneratorInterface&MockObject $tokenGenerator;
    private ClockInterface&MockObject $clock;
    private LockSlotHandler $handler;

    protected function setUp(): void
    {
        $this->slotLockRepository = $this->createMock(SlotLockRepositoryInterface::class);
        $this->tokenGenerator = $this->createMock(TokenGeneratorInterface::class);
        $this->clock = $this->createMock(ClockInterface::class);
        $this->clock->method('now')->willReturn(self::utc('2026-06-15 12:00:00'));

        $this->handler = new LockSlotHandler(
            slotLockRepository: $this->slotLockRepository,
            tokenGenerator: $this->tokenGenerator,
            clock: $this->clock,
            slotGenerationRulesFactory: new SlotGenerationRulesFactory(
                practiceTimezoneProvider: new EnvPracticeTimezoneProvider('America/Caracas'),
                appointmentDurationMinutes: 45,
                slotStartIncrementMinutes: 30,
            ),
            slotLockTtl: 600,
        );
    }

    public function testHandleSuccessCreatesAndSavesSlotLock(): void
    {
        $this->slotLockRepository
            ->method('findActiveByTimeSlot')
            ->willReturn(null);

        $this->tokenGenerator
            ->method('generate')
            ->willReturn('generated-lock-token');

        $this->slotLockRepository
            ->expects($this->once())
            ->method('save');

        // Caracas text for 09:00 UTC, so a parse that drops the offset fails the start check.
        $input = new LockSlotInputDTO(
            slotStartTime: '2025-06-02T05:00:00-04:00',
            modality: 'ONLINE',
        );

        $result = $this->handler->__invoke($input);

        $this->assertSame('generated-lock-token', $result->lockToken);
        $this->assertSame('2025-06-02T09:00:00+00:00', $result->slotStartTime);
        // 45, not the configured 50, so a handler that ignores the rules fails here.
        $this->assertSame('2025-06-02T09:45:00+00:00', $result->slotEndTime);
        $this->assertSame('2026-06-15T12:10:00+00:00', $result->expiresAt);
    }

    public function testRefusesASlotStartWithNoOffset(): void
    {
        $this->slotLockRepository->expects($this->never())->method('save');

        $this->expectException(InvalidInstantException::class);
        $this->handler->__invoke(new LockSlotInputDTO(
            slotStartTime: '2025-06-02T09:00:00',
            modality: 'ONLINE',
        ));
    }

    public function testHandleAlreadyLockedThrowsSlotNotAvailableException(): void
    {
        $timeSlot = TimeSlot::create(self::utc('2025-06-02 09:00:00'), 50);

        $existingLock = SlotLock::reconstitute(
            id: SlotLockId::generate(),
            timeSlot: $timeSlot,
            modality: AppointmentModality::ONLINE,
            lockToken: 'existing-token',
            createdAt: self::utc('2026-06-15 12:00:00'),
            expiresAt: self::utc('2026-06-15 12:10:00'),
        );

        $this->slotLockRepository
            ->method('findActiveByTimeSlot')
            ->willReturn($existingLock);

        $this->slotLockRepository
            ->expects($this->never())
            ->method('save');

        $input = new LockSlotInputDTO(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'ONLINE',
        );

        $this->expectException(SlotNotAvailableException::class);
        $this->handler->__invoke($input);
    }
}
