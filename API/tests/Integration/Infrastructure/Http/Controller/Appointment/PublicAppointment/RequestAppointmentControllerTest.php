<?php

declare(strict_types=1);

namespace App\Tests\Integration\Infrastructure\Http\Controller\Appointment\PublicAppointment;

use App\Domain\Appointment\Entity\SlotLock;
use App\Domain\Appointment\Enum\AppointmentModality;
use App\Domain\Appointment\Id\SlotLockId;
use App\Domain\Appointment\Repository\SlotLockRepositoryInterface;
use App\Domain\Appointment\ValueObject\TimeSlot;
use App\Domain\User\Repository\UserRepositoryInterface;
use App\Tests\Helper\ApiTestCase;
use App\Tests\Helper\DomainTestHelper;
use App\Tests\Helper\Json;
use App\Tests\Helper\RefusedEmails;
use App\Tests\Helper\SeedsTherapistSchedule;
use App\Tests\Helper\WireShapes;
use DateTimeImmutable;
use PHPUnit\Framework\Attributes\DataProviderExternal;

final class RequestAppointmentControllerTest extends ApiTestCase
{
    use SeedsTherapistSchedule;

    protected function setUp(): void
    {
        parent::setUp();
        // Fixtures below are dated June 2026. Pin now so they cannot rot into the past.
        $this->freezeClock('2026-05-30 09:00:00');
    }

    /**
     * A valid request for an offered Slot, with the given fields replaced or added.
     *
     * @param array<string, mixed> $overrides
     * @return array<string, mixed>
     */
    private function requestBody(array $overrides = []): array
    {
        // 09:30 Caracas (13:30 UTC) is an offered start: 08:00 plus a multiple of the
        // 30-minute increment, and a full session still fits before 18:00.
        return array_merge([
            'slot_start_time' => '2026-06-01T09:30:00-04:00',
            'modality' => 'ONLINE',
            'full_name' => 'John Doe',
            'phone' => '+1234567890',
            'email' => 'john@test.com',
            'city' => 'New York',
            'country' => 'US',
        ], $overrides);
    }

    /** Takes a Slot Lock through the API and returns its token. */
    private function lockSlot(string $slotStartTime, string $modality): string
    {
        $this->jsonRequest('POST', '/api/appointments/lock-slot', [
            'slot_start_time' => $slotStartTime,
            'modality' => $modality,
        ]);
        $this->assertResponseStatusCodeSame(201);

        return Json::stringAt($this->getResponseData(), 'data', 'lock_token');
    }

    public function testRequestAppointmentReturns201(): void
    {
        $this->createTherapistWithSchedule();

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody());

