<?php

declare(strict_types=1);

namespace App\Tests\Unit\PHPStan\Rule;

use App\Tests\PHPStan\Rule\DomainExceptionLocationRule;
use PHPStan\Rules\Rule;
use PHPStan\Testing\RuleTestCase;

/** @extends RuleTestCase<DomainExceptionLocationRule> */
final class DomainExceptionLocationRuleTest extends RuleTestCase
{
    protected function getRule(): Rule
    {
        return new DomainExceptionLocationRule();
    }

    public function testADomainExceptionOutsideAModuleExceptionNamespaceIsReported(): void
    {
        $this->analyse([__DIR__ . '/Fixture/MisplacedDomainException.php'], [
            [
                'App\Tests\Unit\PHPStan\Rule\Fixture\MisplacedDomainException extends DomainException '
                . 'but is not in App\Domain\<Module>\Exception.',
                9,
                'Move it next to its module\'s other exceptions. See .claude/rules/api-architecture.md.',
            ],
        ]);
    }

    public function testADomainExceptionInItsModuleIsLeftAlone(): void
    {
        $this->analyse([__DIR__ . '/../../../../src/Domain/Appointment/Exception/ScheduleConflictException.php'], []);
    }

    public function testTheAbstractBaseIsLeftAlone(): void
    {
        $this->analyse([__DIR__ . '/../../../../src/Domain/Exception/DomainException.php'], []);
    }

    public function testOtherClassesAreLeftAlone(): void
    {
        $this->analyse([__DIR__ . '/Fixture/NotAnAssert.php'], []);
    }
}
