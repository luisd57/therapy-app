<?php

declare(strict_types=1);

namespace App\Tests\Unit\PHPStan\Rule\Fixture;

use App\Domain\Exception\DomainException;

final class MisplacedDomainException extends DomainException
{
}
