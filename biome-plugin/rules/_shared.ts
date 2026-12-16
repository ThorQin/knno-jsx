import type {
	AnyJsAstNode,
	Binding,
	JsCallExpression,
	JsReferenceIdentifier,
	SemanticRuleContext,
} from '@biomejs/runtime/plugin';

export const SIGNAL_FACTORIES = new Set(['signal', 'arraySignal']);
export const DERIVED_FACTORY = 'derived';

export const FUNCTION_KINDS = new Set([
	'JS_ARROW_FUNCTION_EXPRESSION',
	'JS_FUNCTION_EXPRESSION',
	'JS_FUNCTION_DECLARATION',
]);
const JSX_EXPRESSION_KINDS = new Set([
	'JSX_EXPRESSION_CHILD',
	'JSX_EXPRESSION_ATTRIBUTE_VALUE',
]);

/** Name of the callee, including `obj.signal()` style factories. */
export function calleeName(callee: AnyJsAstNode | undefined): string {
	if (!callee) return '';
	const name = callee.text.split('.').pop() ?? '';
	return name.replace(/\(.*$/, '').trim();
}

/** Extract the reference identifier from a callee such as `count` or `(count)`. */
export function referencedIdentifier(
	callee: AnyJsAstNode | undefined,
): JsReferenceIdentifier | undefined {
	if (!callee) return undefined;
	if (callee.kind === 'JS_IDENTIFIER_EXPRESSION') {
		return (callee as { name?: JsReferenceIdentifier }).name;
	}
	if (callee.kind === 'JS_REFERENCE_IDENTIFIER') return callee as JsReferenceIdentifier;
	if (callee.kind === 'JS_PARENTHESIZED_EXPRESSION') {
		return referencedIdentifier((callee as { innerExpression?: AnyJsAstNode }).innerExpression);
	}
	return undefined;
}

export function escapeRegExp(text: string): string {
	return text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

export function descendantsOfKind(node: AnyJsAstNode, kind: string): AnyJsAstNode[] {
	const found: AnyJsAstNode[] = [];
	const stack = [...node.children()];
	while (stack.length) {
		const child = stack.pop()!;
		if (child.kind === kind) found.push(child);
		stack.push(...child.children());
	}
	return found;
}

/** True when the node sits inside any JSX `{...}` expression. */
export function insideJsxExpression(node: AnyJsAstNode): boolean {
	return node.ancestors().some((a) => JSX_EXPRESSION_KINDS.has(a.kind));
}

/**
 * True when the node executes synchronously while building JSX output. Calls
 * inside function bodies run later in the framework's subscription scope.
 */
export function calledSynchronouslyInJsx(node: AnyJsAstNode): boolean {
	for (const ancestor of node.ancestors()) {
		if (FUNCTION_KINDS.has(ancestor.kind)) return false;
		if (JSX_EXPRESSION_KINDS.has(ancestor.kind)) return true;
	}
	return false;
}

/** Number of arguments in a call, ignoring commas and trivia. */
export function argumentCount(call: JsCallExpression): number {
	return (call as { arguments?: { args?: readonly AnyJsAstNode[] } }).arguments?.args?.length ?? 0;
}

/** First argument expression of a call. */
export function firstArgument(call: JsCallExpression): AnyJsAstNode | undefined {
	return (call as { arguments?: { args?: readonly AnyJsAstNode[] } }).arguments?.args?.[0];
}

function enclosingDeclarator(binding: Binding): AnyJsAstNode | undefined {
	for (const ancestor of binding.syntax().ancestors()) {
		if (ancestor.kind === 'JS_VARIABLE_DECLARATOR') return ancestor;
		if (FUNCTION_KINDS.has(ancestor.kind) || ancestor.kind === 'JS_FUNCTION_BODY') return undefined;
	}
	return undefined;
}

/**
 * Describe a binding created by a signal factory. `index` is the position in
 * the destructuring array (0 getter, 1 setter, 2 array editor); `-1` means a
 * plain binding, e.g. `const sum = derived(...)`.
 */
export function signalBindingInfo(
	binding: Binding,
	ctx: SemanticRuleContext,
	seen: Set<Binding> = new Set(),
): { factory: string; index: number } | undefined {
	if (seen.has(binding)) return undefined;
	seen.add(binding);

	const declarator = enclosingDeclarator(binding);
	if (!declarator) return undefined;
	const init = (declarator as { initializer?: { expression?: AnyJsAstNode } }).initializer
		?.expression;
	if (!init) return undefined;

	if (init.kind === 'JS_IDENTIFIER_EXPRESSION') {
		const ref = (init as { name?: JsReferenceIdentifier }).name;
		const source = ref && ctx.model.binding(ref);
		return source ? signalBindingInfo(source, ctx, seen) : undefined;
	}
	if (init.kind !== 'JS_CALL_EXPRESSION') return undefined;

	const factory = calleeName((init as JsCallExpression).callee);
	const id = (declarator as { id?: AnyJsAstNode }).id;
	if (!id) return undefined;
	if (id.kind === 'JS_IDENTIFIER_BINDING') return { factory, index: -1 };
	if (id.kind !== 'JS_ARRAY_BINDING_PATTERN') return undefined;

	const name = binding.syntax().text;
	const list = id.children().find((child) => child.kind === 'JS_ARRAY_BINDING_PATTERN_ELEMENT_LIST');
	const elements = list?.children() ?? [];
	const index = elements.findIndex((element) => {
		const text = element.text;
		return text === name || text.startsWith(`${name} `) || text.startsWith(`${name}=`);
	});
	return index < 0 ? undefined : { factory, index };
}

function annotationDeclaresGetter(
	node: AnyJsAstNode,
	name: string,
	ctx: SemanticRuleContext,
): boolean {
	const pattern = new RegExp(
		`\\b${escapeRegExp(name)}\\s*\\??\\s*:\\s*[^,;}]*SignalGetter\\b`,
	);
	if (node.text.includes('SignalGetter') && pattern.test(node.text)) return true;

	for (const ref of descendantsOfKind(node, 'JS_REFERENCE_IDENTIFIER')) {
		const typeBinding = ctx.model.binding(ref as JsReferenceIdentifier);
		if (!typeBinding) continue;
		for (const ancestor of typeBinding.syntax().ancestors()) {
			if (
				(ancestor.kind === 'TS_TYPE_ALIAS_DECLARATION' ||
					ancestor.kind === 'TS_INTERFACE_DECLARATION') &&
				pattern.test(ancestor.text)
			) {
				return true;
			}
		}
	}
	return false;
}

/** Whether a binding holds a signal getter (including typed props). */
export function isGetterBinding(
	binding: Binding,
	ctx: SemanticRuleContext,
	seen: Set<Binding> = new Set(),
): boolean {
	if (seen.has(binding)) return false;
	seen.add(binding);

	const syntax = binding.syntax();
	const name = syntax.text;
	for (const ancestor of syntax.ancestors()) {
		if (
			ancestor.kind === 'TS_TYPE_ANNOTATION' ||
			ancestor.kind === 'JS_FORMAL_PARAMETER' ||
			ancestor.kind === 'JS_VARIABLE_DECLARATOR'
		) {
			if (annotationDeclaresGetter(ancestor, name, ctx)) return true;
		}
	}

	const info = signalBindingInfo(binding, ctx, new Set());
	if (!info) return false;
	if (info.factory === DERIVED_FACTORY && info.index === -1) return true;
	return SIGNAL_FACTORIES.has(info.factory) && info.index === 0;
}

/** Whether a binding is a setter from `signal()` / `arraySignal()`. */
export function isSetterBinding(binding: Binding, ctx: SemanticRuleContext): boolean {
	const info = signalBindingInfo(binding, ctx);
	return Boolean(info && SIGNAL_FACTORIES.has(info.factory) && info.index === 1);
}

/** Whether a binding is an arraySignal getter (or its direct alias). */
export function isArrayGetterBinding(binding: Binding, ctx: SemanticRuleContext): boolean {
	const info = signalBindingInfo(binding, ctx);
	return Boolean(info && info.factory === 'arraySignal' && info.index === 0);
}

/** Whether a binding was imported from `@knno/jsx`, optionally by a given name. */
export function isImportedFromJsx(
	binding: Binding,
	name?: string,
): boolean {
	const bindingName = binding.syntax().text;
	for (const ancestor of binding.syntax().ancestors()) {
		if (ancestor.kind !== 'JS_IMPORT' || !ancestor.text.includes('@knno/jsx')) continue;
		if (!name) return true;
		if (bindingName === name || ancestor.text.includes(`${name} as ${bindingName}`)) return true;
	}
	return false;
}

/** Resolve an expression that is either `getter` or `getter()` to its binding. */
export function getterBindingFromExpression(
	node: AnyJsAstNode | undefined,
	ctx: SemanticRuleContext,
): Binding | undefined {
	if (!node) return undefined;
	let target: AnyJsAstNode | undefined = node;
	if (target.kind === 'JS_CALL_EXPRESSION') {
		target = (target as JsCallExpression).callee as AnyJsAstNode | undefined;
	}
	if (!target) return undefined;
	const identifier = referencedIdentifier(target);
	if (!identifier) return undefined;
	return ctx.model.binding(identifier);
}

/** Whether a function expression returns a function at its top level. */
export function returnsFunction(fn: AnyJsAstNode | undefined): boolean {
	if (!fn) return false;
	if (
		fn.kind === 'JS_ARROW_FUNCTION_EXPRESSION' &&
		!fn.children().some((c) => c.kind === 'JS_FUNCTION_BODY')
	) {
		const body = (fn as { body?: AnyJsAstNode }).body;
		return Boolean(body && FUNCTION_KINDS.has(body.kind));
	}
	// Compare source text rather than object identity: Biome does not guarantee
	// stable identities for repeated node accesses.
	return descendantsOfKind(fn, 'JS_RETURN_STATEMENT').some((ret) =>
		/^\s*return\s*(?:\([^)]*\)\s*=>|function\b|[\w$]+\s*=>)/.test(ret.text),
	);
}
