<?php

declare(strict_types=1);

namespace App\Tests\Unit\Domain\Appointment\Entity;

use App\Domain\Appointment\Entity\ScheduleException;
use App\Domain\Appointment\Id\ExceptionId;
use App\Domain\Appointment\ValueObject\TimeSlot;
use App\Tests\Helper\DomainTestHelper;
use App\Tests\Helper\UsesUtcInstants;
use DateTimeImmutable;
use DateTimeZone;
use PHPUnit\Framework\TestCase;

final class ScheduleExceptionTest extends TestCase
{
    use UsesUtcInstants;

    public function testExceptionHoldsTheTherapistItBelongsTo(): void
    {
        $therapist = DomainTestHelper::createTherapist();

        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: $therapist,
            startDateTime: new DateTimeImmutable('2026-06-01T09:00:00+00:00'),
            endDateTime: new DateTimeImmutable('2026-06-01T17:00:00+00:00'),
            now: new DateTimeImmutable(),
            practiceTimeZone: new DateTimeZone('UTC'),
        );

        $this->assertSame($therapist, $exception->getTherapist());
        $this->assertTrue($therapist->getId()->equals($exception->getTherapistId()));
    }

    private const PRACTICE_TIMEZONE = 'America/Caracas';

    private static function practiceTimeZone(): DateTimeZone
    {
        return new DateTimeZone(self::PRACTICE_TIMEZONE);
    }

    // --- create() ---

    public function testCreateSetsAllProperties(): void
    {
        $id = ExceptionId::generate();
        $therapist = DomainTestHelper::createTherapist();
        $start = self::utc('2026-04-01 09:00');
        $end = self::utc('2026-04-01 12:00');
        $now = new DateTimeImmutable('2026-03-01T10:00:00+00:00');

        $exception = ScheduleException::create(
            id: $id,
            therapist: $therapist,
            startDateTime: $start,
            endDateTime: $end,
            now: $now,
            practiceTimeZone: self::practiceTimeZone(),
            reason: 'Personal day',
            isAllDay: false,
        );

        $this->assertTrue($id->equals($exception->getId()));
        $this->assertTrue($therapist->getId()->equals($exception->getTherapistId()));
        $this->assertSame($start, $exception->getStartDateTime());
        $this->assertSame($end, $exception->getEndDateTime());
        $this->assertSame('Personal day', $exception->getReason());
        $this->assertFalse($exception->isAllDay());
        $this->assertSame($now, $exception->getCreatedAt());
    }

    public function testCreateTrimsPaddingAroundReason(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: self::utc('2026-04-01 09:00'),
            endDateTime: self::utc('2026-04-01 12:00'),
            now: new DateTimeImmutable('2026-03-01T10:00:00+00:00'),
            practiceTimeZone: self::practiceTimeZone(),
            reason: "  Personal day \n",
        );

        $this->assertSame('Personal day', $exception->getReason());
    }

    public function testCreateWithWhitespaceOnlyReasonStoresEmpty(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: self::utc('2026-04-01 09:00'),
            endDateTime: self::utc('2026-04-01 12:00'),
            now: new DateTimeImmutable('2026-03-01T10:00:00+00:00'),
            practiceTimeZone: self::practiceTimeZone(),
            reason: " \t\n ",
        );

        $this->assertSame('', $exception->getReason());
    }

    public function testCreateWithoutReasonDefaultsToEmpty(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: self::utc('2026-04-01 09:00'),
            endDateTime: self::utc('2026-04-01 12:00'),
            now: new DateTimeImmutable(),
            practiceTimeZone: self::practiceTimeZone(),
        );

        $this->assertSame('', $exception->getReason());
    }

    public function testCreateWithAllDayFlag(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: new DateTimeImmutable('2026-04-01T00:00:00-04:00'),
            endDateTime: new DateTimeImmutable('2026-04-02T00:00:00-04:00'),
            now: new DateTimeImmutable(),
            practiceTimeZone: self::practiceTimeZone(),
            reason: 'Holiday',
            isAllDay: true,
        );

        $this->assertTrue($exception->isAllDay());
    }

    public function testCreateWithEndBeforeStartThrowsException(): void
    {
        $this->expectException(\InvalidArgumentException::class);
        $this->expectExceptionMessage('End date/time must be after start date/time.');

        ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: self::utc('2026-04-01 12:00'),
            endDateTime: self::utc('2026-04-01 09:00'),
            now: new DateTimeImmutable(),
            practiceTimeZone: self::practiceTimeZone(),
        );
    }

    public function testCreateWithEqualStartAndEndThrowsException(): void
    {
        $this->expectException(\InvalidArgumentException::class);

        $time = self::utc('2026-04-01 12:00');
        ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: $time,
            endDateTime: $time,
            now: new DateTimeImmutable(),
            practiceTimeZone: self::practiceTimeZone(),
        );
    }

    // --- all-day snapping ---

    public function testAllDayExceptionFromAFarAwayZoneCoversThePracticeLocalDay(): void
    {
        // Submitted as a working day in Kiritimati (UTC+14). Read in Caracas the
        // range is 1 June 10:00 to 18:00, so the practice-local day is 1 June.
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: new DateTimeImmutable('2026-06-02T04:00:00+14:00'),
            endDateTime: new DateTimeImmutable('2026-06-02T12:00:00+14:00'),
            now: new DateTimeImmutable('2026-05-01T00:00:00+00:00'),
            practiceTimeZone: self::practiceTimeZone(),
            reason: 'Away',
            isAllDay: true,
        );

        // Caracas is UTC-4, so its midnight is 04:00 the same day in UTC.
        self::assertInstantIs('2026-06-01T04:00:00+00:00', $exception->getStartDateTime());
        self::assertInstantIs('2026-06-02T04:00:00+00:00', $exception->getEndDateTime());
    }

    public function testAllDayExceptionBlocksThePracticeEveningAndLeavesTheNextDayAlone(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: new DateTimeImmutable('2026-06-02T04:00:00+14:00'),
            endDateTime: new DateTimeImmutable('2026-06-02T12:00:00+14:00'),
            now: new DateTimeImmutable('2026-05-01T00:00:00+00:00'),
            practiceTimeZone: self::practiceTimeZone(),
            isAllDay: true,
        );

        // A 19:00 Caracas slot sits past the end of the range the caller sent,
        // so only the snapped range reaches it.
        $evening = TimeSlot::fromStartEnd(
            new DateTimeImmutable('2026-06-01T23:00:00+00:00'),
            new DateTimeImmutable('2026-06-01T23:50:00+00:00'),
        );
        $eveningNextDay = TimeSlot::fromStartEnd(
            new DateTimeImmutable('2026-06-02T23:00:00+00:00'),
            new DateTimeImmutable('2026-06-02T23:50:00+00:00'),
        );

        $this->assertTrue($exception->overlapsTimeSlot($evening));
        $this->assertFalse($exception->overlapsTimeSlot($eveningNextDay));
    }

    public function testNonAllDayExceptionKeepsTheSubmittedRange(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: new DateTimeImmutable('2026-06-01T10:00:00-04:00'),
            endDateTime: new DateTimeImmutable('2026-06-01T12:00:00-04:00'),
            now: new DateTimeImmutable('2026-05-01T00:00:00+00:00'),
            practiceTimeZone: self::practiceTimeZone(),
            isAllDay: false,
        );

        self::assertInstantIs('2026-06-01T14:00:00+00:00', $exception->getStartDateTime());
        self::assertInstantIs('2026-06-01T16:00:00+00:00', $exception->getEndDateTime());
    }

    public function testMultiDayAllDayExceptionSnapsBothEnds(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: new DateTimeImmutable('2026-06-01T10:00:00-04:00'),
            endDateTime: new DateTimeImmutable('2026-06-03T17:00:00-04:00'),
            now: new DateTimeImmutable('2026-05-01T00:00:00+00:00'),
            practiceTimeZone: self::practiceTimeZone(),
            isAllDay: true,
        );

        self::assertInstantIs('2026-06-01T04:00:00+00:00', $exception->getStartDateTime());
        self::assertInstantIs('2026-06-04T04:00:00+00:00', $exception->getEndDateTime());
    }

    public function testAllDayExceptionStraddlingTwoPracticeDaysBlocksBoth(): void
    {
        // A caller in Madrid marking their own 2 June off. Read in Caracas that
        // is 1 June 18:00 to 2 June 18:00, so it touches two practice days.
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: new DateTimeImmutable('2026-06-02T00:00:00+02:00'),
            endDateTime: new DateTimeImmutable('2026-06-03T00:00:00+02:00'),
            now: new DateTimeImmutable('2026-05-01T00:00:00+00:00'),
            practiceTimeZone: self::practiceTimeZone(),
            isAllDay: true,
        );

        self::assertInstantIs('2026-06-01T04:00:00+00:00', $exception->getStartDateTime());
        self::assertInstantIs('2026-06-03T04:00:00+00:00', $exception->getEndDateTime());
    }

    public function testAllDayExceptionAlreadyOnPracticeMidnightsIsLeftAlone(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: new DateTimeImmutable('2026-06-01T00:00:00-04:00'),
            endDateTime: new DateTimeImmutable('2026-06-02T00:00:00-04:00'),
            now: new DateTimeImmutable('2026-05-01T00:00:00+00:00'),
            practiceTimeZone: self::practiceTimeZone(),
            isAllDay: true,
        );

        self::assertInstantIs('2026-06-01T04:00:00+00:00', $exception->getStartDateTime());
        self::assertInstantIs('2026-06-02T04:00:00+00:00', $exception->getEndDateTime());
    }

    // --- overlapsTimeSlot ---

    public function testOverlapsTimeSlotWhenOverlapping(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: self::utc('2026-04-01 10:00'),
            endDateTime: self::utc('2026-04-01 12:00'),
            now: new DateTimeImmutable(),
            practiceTimeZone: self::practiceTimeZone(),
        );

        $slot = TimeSlot::fromStartEnd(
            self::utc('2026-04-01 11:00'),
            self::utc('2026-04-01 11:50'),
        );

        $this->assertTrue($exception->overlapsTimeSlot($slot));
    }

    public function testOverlapsTimeSlotWhenPartiallyOverlapping(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: self::utc('2026-04-01 10:00'),
            endDateTime: self::utc('2026-04-01 11:00'),
            now: new DateTimeImmutable(),
            practiceTimeZone: self::practiceTimeZone(),
        );

        $slot = TimeSlot::fromStartEnd(
            self::utc('2026-04-01 10:30'),
            self::utc('2026-04-01 11:30'),
        );

        $this->assertTrue($exception->overlapsTimeSlot($slot));
    }

    public function testOverlapsTimeSlotWhenNotOverlapping(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: self::utc('2026-04-01 10:00'),
            endDateTime: self::utc('2026-04-01 11:00'),
            now: new DateTimeImmutable(),
            practiceTimeZone: self::practiceTimeZone(),
        );

        $slot = TimeSlot::fromStartEnd(
            self::utc('2026-04-01 14:00'),
            self::utc('2026-04-01 14:50'),
        );

        $this->assertFalse($exception->overlapsTimeSlot($slot));
    }

    public function testOverlapsTimeSlotWhenAdjacentDoesNotOverlap(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: self::utc('2026-04-01 10:00'),
            endDateTime: self::utc('2026-04-01 11:00'),
            now: new DateTimeImmutable(),
            practiceTimeZone: self::practiceTimeZone(),
        );

        $slot = TimeSlot::fromStartEnd(
            self::utc('2026-04-01 11:00'),
            self::utc('2026-04-01 11:50'),
        );

        $this->assertFalse($exception->overlapsTimeSlot($slot));
    }

    public function testOverlapsTimeSlotWhenStartingAtSlotEndDoesNotOverlap(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: self::utc('2026-04-01 10:00'),
            endDateTime: self::utc('2026-04-01 11:00'),
            now: self::utc('2026-03-01 10:00'),
            practiceTimeZone: self::practiceTimeZone(),
        );

        $slot = TimeSlot::fromStartEnd(
            self::utc('2026-04-01 09:10'),
            self::utc('2026-04-01 10:00'),
        );

        $this->assertFalse($exception->overlapsTimeSlot($slot));
    }

    public function testOverlapsTimeSlotWhenStartingOneMinuteBeforeSlotEndOverlaps(): void
    {
        $exception = ScheduleException::create(
            id: ExceptionId::generate(),
            therapist: DomainTestHelper::createTherapist(),
            startDateTime: self::utc('2026-04-01 09:59'),
            endDateTime: self::utc('2026-04-01 11:00'),
            now: self::utc('2026-03-01 10:00'),
            practiceTimeZone: self::practiceTimeZone(),
        );

        $slot = TimeSlot::fromStartEnd(
            self::utc('2026-04-01 09:10'),
            self::utc('2026-04-01 10:00'),
        );

        $this->assertTrue($exception->overlapsTimeSlot($slot));
    }

    // --- reconstitute ---

    public function testReconstituteRestoresAllProperties(): void
    {
        $id = ExceptionId::generate();
        $therapist = DomainTestHelper::createTherapist();
        $start = self::utc('2026-04-01 09:00');
        $end = self::utc('2026-04-01 17:00');
        $createdAt = new DateTimeImmutable('-1 day');

        $exception = ScheduleException::reconstitute(
            id: $id,
            therapist: $therapist,
            startDateTime: $start,
            endDateTime: $end,
            reason: 'Vacation',
            isAllDay: true,
            createdAt: $createdAt,
        );

        $this->assertTrue($id->equals($exception->getId()));
        $this->assertTrue($therapist->getId()->equals($exception->getTherapistId()));
        $this->assertSame($start, $exception->getStartDateTime());
        $this->assertSame($end, $exception->getEndDateTime());
        $this->assertSame('Vacation', $exception->getReason());
        $this->assertTrue($exception->isAllDay());
        $this->assertSame($createdAt, $exception->getCreatedAt());
    }
}
