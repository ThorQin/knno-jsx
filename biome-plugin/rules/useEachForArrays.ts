import { ast, defineRule, registerDiagnostic, type AnyJsAstNode } from '@biomejs/runtime/plugin';
import { getterBindingFromExpression, insideJsxExpression, isArrayGetterBinding } from './_shared.ts';

export const useEachForArrays = defineRule({
	query: ast('JS_CALL_EXPRESSION', { semantic: true }),
	run(node, ctx) {
		const callee = (node as { callee?: AnyJsAstNode }).callee;
		if (!callee || callee.kind !== 'JS_STATIC_MEMBER_EXPRESSION') return;
		const member = (callee as { member?: AnyJsAstNode }).member;
		if (member?.text !== 'map' || !insideJsxExpression(node)) return;

		const object = (callee as { object?: AnyJsAstNode }).object;
		const binding = getterBindingFromExpression(object, ctx);
		if (!binding || !isArrayGetterBinding(binding, ctx)) return;

		registerDiagnostic(
			member,
			'warning',
			'`map()` on an array signal rebuilds the whole list on every update. Prefer `each(items, (item, value, index) => ...)` for keyed DOM diffing.',
		);
	},
});
