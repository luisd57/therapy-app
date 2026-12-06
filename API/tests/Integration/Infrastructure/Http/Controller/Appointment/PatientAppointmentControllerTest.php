<?php

declare(strict_types=1);

namespace App\Tests\Integration\Infrastructure\Http\Controller\Appointment;

use App\Domain\User\Repository\UserRepositoryInterface;
use App\Domain\User\ValueObject\Email;
use App\Domain\User\ValueObject\Timezone;
use App\Tests\Helper\ApiTestCase;
use App\Tests\Helper\DomainTestHelper;
use App\Tests\Helper\Json;
use App\Tests\Helper\SeedsTherapistSchedule;
use App\Tests\Helper\WireShapes;

final class PatientAppointmentControllerTest extends ApiTestCase
{
    use SeedsTherapistSchedule;

    protected function setUp(): void
    {
        parent::setUp();
        // Fixtures below are dated June 2026. Pin now so they cannot rot into the past.
        $this->freezeClock('2026-05-30 09:00:00');
    }

    private function createPatientWithProfileAndGetToken(): string
    {
        $token = $this->createPatientAndGetToken();

        $this->jsonRequest('PUT', '/api/patient/profile', [
            'phone' => '+1234567890',
            'address' => [
                'street' => '123 Test St',
                'city' => 'New York',
                'country' => 'US',
            ],
        ], $token);

        $this->assertResponseIsSuccessful();

        return $token;
    }

    // ── Success ───────────────────────────────────────────────────────

    public function testRequestAppointmentReturns201(): void
    {
        $this->createTherapistWithSchedule();
        $patientToken = $this->createPatientWithProfileAndGetToken();

        // 2026-06-01 is a Monday; 09:30 Caracas is an offered start
        $this->jsonRequest('POST', '/api/patient/appointments', [
            'slot_start_time' => '2026-06-01T09:30:00-04:00',
            'modality' => 'ONLINE',
        ], $patientToken);

        $this->assertResponseStatusCodeSame(201);
        $data = $this->getResponseData();
        $this->assertTrue($data['success']);
        $this->assertEqualsCanonicalizing(WireShapes::SUCCESS_ENVELOPE, array_keys($data), 'envelope keys');
        $this->assertEqualsCanonicalizing(['appointment', 'message'], array_keys(Json::arrayAt($data, 'data')), 'data keys');
        $this->assertEqualsCanonicalizing(
            WireShapes::PATIENT_APPOINTMENT,
            array_keys(Json::arrayAt($data, 'data', 'appointment')),
            'data.appointment keys',
        );
        $this->assertSame('REQUESTED', Json::at($data, 'data', 'appointment', 'status'));
        $this->assertSame('ONLINE', Json::at($data, 'data', 'appointment', 'modality'));
        $this->assertNotNull(Json::at($data, 'data', 'appointment', 'patient_id'));
    }

    public function testTheAppointmentStoresTheRequesterTimezoneOverTheProfileTimezone(): void
    {
        $therapistToken = $this->createTherapistAndGetToken();
        $this->jsonRequest('POST', '/api/therapist/schedule', [
            'day_of_week' => 1,
            'start_time' => '08:00',
            'end_time' => '18:00',
            'supports_online' => true,
            'supports_in_person' => true,
        ], $therapistToken);
        $this->assertResponseStatusCodeSame(201);

        $patientToken = $this->createPatientWithProfileAndGetToken();
        // The profile endpoint takes no timezone, so the profile zone goes in through the repository.
        $userRepo = self::getContainer()->get(UserRepositoryInterface::class);
        $patient = $userRepo->findByEmail(Email::fromString('patient@test.com'));
        $this->assertNotNull($patient);
        $patient->updateProfile(null, null, new \DateTimeImmutable('2026-05-30T09:00:00+00:00'), Timezone::fromString('Europe/Madrid'));
        $userRepo->save($patient);

        // A travelling Patient: profile says Madrid, the request says Tokyo. Neither is the
        // Practice Timezone, so no fallback can produce Tokyo.
        $this->jsonRequest('POST', '/api/patient/appointments', [
            'slot_start_time' => '2026-06-01T09:30:00-04:00',
            'modality' => 'ONLINE',
            'timezone' => 'Asia/Tokyo',
        ], $patientToken);
        $this->assertResponseStatusCodeSame(201);
        $appointmentId = Json::stringAt($this->getResponseData(), 'data', 'appointment', 'id');

        $this->jsonRequest('GET', '/api/therapist/appointments/' . $appointmentId, [], $therapistToken);

        $this->assertResponseIsSuccessful();
        $this->assertSame('Asia/Tokyo', Json::at($this->getResponseData(), 'data', 'appointment', 'requester_timezone'));
    }

    // ── Validation errors ─────────────────────────────────────────────

