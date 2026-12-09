<?php

declare(strict_types=1);

namespace App\Tests\Unit\Application\Appointment\Service;

use App\Application\Appointment\Service\AppointmentRequestService;
use App\Application\Appointment\Service\SlotGenerationRulesFactory;
use App\Infrastructure\Config\EnvPracticeTimezoneProvider;
use App\Domain\Appointment\Entity\SlotLock;
use App\Domain\Appointment\Exception\InvalidLockTokenException;
use App\Domain\Appointment\Exception\SlotNotAvailableException;
use App\Domain\Appointment\Repository\AppointmentRepositoryInterface;
use App\Domain\Appointment\Repository\ScheduleExceptionRepositoryInterface;
use App\Domain\Appointment\Repository\SlotLockRepositoryInterface;
use App\Domain\Appointment\Repository\TherapistScheduleRepositoryInterface;
use App\Domain\Appointment\Service\AppointmentEmailSenderInterface;
use App\Domain\Appointment\Service\AvailabilityComputerInterface;
use App\Domain\Appointment\Enum\AppointmentModality;
use App\Domain\Appointment\Id\SlotLockId;
use App\Domain\Appointment\ValueObject\TimeSlot;
use App\Domain\Appointment\Exception\InvalidInstantException;
use App\Domain\User\Entity\User;
use App\Domain\User\Repository\UserRepositoryInterface;
use App\Domain\User\ValueObject\Email;
use App\Domain\User\ValueObject\Timezone;
use App\Domain\User\Id\UserId;
use App\Tests\Helper\DomainTestHelper;
use App\Tests\Helper\UsesUtcInstants;
use Doctrine\Common\Collections\ArrayCollection;
use Psr\Log\LoggerInterface;
use Symfony\Component\Clock\ClockInterface;
use PHPUnit\Framework\MockObject\MockObject;
use PHPUnit\Framework\TestCase;

final class AppointmentRequestServiceTest extends TestCase
{
    use UsesUtcInstants;

    private UserRepositoryInterface&MockObject $userRepository;
    private AppointmentRepositoryInterface&MockObject $appointmentRepository;
    private SlotLockRepositoryInterface&MockObject $slotLockRepository;
    private TherapistScheduleRepositoryInterface&MockObject $scheduleRepository;
    private ScheduleExceptionRepositoryInterface&MockObject $exceptionRepository;
    private AvailabilityComputerInterface&MockObject $availabilityComputer;
    private AppointmentEmailSenderInterface&MockObject $emailSender;
    private ClockInterface&MockObject $clock;
    private LoggerInterface&MockObject $logger;
    private AppointmentRequestService $service;
    private ?\DateTimeImmutable $availabilityNow = null;
    private ?\DateTimeImmutable $availabilityFrom = null;
    private ?\DateTimeImmutable $availabilityTo = null;

    protected function setUp(): void
    {
        $this->userRepository = $this->createMock(UserRepositoryInterface::class);
        $this->appointmentRepository = $this->createMock(AppointmentRepositoryInterface::class);
        $this->slotLockRepository = $this->createMock(SlotLockRepositoryInterface::class);
        $this->scheduleRepository = $this->createMock(TherapistScheduleRepositoryInterface::class);
        $this->exceptionRepository = $this->createMock(ScheduleExceptionRepositoryInterface::class);
        $this->availabilityComputer = $this->createMock(AvailabilityComputerInterface::class);
        $this->emailSender = $this->createMock(AppointmentEmailSenderInterface::class);
        $this->clock = $this->createMock(ClockInterface::class);
        $this->clock->method('now')->willReturn(self::utc('2026-06-15 12:00:00'));
        $this->logger = $this->createMock(LoggerInterface::class);

        $practiceTimezoneProvider = new EnvPracticeTimezoneProvider('America/Caracas');

        $this->service = new AppointmentRequestService(
            $this->userRepository,
            $this->appointmentRepository,
            $this->slotLockRepository,
            $this->scheduleRepository,
            $this->exceptionRepository,
            $this->availabilityComputer,
            $this->emailSender,
            new SlotGenerationRulesFactory(
                practiceTimezoneProvider: $practiceTimezoneProvider,
                appointmentDurationMinutes: 50,
                slotStartIncrementMinutes: 30,
            ),
            $practiceTimezoneProvider,
            $this->clock,
            $this->logger,
        );
    }

    private function createTherapist(): User
    {
        return DomainTestHelper::createReconstitutedTherapist(
            id: UserId::fromString('019525f3-5be1-7190-a6e1-aaa000000001'),
        );
    }

