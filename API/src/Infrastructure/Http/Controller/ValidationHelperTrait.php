<?php

declare(strict_types=1);

namespace App\Infrastructure\Http\Controller;

use App\Application\Shared\InstantParser;
use App\Domain\Appointment\Exception\InvalidInstantException;
use App\Domain\User\ValueObject\Timezone;

trait ValidationHelperTrait
{
    /**
     * A bare calendar day, only for therapist-facing ranges read in the practice zone.
     * Anything naming a moment must use isValidInstant() instead.
     */
    protected function isValidDate(string $date): bool
    {
        $parsed = \DateTimeImmutable::createFromFormat('Y-m-d', $date);

        return $parsed !== false && $parsed->format('Y-m-d') === $date;
    }

    /**
     * Delegates to InstantParser, so the Application handlers refuse exactly what this refuses.
     * Offset-less input is rejected, not guessed: picking a zone silently is the bug to avoid.
     */
    protected function isValidInstant(string $instant): bool
    {
        try {
            InstantParser::fromIso8601($instant);

            return true;
        } catch (InvalidInstantException) {
            return false;
        }
    }

    /**
     * Delegates to the value object so there is one definition of a valid zone.
     * Notably rejects fixed offsets like '-04:00', which carry no DST rules.
     */
    protected function isValidTimezone(string $timezone): bool
    {
        try {
            Timezone::fromString($timezone);

            return true;
        } catch (\InvalidArgumentException) {
            return false;
        }
    }

    protected function isValidModality(string $modality): bool
    {
        return in_array($modality, ['ONLINE', 'IN_PERSON'], true);
    }
}
