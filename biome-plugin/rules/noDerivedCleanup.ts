import { ast, defineRule, registerDiagnostic } from '@biomejs/runtime/plugin';
import {
	firstArgument,
	isImportedFromJsx,
	referencedIdentifier,
	returnsFunction,
} from './_shared.ts';

export const noDerivedCleanup = defineRule({
	query: ast('JS_CALL_EXPRESSION', { semantic: true }),
	run(node, ctx) {
		const identifier = referencedIdentifier(node.callee);
		if (!identifier) return;
		const binding = ctx.model.binding(identifier);
		if (!binding || !isImportedFromJsx(binding, 'derived')) return;
		if (!returnsFunction(firstArgument(node))) return;

		registerDiagnostic(
			identifier,
			'error',
			'`derived(fn)` stores fn\'s return value as the signal value, so a returned function becomes the value (and leaks the resource it was meant to clean up). Put cleanup in `effect()` instead.',
		);
	},
});