    private function stubAvailabilityCheck(): void
    {
        $therapist = $this->createTherapist();

        $this->userRepository
            ->method('findSingleTherapist')
            ->willReturn($therapist);

        $this->scheduleRepository
            ->method('findActiveByTherapist')
            ->willReturn(new ArrayCollection());

        $this->exceptionRepository
            ->method('findByTherapistAndDateRange')
            ->willReturn(new ArrayCollection());

        $this->appointmentRepository
            ->method('findConfirmedByDateRange')
            ->willReturn(new ArrayCollection());

        $matchingSlot = TimeSlot::create(self::utc('2025-06-02 09:00:00'), 50);

        $this->availabilityComputer
            ->method('computeAvailableSlots')
            ->willReturnCallback(
                function (
                    mixed $context,
                    mixed $rules,
                    \DateTimeImmutable $from,
                    \DateTimeImmutable $to,
                    \DateTimeImmutable $now,
                ) use ($matchingSlot): ArrayCollection {
                    $this->availabilityNow = $now;
                    $this->availabilityFrom = $from;
                    $this->availabilityTo = $to;

                    return new ArrayCollection([$matchingSlot]);
                },
            );
    }

    public function testRequestAppointmentSuccessWithoutLockToken(): void
    {
        $this->stubAvailabilityCheck();

        $this->appointmentRepository
            ->expects($this->once())
            ->method('save');

        $this->emailSender
            ->expects($this->once())
            ->method('sendRequestAcknowledgment');

        $this->emailSender
            ->expects($this->once())
            ->method('sendNewRequestAlertToTherapist');

        // Caracas text for 09:00 UTC, so a parse that drops the offset fails the start check.
        $result = $this->service->requestAppointment(
            slotStartTime: '2025-06-02T05:00:00-04:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
        );

        $this->assertSame('ONLINE', $result->modality);
        $this->assertSame('REQUESTED', $result->status);
        $this->assertSame('Jane Doe', $result->fullName);
        $this->assertSame('jane@example.com', $result->email);
        $this->assertSame('Berlin', $result->city);
        $this->assertSame('Germany', $result->country);
        $this->assertNull($result->patientId);
        $this->assertSame('2025-06-02T09:00:00+00:00', $result->startTime);
        $this->assertSame('2026-06-15T12:00:00+00:00', $result->createdAt);
        // A past Slot is only refused if the availability check gets the injected clock's instant.
        $this->assertInstanceOf(\DateTimeImmutable::class, $this->availabilityNow);
        self::assertInstantIs('2026-06-15T12:00:00+00:00', $this->availabilityNow);
    }