        $this->assertResponseStatusCodeSame(201);
        $data = $this->getResponseData();
        $this->assertTrue($data['success']);
        $this->assertEqualsCanonicalizing(WireShapes::SUCCESS_ENVELOPE, array_keys($data), 'envelope keys');
        $this->assertEqualsCanonicalizing(['appointment', 'message'], array_keys(Json::arrayAt($data, 'data')), 'data keys');
        // A public caller gets no contact details back, not even their own.
        $this->assertEqualsCanonicalizing(
            WireShapes::PUBLIC_APPOINTMENT,
            array_keys(Json::arrayAt($data, 'data', 'appointment')),
            'data.appointment keys',
        );
    }

    #[DataProviderExternal(RefusedEmails::class, 'cases')]
    public function testRequestAppointmentRejectsAnEmailTheValueObjectRefuses(string $email): void
    {
        $this->createTherapistWithSchedule();

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody(['email' => $email]));

        $this->assertResponseStatusCodeSame(422);
        $this->assertSame('Invalid email format', Json::at($this->getResponseData(), 'error', 'details', 'email'));
    }

    public function testRequestedAppointmentCoversTheConfiguredSession(): void
    {
        $this->createTherapistWithSchedule();
        $durationMinutes = self::getContainer()->getParameter('app.appointment_duration_minutes');

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody());

        $this->assertResponseStatusCodeSame(201);
        // Read, never repeated, so this holds when the session length is retuned.
        $this->assertSame(
            new DateTimeImmutable('2026-06-01T13:30:00+00:00')
                ->modify("+{$durationMinutes} minutes")
                ->format(DATE_ATOM),
            Json::at($this->getResponseData(), 'data', 'appointment', 'end_time'),
        );
    }

    public function testRequestAppointmentReturns422WithMissingFields(): void
    {
        $this->jsonRequest('POST', '/api/appointments/request', [
            'slot_start_time' => '2026-06-01T10:00:00-04:00',
        ]);

        $this->assertResponseStatusCodeSame(422);
        // A missing modality fails NotBlank and Choice both, and the contract is the first message only.
        $this->assertSame([
            'success' => false,
            'error' => [
                'code' => 'VALIDATION_ERROR',
                'message' => 'Validation failed',
                'details' => [
                    'modality' => 'Modality is required',
                    'full_name' => 'Full name is required',
                    'phone' => 'Phone number is required',
                    'email' => 'Email is required',
                    'city' => 'City is required',
                    'country' => 'Country is required',
                ],
            ],
        ], $this->getResponseData());
    }

    public function testRequestAppointmentRejectsANumberWhereAStringIsExpected(): void
    {
        $this->createTherapistWithSchedule();

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody(['phone' => 1234567890]));

        $this->assertResponseStatusCodeSame(422);
        $this->assertSame(['phone' => 'Phone number is required'], Json::at($this->getResponseData(), 'error', 'details'));
    }

    public function testRequestAppointmentRejectsANumericLockTokenRatherThanDroppingIt(): void
    {
        $this->createTherapistWithSchedule();

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody(['lock_token' => 42]));

        $this->assertResponseStatusCodeSame(422);
        $this->assertSame(['lock_token' => 'Lock token must be a string'], Json::at($this->getResponseData(), 'error', 'details'));
    }

    public function testRequestAppointmentReturns400WhenNoSlotLockHoldsTheToken(): void
    {
        $this->createTherapistWithSchedule();

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody(['lock_token' => 'no-such-lock']));

        $this->assertResponseStatusCodeSame(400);
        $this->assertSame([
            'success' => false,
            'error' => [
                'code' => 'INVALID_LOCK_TOKEN',
                'message' => 'The slot lock token is invalid or has expired.',
            ],
        ], $this->getResponseData());
    }

    public function testRequestAppointmentAcceptsTheLockTakenForThatSlotAndModality(): void
    {
        $this->createTherapistWithSchedule();
        $lockToken = $this->lockSlot('2026-06-01T09:30:00-04:00', 'ONLINE');

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody(['lock_token' => $lockToken]));

        $this->assertResponseStatusCodeSame(201);
    }

    public function testRequestAppointmentReturns400WhenTheSlotLockHasExpired(): void
    {
        $this->createTherapistWithSchedule();
        $durationMinutes = self::getContainer()->getParameter('app.appointment_duration_minutes');
        $this->assertIsInt($durationMinutes);
        // The Slot and Modality of the request below, so only the expiry can refuse it.
        self::getContainer()->get(SlotLockRepositoryInterface::class)->save(SlotLock::reconstitute(
            id: SlotLockId::generate(),
            timeSlot: TimeSlot::create(new DateTimeImmutable('2026-06-01T13:30:00+00:00'), $durationMinutes),
            modality: AppointmentModality::ONLINE,
            lockToken: 'expired-lock',
            createdAt: new DateTimeImmutable('2026-05-30T08:49:00+00:00'),
            expiresAt: new DateTimeImmutable('2026-05-30T08:59:00+00:00'),
        ));

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody(['lock_token' => 'expired-lock']));

        $this->assertResponseStatusCodeSame(400);
        $this->assertSame('INVALID_LOCK_TOKEN', Json::at($this->getResponseData(), 'error', 'code'));
    }

    public function testRequestAppointmentReturns400WhenTheSlotLockIsForAnotherSlot(): void
    {
        $this->createTherapistWithSchedule();
        $lockToken = $this->lockSlot('2026-06-01T10:00:00-04:00', 'ONLINE');

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody(['lock_token' => $lockToken]));

        $this->assertResponseStatusCodeSame(400);
        $this->assertSame('INVALID_LOCK_TOKEN', Json::at($this->getResponseData(), 'error', 'code'));
    }

    public function testRequestAppointmentReturns400WhenTheSlotLockIsForAnotherModality(): void
    {
        $this->createTherapistWithSchedule();
        $lockToken = $this->lockSlot('2026-06-01T09:30:00-04:00', 'IN_PERSON');

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody(['lock_token' => $lockToken]));

        $this->assertResponseStatusCodeSame(400);
        $this->assertSame('INVALID_LOCK_TOKEN', Json::at($this->getResponseData(), 'error', 'code'));
    }

    public function testRequestAppointmentReturns409WhenSlotNotAvailable(): void
    {
        // Create therapist but no schedule, so no slots are available
        $userRepo = self::getContainer()->get(UserRepositoryInterface::class);
        $therapist = DomainTestHelper::createTherapist();
        $userRepo->save($therapist);

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody([
            'slot_start_time' => '2026-06-01T10:00:00-04:00',
        ]));

        $this->assertResponseStatusCodeSame(409);
        $data = $this->getResponseData();
        $this->assertFalse($data['success']);
    }

    public function testRequestAppointmentRecordsTheRequestersTimezone(): void
    {
        $this->createTherapistWithSchedule();

        $this->jsonRequest('POST', '/api/appointments/request', [
            // The same instant the browse response gave, expressed in the
            // requester's own offset - Madrid in summer is UTC+2.
            'slot_start_time' => '2026-06-01T15:30:00+02:00',
            'modality' => 'ONLINE',
            'full_name' => 'Ana Torres',
            'phone' => '+34600000000',
            'email' => 'ana@test.com',
            'city' => 'Madrid',
            'country' => 'ES',
            'timezone' => 'Europe/Madrid',
        ]);

        $this->assertResponseStatusCodeSame(201);

        $appointment = Json::at($this->getResponseData(), 'data', 'appointment');
        $this->assertSame('2026-06-01T13:30:00+00:00', Json::at($appointment, 'start_time'));
    }

    public function testRequestAppointmentRejectsAFixedOffsetAsTimezone(): void
    {
        $this->createTherapistWithSchedule();

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody([
            // Carries no daylight-saving rules, so it would be wrong half the year.
            'timezone' => '+02:00',
        ]));

        $this->assertResponseStatusCodeSame(422);
        $this->assertArrayHasKey('timezone', Json::arrayAt($this->getResponseData(), 'error', 'details'));
    }

    public function testRequestAppointmentRejectsADatetimeWithoutAnOffset(): void
    {
        $this->createTherapistWithSchedule();

        $this->jsonRequest('POST', '/api/appointments/request', $this->requestBody([
            'slot_start_time' => '2026-06-01T09:30:00',
        ]));

        $this->assertResponseStatusCodeSame(422);
        $data = $this->getResponseData();
        $this->assertArrayHasKey('slot_start_time', Json::arrayAt($data, 'error', 'details'));
    }
}
