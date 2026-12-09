<?php

declare(strict_types=1);

namespace App\Tests\Unit\Application\Shared;

use App\Application\Shared\InstantParser;
use App\Domain\Appointment\Exception\InvalidInstantException;
use App\Tests\Helper\UsesUtcInstants;
use PHPUnit\Framework\Attributes\DataProvider;
use PHPUnit\Framework\TestCase;

final class InstantParserTest extends TestCase
{
    use UsesUtcInstants;

    public function testReadsZuluAsUtc(): void
    {
        self::assertInstantIs('2026-06-02T09:00:00+00:00', InstantParser::fromIso8601('2026-06-02T09:00:00Z'));
    }

    public function testReadsANegativeOffsetAndKeepsIt(): void
    {
        $instant = InstantParser::fromIso8601('2026-06-01T09:00:00-04:00');

        self::assertInstantIs('2026-06-01T13:00:00+00:00', $instant);
        $this->assertSame('-04:00', $instant->format('P'));
    }

    public function testReadsAnOffsetFarAheadOfUtcOntoTheUtcDay(): void
    {
        self::assertInstantIs('2026-06-01T14:00:00+00:00', InstantParser::fromIso8601('2026-06-02T04:00:00+14:00'));
    }

    public function testKeepsFractionalSeconds(): void
    {
        $this->assertSame('250000', InstantParser::fromIso8601('2026-06-02T09:00:00.25Z')->format('u'));
    }

    public function testRefusesTextWithNoOffset(): void
    {
        $this->expectException(InvalidInstantException::class);

        InstantParser::fromIso8601('2026-06-02T09:00:00');
    }

    /**
     * @return iterable<string, array{string}>
     */
    public static function malformedText(): iterable
    {
        yield 'space instead of T' => ['2026-06-02 09:00:00Z'];
        yield 'offset without colon' => ['2026-06-02T09:00:00+0000'];
        yield 'impossible date' => ['2026-02-31T09:00:00Z'];
        yield 'impossible hour' => ['2026-06-02T25:00:00Z'];
        yield 'trailing text' => ['2026-06-02T09:00:00Z junk'];
        yield 'leading text' => ['x2026-06-02T09:00:00Z'];
        yield 'no seconds' => ['2026-06-02T09:00Z'];
        yield 'zone name' => ['2026-06-02T09:00:00 America/Caracas'];
        yield 'empty' => [''];
    }

    #[DataProvider('malformedText')]
    public function testRefusesMalformedText(string $text): void
    {
        $this->expectException(InvalidInstantException::class);

        InstantParser::fromIso8601($text);
    }

    public function testRefusalNamesTheTextAndCarriesTheErrorCode(): void
    {
        try {
            InstantParser::fromIso8601('2026-06-02T09:00:00');
            $this->fail('No exception thrown.');
        } catch (InvalidInstantException $invalidInstantException) {
            $this->assertSame('INVALID_INSTANT', $invalidInstantException->getErrorCode());
            $this->assertSame(
                "'2026-06-02T09:00:00' is not an ISO-8601 instant with an offset.",
                $invalidInstantException->getMessage(),
            );
        }
    }
}
