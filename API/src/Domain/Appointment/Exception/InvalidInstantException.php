<?php

declare(strict_types=1);

namespace App\Domain\Appointment\Exception;

use App\Domain\Exception\DomainException;

final class InvalidInstantException extends DomainException
{
    public function __construct(string $message = 'Invalid Instant.', string $errorCode = 'INVALID_INSTANT')
    {
        parent::__construct(
            message: $message,
            errorCode: $errorCode,
        );
    }

    public static function notAnInstant(string $text): self
    {
        return new self("'{$text}' is not an ISO-8601 instant with an offset.");
    }
}
