import { ast, defineRule, registerDiagnostic, type AnyJsAstNode } from '@biomejs/runtime/plugin';
import { firstArgument, isImportedFromJsx, referencedIdentifier } from './_shared.ts';

function isStaticHtml(node: AnyJsAstNode | undefined): boolean {
	if (!node) return false;
	if (node.kind === 'JS_STRING_LITERAL_EXPRESSION') return true;
	if (node.kind === 'JS_TEMPLATE_EXPRESSION') {
		// A template is static when it has no `${...}` interpolation.
		const stack = [...node.children()];
		while (stack.length) {
			const child = stack.pop()!;
			if (child.kind === 'JS_TEMPLATE_ELEMENT') return false;
			stack.push(...child.children());
		}
		return true;
	}
	return false;
}

export const noUnsafeDynamicHtml = defineRule({
	query: ast('JS_CALL_EXPRESSION', { semantic: true }),
	run(node, ctx) {
		const identifier = referencedIdentifier(node.callee);
		if (!identifier) return;
		const binding = ctx.model.binding(identifier);
		if (!binding || !isImportedFromJsx(binding, 'unsafe')) return;
		if (isStaticHtml(firstArgument(node))) return;

		registerDiagnostic(
			identifier,
			'warning',
			'`unsafe()` injects raw HTML. Passing a dynamic value risks XSS — use a static string, sanitize explicitly, or suppress with a reason if the input is trusted.',
		);
	},
});
