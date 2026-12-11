<?php

declare(strict_types=1);

namespace App\Tests\PHPStan\Rule;

use App\Domain\Exception\DomainException;
use PhpParser\Node;
use PHPStan\Analyser\Scope;
use PHPStan\Node\InClassNode;
use PHPStan\Rules\Rule;
use PHPStan\Rules\RuleErrorBuilder;

/**
 * Reports a DomainException subclass that is not in App\Domain\<Module>\Exception.
 *
 * @implements Rule<InClassNode>
 */
final class DomainExceptionLocationRule implements Rule
{
    private const string MODULE_EXCEPTION_NAMESPACE = '/^App\\\\Domain\\\\[A-Za-z]+\\\\Exception\\\\[A-Za-z]+$/';

    public function getNodeType(): string
    {
        return InClassNode::class;
    }

    public function processNode(Node $node, Scope $scope): array
    {
        $class = $node->getClassReflection();
        if (!$class->isSubclassOf(DomainException::class)) {
            return [];
        }
        if (preg_match(self::MODULE_EXCEPTION_NAMESPACE, $class->getName()) === 1) {
            return [];
        }

        return [
            RuleErrorBuilder::message(sprintf(
                '%s extends DomainException but is not in App\Domain\<Module>\Exception.',
                $class->getName(),
            ))
                ->identifier('architecture.domainExceptionLocation')
                ->tip('Move it next to its module\'s other exceptions. See .claude/rules/api-architecture.md.')
                ->build(),
        ];
    }
}
