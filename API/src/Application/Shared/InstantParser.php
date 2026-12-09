<?php

declare(strict_types=1);

namespace App\Application\Shared;

use App\Domain\Appointment\Exception\InvalidInstantException;
use DateTimeImmutable;

/**
 * Reads an Instant from request text, the reverse of InstantFormatter.
 * Text with no offset is refused, not read in the process zone. See ADR 0001.
 */
final readonly class InstantParser
{
    private const string FORMAT = 'Y-m-d\TH:i:sP';

    /**
     * @throws InvalidInstantException
     */
    public static function fromIso8601(string $text): DateTimeImmutable
    {
        $pattern = '/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2}:\d{2})(?:\.\d+)?(Z|[+-]\d{2}:\d{2})$/';

        if (preg_match($pattern, $text, $matches) !== 1) {
            throw InvalidInstantException::notAnInstant($text);
        }

        $offset = $matches[3] === 'Z' ? '+00:00' : $matches[3];
        $normalized = $matches[1] . 'T' . $matches[2] . $offset;

        $parsed = DateTimeImmutable::createFromFormat(self::FORMAT, $normalized);

        // Round-trip guard: createFromFormat rolls impossible dates forward
        // rather than failing, so 2026-02-31 would otherwise become 2026-03-03.
        if ($parsed === false || $parsed->format(self::FORMAT) !== $normalized) {
            throw InvalidInstantException::notAnInstant($text);
        }

        // The one bare parse allowed: the offset is checked above. It keeps fractional seconds.
        return new DateTimeImmutable($text);
    }
}