    public function testRequestAppointmentRejectsANumericLockTokenRatherThanDroppingIt(): void
    {
        $this->createTherapistWithSchedule();
        $patientToken = $this->createPatientWithProfileAndGetToken();

        $this->jsonRequest('POST', '/api/patient/appointments', [
            'slot_start_time' => '2026-06-01T09:30:00-04:00',
            'modality' => 'ONLINE',
            'lock_token' => 42,
        ], $patientToken);

        $this->assertResponseStatusCodeSame(422);
        $this->assertSame(['lock_token' => 'Lock token must be a string'], Json::at($this->getResponseData(), 'error', 'details'));
    }

    public function testRequestAppointmentReturns422WithMissingFields(): void
    {
        $patientToken = $this->createPatientWithProfileAndGetToken();

        $this->jsonRequest('POST', '/api/patient/appointments', [], $patientToken);

        $this->assertResponseStatusCodeSame(422);
        // A missing modality fails NotBlank and Choice both, and the contract is the first message only.
        $this->assertSame([
            'success' => false,
            'error' => [
                'code' => 'VALIDATION_ERROR',
                'message' => 'Validation failed',
                'details' => [
                    'slot_start_time' => 'Slot start time is required',
                    'modality' => 'Modality is required',
                ],
            ],
        ], $this->getResponseData());
    }

    public function testRequestAppointmentReturns422WithInvalidModality(): void
    {
        $patientToken = $this->createPatientWithProfileAndGetToken();

        $this->jsonRequest('POST', '/api/patient/appointments', [
            'slot_start_time' => '2026-06-01T09:30:00-04:00',
            'modality' => 'INVALID',
        ], $patientToken);

        $this->assertResponseStatusCodeSame(422);
        $data = $this->getResponseData();
        $this->assertFalse($data['success']);
    }

    // ── Incomplete profile ────────────────────────────────────────────

    public function testRequestAppointmentReturns422WithIncompleteProfile(): void
    {
        $this->createTherapistWithSchedule();
        // Patient without profile update (no phone, no address)
        $patientToken = $this->createPatientAndGetToken();

        $this->jsonRequest('POST', '/api/patient/appointments', [
            'slot_start_time' => '2026-06-01T09:30:00-04:00',
            'modality' => 'ONLINE',
        ], $patientToken);

        $this->assertResponseStatusCodeSame(422);
        $data = $this->getResponseData();
        $this->assertFalse($data['success']);
        $this->assertSame('INCOMPLETE_PROFILE', Json::at($data, 'error', 'code'));
    }

    // ── Slot not available ────────────────────────────────────────────

    public function testRequestAppointmentReturns409WhenSlotNotAvailable(): void
    {
        // Create therapist but no schedule, so no slots are available
        $userRepo = self::getContainer()->get(UserRepositoryInterface::class);
        $therapist = DomainTestHelper::createTherapist();
        $userRepo->save($therapist);

        $patientToken = $this->createPatientWithProfileAndGetToken();

        $this->jsonRequest('POST', '/api/patient/appointments', [
            'slot_start_time' => '2026-06-01T10:00:00-04:00',
            'modality' => 'ONLINE',
        ], $patientToken);

        $this->assertResponseStatusCodeSame(409);
        $data = $this->getResponseData();
        $this->assertFalse($data['success']);
    }

    // ── Invalid lock token ────────────────────────────────────────────

    public function testRequestAppointmentReturns400WhenNoSlotLockHoldsTheToken(): void
    {
        $this->createTherapistWithSchedule();
        $patientToken = $this->createPatientWithProfileAndGetToken();

        $this->jsonRequest('POST', '/api/patient/appointments', [
            'slot_start_time' => '2026-06-01T09:30:00-04:00',
            'modality' => 'ONLINE',
            'lock_token' => 'no-such-lock',
        ], $patientToken);

        $this->assertResponseStatusCodeSame(400);
        $this->assertSame('INVALID_LOCK_TOKEN', Json::at($this->getResponseData(), 'error', 'code'));
    }

    // ── Authentication ────────────────────────────────────────────────

    public function testRequestAppointmentReturns401WithoutToken(): void
    {
        $this->jsonRequest('POST', '/api/patient/appointments', [
            'slot_start_time' => '2026-06-01T09:30:00-04:00',
            'modality' => 'ONLINE',
        ]);

        $this->assertResponseStatusCodeSame(401);
    }

    public function testRequestAppointmentReturns403WithTherapistToken(): void
    {
        $therapistToken = $this->createTherapistAndGetToken();

        $this->jsonRequest('POST', '/api/patient/appointments', [
            'slot_start_time' => '2026-06-01T09:30:00-04:00',
            'modality' => 'ONLINE',
        ], $therapistToken);

        $this->assertResponseStatusCodeSame(403);
    }
}
