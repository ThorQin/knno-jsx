import { ast, defineRule, registerDiagnostic } from '@biomejs/runtime/plugin';
import { argumentCount, isSetterBinding, referencedIdentifier } from './_shared.ts';

export const noEmptySetterCall = defineRule({
	query: ast('JS_CALL_EXPRESSION', { semantic: true }),
	run(node, ctx) {
		if (argumentCount(node) !== 0) return;

		const identifier = referencedIdentifier(node.callee);
		if (!identifier) return;
		const binding = ctx.model.binding(identifier);
		if (!binding || !isSetterBinding(binding, ctx)) return;

		registerDiagnostic(
			identifier,
			'error',
			'Signal setter called without a value — this sets the signal to `undefined`. Pass the new value explicitly.',
		);
	},
});