    public function testRefusesASlotStartWithNoOffset(): void
    {
        $this->appointmentRepository->expects($this->never())->method('save');

        $this->expectException(InvalidInstantException::class);
        $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
        );
    }

    public function testRequestAppointmentPassesRequesterTimezoneToBothEmails(): void
    {
        $this->stubAvailabilityCheck();

        $isMadrid = $this->callback(
            fn (?Timezone $requesterTimezone): bool => $requesterTimezone?->getValue() === 'Europe/Madrid',
        );

        $this->emailSender
            ->expects($this->once())
            ->method('sendRequestAcknowledgment')
            ->with($this->anything(), $this->anything(), $this->anything(), $this->anything(), $isMadrid);

        $this->emailSender
            ->expects($this->once())
            ->method('sendNewRequestAlertToTherapist')
            ->with($this->anything(), $this->anything(), $this->anything(), $this->anything(), $isMadrid);

        $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Madrid',
            country: 'Spain',
            requesterTimezone: 'Europe/Madrid',
        );
    }

    public function testRequestAppointmentSuccessWithValidLockToken(): void
    {
        $timeSlot = TimeSlot::create(self::utc('2025-06-02 09:00:00'), 50);

        $lock = SlotLock::reconstitute(
            id: SlotLockId::generate(),
            timeSlot: $timeSlot,
            modality: AppointmentModality::ONLINE,
            lockToken: 'valid-lock-token',
            createdAt: self::utc('2026-06-15 12:00:00'),
            expiresAt: self::utc('2026-06-15 12:10:00'),
        );

        $this->slotLockRepository
            ->method('findByLockToken')
            ->with('valid-lock-token')
            ->willReturn($lock);

        $this->slotLockRepository
            ->expects($this->once())
            ->method('delete')
            ->with($lock);

        $this->stubAvailabilityCheck();

        $this->appointmentRepository
            ->expects($this->once())
            ->method('save');

        $this->emailSender
            ->expects($this->once())
            ->method('sendRequestAcknowledgment');

        $this->emailSender
            ->expects($this->once())
            ->method('sendNewRequestAlertToTherapist');

        $result = $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
            lockToken: 'valid-lock-token',
        );

        $this->assertSame('REQUESTED', $result->status);
        $this->assertSame('Jane Doe', $result->fullName);
    }

    public function testAvailabilityIsCheckedOverThePracticeDayOfTheSlot(): void
    {
        $this->stubAvailabilityCheck();

        // 09:00 UTC is 05:00 in Caracas on 2 June, so the day runs 04:00 UTC to 04:00 UTC.
        $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
        );

        $this->assertInstanceOf(\DateTimeImmutable::class, $this->availabilityFrom);
        self::assertInstantIs('2025-06-02T04:00:00+00:00', $this->availabilityFrom);
        $this->assertInstanceOf(\DateTimeImmutable::class, $this->availabilityTo);
        self::assertInstantIs('2025-06-03T04:00:00+00:00', $this->availabilityTo);
    }

    public function testALockForAnotherModalityIsRejected(): void
    {
        $this->slotLockRepository
            ->method('findByLockToken')
            ->willReturn($this->activeOnlineLockAt('2025-06-02 09:00:00'));

        $this->appointmentRepository
            ->expects($this->never())
            ->method('save');

        $this->expectException(InvalidLockTokenException::class);

        $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'IN_PERSON',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
            lockToken: 'valid-lock-token',
        );
    }

    public function testALockForAnotherStartIsRejected(): void
    {
        $this->slotLockRepository
            ->method('findByLockToken')
            ->willReturn($this->activeOnlineLockAt('2025-06-02 10:00:00'));

        $this->appointmentRepository
            ->expects($this->never())
            ->method('save');

        $this->expectException(InvalidLockTokenException::class);

        $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
            lockToken: 'valid-lock-token',
        );
    }

    private function activeOnlineLockAt(string $startTime): SlotLock
    {
        return SlotLock::reconstitute(
            id: SlotLockId::generate(),
            timeSlot: TimeSlot::create(self::utc($startTime), 50),
            modality: AppointmentModality::ONLINE,
            lockToken: 'valid-lock-token',
            createdAt: self::utc('2026-06-15 12:00:00'),
            expiresAt: self::utc('2026-06-15 12:10:00'),
        );
    }

    public function testRequestAppointmentInvalidLockTokenThrowsException(): void
    {
        $this->slotLockRepository
            ->method('findByLockToken')
            ->with('invalid-token')
            ->willReturn(null);

        $this->appointmentRepository
            ->expects($this->never())
            ->method('save');

        $this->expectException(InvalidLockTokenException::class);

        $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
            lockToken: 'invalid-token',
        );
    }

    public function testRequestAppointmentSlotNotAvailableThrowsException(): void
    {
        $therapist = $this->createTherapist();

        $this->userRepository
            ->method('findSingleTherapist')
            ->willReturn($therapist);

        $this->scheduleRepository
            ->method('findActiveByTherapist')
            ->willReturn(new ArrayCollection());

        $this->exceptionRepository
            ->method('findByTherapistAndDateRange')
            ->willReturn(new ArrayCollection());

        $this->appointmentRepository
            ->method('findConfirmedByDateRange')
            ->willReturn(new ArrayCollection());

        $this->availabilityComputer
            ->method('computeAvailableSlots')
            ->willReturn(new ArrayCollection());

        $this->appointmentRepository
            ->expects($this->never())
            ->method('save');

        $this->expectException(SlotNotAvailableException::class);

        $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
        );
    }

    public function testRequestAppointmentWithPatientIdFlowsThrough(): void
    {
        $this->stubAvailabilityCheck();

        $this->appointmentRepository
            ->expects($this->once())
            ->method('save');

        $this->emailSender
            ->expects($this->once())
            ->method('sendRequestAcknowledgment');

        $this->emailSender
            ->expects($this->once())
            ->method('sendNewRequestAlertToTherapist');

        $patientId = '019525f3-5be1-7190-a6e1-aaa000000099';
        $this->userRepository
            ->method('getByIdOrFail')
            ->willReturn(DomainTestHelper::createActivePatient(id: UserId::fromString($patientId)));

        $result = $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
            patientId: $patientId,
        );

        $this->assertSame($patientId, $result->patientId);
        $this->assertSame('REQUESTED', $result->status);
    }

    public function testRequestAppointmentSendsEmailNotifications(): void
    {
        $this->stubAvailabilityCheck();

        $this->appointmentRepository
            ->expects($this->once())
            ->method('save');

        $this->emailSender
            ->expects($this->once())
            ->method('sendRequestAcknowledgment')
            ->with(
                $this->callback(fn (Email $email) => $email->getValue() === 'jane@example.com'),
                'Jane Doe',
                $this->isInstanceOf(\DateTimeImmutable::class),
                AppointmentModality::ONLINE,
            );

        $this->emailSender
            ->expects($this->once())
            ->method('sendNewRequestAlertToTherapist');

        $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
        );
    }

    public function testRequestAppointmentSucceedsWhenEmailFails(): void
    {
        $this->stubAvailabilityCheck();

        $this->appointmentRepository
            ->expects($this->once())
            ->method('save');

        $this->emailSender
            ->method('sendRequestAcknowledgment')
            ->willThrowException(new \RuntimeException('SMTP connection refused'));

        $this->logger
            ->expects($this->once())
            ->method('error');

        $result = $this->service->requestAppointment(
            slotStartTime: '2025-06-02T09:00:00+00:00',
            modality: 'ONLINE',
            fullName: 'Jane Doe',
            phone: '+1234567890',
            email: 'jane@example.com',
            city: 'Berlin',
            country: 'Germany',
        );

        $this->assertSame('REQUESTED', $result->status);
        $this->assertSame('Jane Doe', $result->fullName);
    }
}
