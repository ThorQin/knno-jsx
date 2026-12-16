import { ast, defineRule, registerDiagnostic, type AnyJsAstNode } from '@biomejs/runtime/plugin';
import {
	FUNCTION_KINDS,
	getterBindingFromExpression,
	isGetterBinding,
} from './_shared.ts';

function nativeInputElement(attribute: AnyJsAstNode): boolean {
	let element: AnyJsAstNode | undefined = attribute;
	while (element && element.kind !== 'JSX_OPENING_ELEMENT' && element.kind !== 'JSX_SELF_CLOSING_ELEMENT') {
		element = element.parent;
	}
	if (!element) return false;
	const name = (element as { name?: AnyJsAstNode }).name;
	return name?.kind === 'JSX_NAME' && ['input', 'textarea'].includes(name.text);
}

export const usePropValueForInputs = defineRule({
	query: ast('JSX_ATTRIBUTE', { semantic: true }),
	run(node, ctx) {
		const name = (node as { name?: AnyJsAstNode }).name;
		// `prop:value` is already the correct form.
		if (!name || name.kind !== 'JSX_NAME' || name.text !== 'value') return;
		if (!nativeInputElement(node)) return;

		const initializer = (node as { initializer?: { value?: AnyJsAstNode } }).initializer;
		if (initializer?.value?.kind !== 'JSX_EXPRESSION_ATTRIBUTE_VALUE') return;
		const expression = (initializer.value as { expression?: AnyJsAstNode }).expression;
		if (!expression) return;

		const binding = getterBindingFromExpression(expression, ctx);
		const reactive =
			FUNCTION_KINDS.has(expression.kind) ||
			Boolean(binding && isGetterBinding(binding, ctx));
		if (!reactive) return;

		registerDiagnostic(
			name,
			'warning',
			'`value={...}` sets an HTML attribute and will not update the input\'s displayed value. Use `prop:value={...}` for a reactive binding.',
		);
	},
});
