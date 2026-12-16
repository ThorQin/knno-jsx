import { ast, defineRule, registerDiagnostic, type AnyJsAstNode } from '@biomejs/runtime/plugin';
import { getterBindingFromExpression, isArrayGetterBinding } from './_shared.ts';

export const noBareArrayGetter = defineRule({
	query: ast('JSX_EXPRESSION_CHILD', { semantic: true }),
	run(node, ctx) {
		const expression = (node as { expression?: AnyJsAstNode }).expression;
		if (expression?.kind !== 'JS_IDENTIFIER_EXPRESSION') return;
		const binding = getterBindingFromExpression(expression, ctx);
		if (!binding || !isArrayGetterBinding(binding, ctx)) return;

		registerDiagnostic(
			expression,
			'error',
			'An array signal getter renders as a function, not as its items. Use `each(items, (item, value, index) => ...)`.',
		);
	},
});
