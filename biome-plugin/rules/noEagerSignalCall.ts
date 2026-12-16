import { ast, defineRule, registerDiagnostic } from '@biomejs/runtime/plugin';
import { calledSynchronouslyInJsx, isGetterBinding, referencedIdentifier } from './_shared.ts';

export const noEagerSignalCall = defineRule({
	query: ast('JS_CALL_EXPRESSION', { semantic: true }),
	run(node, ctx) {
		if (!calledSynchronouslyInJsx(node)) return;

		const identifier = referencedIdentifier(node.callee);
		if (!identifier) return;

		const binding = ctx.model.binding(identifier);
		if (!binding) return; // imported/global helpers such as unsafe(), cls()
		if (!isGetterBinding(binding, ctx)) return;

		registerDiagnostic(
			identifier,
			'error',
			'Signal getter called synchronously in JSX: the subscription attaches to the nearest ancestor\'s tracking scope, not this element. Check whether this is intended — pass the getter directly (`count`) or wrap the expression in an arrow function (`() => count()`). If the eager read is intentional, say so explicitly with `// biome-ignore lint/plugin: reason` on the preceding line.',
		);
	},
});
