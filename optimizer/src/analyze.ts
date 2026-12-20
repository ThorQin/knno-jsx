/**
 * JSX AST analysis: walks a JSX element tree and produces a template descriptor.
 */
// @ts-nocheck — @babel/types type guards don't narrow unions in TS 6.0

import _bt from '@babel/types';
import type * as t from '@babel/types';
const bt = typeof _bt === 'object' ? _bt : (_bt as any).default;

// ─── Types ───────────────────────────────────────────────────────────────────

export interface ElementDesc {
	varName: string;
	parentVar: string | null;
	childIndex: number;
	tag: string;
}

export type Binding =
	| { type: 'attr'; nodeVar: string; attr: string; expr: t.Expression }
	| { type: 'class'; nodeVar: string; expr: t.Expression }
	| { type: 'style'; nodeVar: string; expr: t.Expression; reactive: boolean }
	| { type: 'styleProps'; nodeVar: string; props: { property: string; expr: t.Expression }[] }
	| { type: 'prop'; nodeVar: string; prop: string; expr: t.Expression }
	| { type: 'event'; nodeVar: string; event: string; expr: t.Expression; capture: boolean }
	| { type: 'ref'; nodeVar: string; expr: t.Expression }
	| { type: 'child'; nodeVar: string; expr: t.Expression };

export interface AnalysisResult {
	optimizable: boolean;
	html: string;
	elements: ElementDesc[];
	bindings: Binding[];
	singleRoot: boolean;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────

function isStaticExpr(node: t.Node): node is t.StringLiteral | t.NumericLiteral | t.BooleanLiteral | t.NullLiteral {
	return bt.isStringLiteral(node) || bt.isNumericLiteral(node) || bt.isBooleanLiteral(node) || bt.isNullLiteral(node);
}

/** Extract the Expression from a JSXAttribute value. */
function valueToExpr(value: t.JSXAttribute['value']): t.Expression | null {
	if (value === null || value === undefined) return null;
	if (bt.isStringLiteral(value)) return value;
	if (bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) return value.expression;
	// JSXElement / JSXFragment as attribute values are not supported as expressions
	return null;
}

function isEventAttr(name: string): { event: string; capture: boolean } | null {
	if (!name.startsWith('on')) return null;
	let capture = false;
	let eventName = name;
	if (name.endsWith('Capture') && name !== 'onGotPointerCapture' && name !== 'onLostPointerCapture') {
		capture = true;
		eventName = name.substring(0, name.length - 7);
	}
	return { event: eventName.substring(2).toLowerCase(), capture };
}

const VOID_ELEMENTS = new Set(['area', 'base', 'br', 'col', 'embed', 'hr', 'img', 'input', 'link', 'meta', 'param', 'source', 'track', 'wbr']);

function isVoidElement(tagName: string): boolean {
	return VOID_ELEMENTS.has(tagName.toLowerCase());
}

function escapeAttr(str: string): string {
	return str.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
}

function escapeText(str: string): string {
	return str.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

/**
 * Clean JSX text whitespace like Babel's cleanJSXElementLiteralChild:
 * strip indentation and blank lines, keep a single space between non-empty lines.
 */
function cleanJSXText(value: string): string {
	const lines = value.split(/\r\n|\n|\r/);
	let lastNonEmpty = 0;
	for (let i = 0; i < lines.length; i++) if (/[^ \t]/.test(lines[i])) lastNonEmpty = i;
	let str = '';
	for (let i = 0; i < lines.length; i++) {
		const isFirst = i === 0;
		const isLast = i === lines.length - 1;
		const isLastNonEmpty = i === lastNonEmpty;
		let line = lines[i].replace(/\t/g, ' ');
		if (!isFirst) line = line.replace(/^ +/, '');
		if (!isLast) line = line.replace(/ +$/, '');
		if (line) str += line + (isLastNonEmpty ? '' : ' ');
	}
	return str;
}

function camelToKebab(str: string): string {
	return str.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

// ─── Context ─────────────────────────────────────────────────────────────────

interface Ctx {
	counter: number;
	elements: ElementDesc[];
	bindings: Binding[];
}

// ─── Public API ──────────────────────────────────────────────────────────────

export function analyzeElement(element: t.JSXElement): AnalysisResult {
	const ctx: Ctx = { counter: 0, elements: [], bindings: [] };
	const html = processElement(element, ctx, null, 0);
	if (html === null) return { optimizable: false, html: '', elements: [], bindings: [], singleRoot: false };
	return { optimizable: true, html, elements: ctx.elements, bindings: ctx.bindings, singleRoot: true };
}

export function analyzeFragment(fragment: t.JSXFragment): AnalysisResult {
	const ctx: Ctx = { counter: 0, elements: [], bindings: [] };
	const parts: string[] = [];
	let elIdx = 0;
	for (const child of fragment.children) {
		const part = processChild(child, ctx, null, elIdx);
		if (part === null) return { optimizable: false, html: '', elements: [], bindings: [], singleRoot: false };
		parts.push(part);
		if (bt.isJSXElement(child) || bt.isJSXFragment(child)) elIdx++;
	}
	return { optimizable: true, html: parts.join(''), elements: ctx.elements, bindings: ctx.bindings, singleRoot: false };
}

// ─── Element Processing ─────────────────────────────────────────────────────

function processElement(
	element: t.JSXElement,
	ctx: Ctx,
	parentVar: string | null,
	childIndex: number,
): string | null {
	const { openingElement: opening } = element;

	// Must be a string tag name (lowercase = HTML element)
	const tagName = resolveTagName(opening.name);
	if (tagName === null) return null;

	// Spread attributes → not optimizable
	for (const a of opening.attributes) {
		if (bt.isJSXSpreadAttribute(a)) return null;
	}

	const varName = `_el${ctx.counter++}`;
	ctx.elements.push({ varName, parentVar, childIndex, tag: tagName });

	const staticAttrs: string[] = [];

	for (const attr of opening.attributes) {
		if (!bt.isJSXAttribute(attr)) continue; // spread attr handled above, but guard anyway

		const name = resolveAttrName(attr.name);
		if (name === null) continue;

		// ref
		if (name === 'ref') {
			const expr = valueToExpr(attr.value);
			if (expr) ctx.bindings.push({ type: 'ref', nodeVar: varName, expr });
			continue;
		}

		// children — handled separately
		if (name === 'children') continue;

		// Event handler
		const eventInfo = isEventAttr(name);
		if (eventInfo) {
			const expr = valueToExpr(attr.value);
			if (expr) ctx.bindings.push({ type: 'event', nodeVar: varName, event: eventInfo.event, expr, capture: eventInfo.capture });
			continue;
		}

		// className → class
		if (name === 'className') {
			handleClassAttr(varName, attr.value, staticAttrs, ctx);
			continue;
		}

		// style
		if (name === 'style') {
			handleStyleAttr(varName, attr.value, staticAttrs, ctx);
			continue;
		}

		// prop: prefix
		if (name.startsWith('prop:')) {
			const expr = valueToExpr(attr.value);
			if (expr) ctx.bindings.push({ type: 'prop', nodeVar: varName, prop: name.slice(5), expr });
			continue;
		}

		// class attribute (not className — separate path)
		if (name === 'class') {
			handleClassAttr(varName, attr.value, staticAttrs, ctx);
			continue;
		}

		// Boolean attribute without value
		if (attr.value === null || attr.value === undefined) {
			staticAttrs.push(name);
			continue;
		}

		// String literal
		if (bt.isStringLiteral(attr.value)) {
			staticAttrs.push(`${name}="${escapeAttr(attr.value.value)}"`);
			continue;
		}

		// Expression container
		if (bt.isJSXExpressionContainer(attr.value) && bt.isExpression(attr.value.expression)) {
			const expr = attr.value.expression;
			if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
				ctx.bindings.push({ type: 'attr', nodeVar: varName, attr: name, expr });
			} else if (bt.isBooleanLiteral(expr)) {
				if (expr.value) staticAttrs.push(name); // true → just the attr name (HTML boolean attr format)
				// false → skip entirely (runtime: removeAttribute)
			} else if (bt.isNullLiteral(expr)) {
				// null → skip (runtime: removeAttribute)
			} else if (bt.isStringLiteral(expr)) {
				staticAttrs.push(`${name}="${escapeAttr(expr.value)}"`);
			} else if (bt.isNumericLiteral(expr)) {
				staticAttrs.push(`${name}="${String(expr.value)}"`);
			} else {
				ctx.bindings.push({ type: 'attr', nodeVar: varName, attr: name, expr });
			}
		}
	}

	const childrenHtml = processChildren(element.children, ctx, varName);
	if (childrenHtml === null) return null;

	const attrsStr = staticAttrs.length > 0 ? ' ' + staticAttrs.join(' ') : '';
	if (isVoidElement(tagName) && element.children.length === 0) {
		return `<${tagName}${attrsStr}>`;
	}
	return `<${tagName}${attrsStr}>${childrenHtml}</${tagName}>`;
}

// ─── Attr helpers ────────────────────────────────────────────────────────────

function handleClassAttr(varName: string, value: t.JSXAttribute['value'], staticAttrs: string[], ctx: Ctx): void {
	if (bt.isStringLiteral(value)) {
		staticAttrs.push(`class="${escapeAttr(value.value)}"`);
	} else if (value && bt.isJSXExpressionContainer(value)) {
		const expr = value.expression;
		if (!bt.isExpression(expr)) return;
		if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
			ctx.bindings.push({ type: 'class', nodeVar: varName, expr });
		} else if (bt.isBooleanLiteral(expr)) {
			if (expr.value) staticAttrs.push('class="true"');
		} else if (bt.isNullLiteral(expr)) {
			// null → skip
		} else if (bt.isStringLiteral(expr)) {
			staticAttrs.push(`class="${escapeAttr(expr.value)}"`);
		} else if (bt.isNumericLiteral(expr)) {
			staticAttrs.push(`class="${String(expr.value)}"`);
		} else {
			ctx.bindings.push({ type: 'class', nodeVar: varName, expr });
		}
	}
}

function handleStyleAttr(varName: string, value: t.JSXAttribute['value'], staticAttrs: string[], ctx: Ctx): void {
	if (bt.isStringLiteral(value)) {
		staticAttrs.push(`style="${escapeAttr(value.value)}"`);
	} else if (value && bt.isJSXExpressionContainer(value)) {
		const expr = value.expression;
		if (!bt.isExpression(expr)) return;
		if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
			// Try to split static/dynamic for () => ({ ... }) pattern
			const body = (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) ? expr.body : null;
			const objExpr = bt.isObjectExpression(body) ? body : null;
			if (objExpr) {
				const staticParts: string[] = [];
				const dynamicProps: { property: string; expr: t.Expression }[] = [];
				for (const prop of objExpr.properties) {
					// Skip spread elements and computed keys — can't split
					if (!bt.isObjectProperty(prop) || prop.computed) {
						// Fallback: whole style as reactive binding
						ctx.bindings.push({ type: 'style', nodeVar: varName, expr, reactive: true });
						return;
					}
					const propName = bt.isIdentifier(prop.key)
						? camelToKebab(prop.key.name)
						: bt.isStringLiteral(prop.key) ? prop.key.value : null;
					if (!propName) {
						ctx.bindings.push({ type: 'style', nodeVar: varName, expr, reactive: true });
						return;
					}
					const pVal = prop.value as t.Expression;
					if (bt.isStringLiteral(pVal)) {
						staticParts.push(`${propName}: ${pVal.value}`);
					} else if (bt.isNumericLiteral(pVal)) {
						staticParts.push(`${propName}: ${pVal.value}`);
					} else {
						dynamicProps.push({ property: propName, expr: pVal });
					}
				}
				if (staticParts.length > 0) {
					staticAttrs.push(`style="${escapeAttr(staticParts.join('; '))}"`);
				}
				if (dynamicProps.length > 0) {
					ctx.bindings.push({ type: 'styleProps', nodeVar: varName, props: dynamicProps });
				}
				return;
			}
			// Can't split (BlockStatement body etc.) — reactive style binding via setCSS
			ctx.bindings.push({ type: 'style', nodeVar: varName, expr, reactive: true });
		} else if (bt.isBooleanLiteral(expr)) {
			if (expr.value) staticAttrs.push('style="true"');
		} else if (bt.isNullLiteral(expr)) {
			// null → skip
		} else if (bt.isStringLiteral(expr)) {
			staticAttrs.push(`style="${escapeAttr(expr.value)}"`);
		} else if (bt.isNumericLiteral(expr)) {
			staticAttrs.push(`style="${String(expr.value)}"`);
		} else {
			// Non-function expression (ObjectExpression, Identifier, etc.)
			// → use setCSS (non-reactive), NOT setAttr which would stringify objects to "[object Object]"
			ctx.bindings.push({ type: 'style', nodeVar: varName, expr, reactive: false });
		}
	}
}

// ─── Children Processing ─────────────────────────────────────────────────────

function processChildren(children: t.JSXElement['children'], ctx: Ctx, parentVar: string): string | null {
	const parts: string[] = [];
	let elIdx = 0;
	let seenDynamicAfterContent = false;

	for (const child of children) {
		// If we already emitted a dynamic child, any subsequent text/element content
		// would appear in the wrong DOM position (appendAll puts it at the end).
		if (seenDynamicAfterContent) {
			if (bt.isJSXText(child) && child.value.trim() !== '') return null;
			if (bt.isJSXElement(child) || bt.isJSXFragment(child)) return null;
			if (bt.isJSXExpressionContainer(child)) {
				const expr = child.expression;
				// Inline static expression → content in template, would be misplaced
				if (bt.isStringLiteral(expr) || bt.isNumericLiteral(expr)) return null;
				// Boolean true/false/null/empty → fine (no-op or no content)
			}
		}

		const result = processChild(child, ctx, parentVar, elIdx);
		if (result === null) return null;
		parts.push(result);

		// Track whether this child produced a dynamic binding
		// (returns '' and adds a 'child' binding to ctx)
		if (result === '' && bt.isJSXExpressionContainer(child)) {
			const expr = child.expression;
			if (!bt.isJSXEmptyExpression(expr) &&
				!bt.isNullLiteral(expr) &&
				!(bt.isBooleanLiteral(expr) && !expr.value) &&
				bt.isExpression(expr) &&
				!bt.isStringLiteral(expr) &&
				!bt.isNumericLiteral(expr)) {
				seenDynamicAfterContent = true;
			}
		}

		if (bt.isJSXElement(child) || bt.isJSXFragment(child)) elIdx++;
	}
	return parts.join('');
}

/** Check if an AST node tree contains any JSX */
function hasJSX(node: t.Node): boolean {
	if (bt.isJSXElement(node) || bt.isJSXFragment(node)) return true;
	for (const k of Object.keys(node)) {
		const v = (node as any)[k];
		if (Array.isArray(v)) {
			for (const item of v) {
				if (item && typeof item === 'object' && 'type' in item && hasJSX(item)) return true;
			}
		} else if (v && typeof v === 'object' && 'type' in v && hasJSX(v)) return true;
	}
	return false;
}

function processChild(
	child: t.JSXElement['children'][number],
	ctx: Ctx,
	parentVar: string | null,
	elIdx: number = 0,
): string | null {
	if (bt.isJSXText(child)) {
		return escapeText(cleanJSXText(child.value));
	}

	if (bt.isJSXElement(child)) {
		return processElement(child, ctx, parentVar, elIdx);
	}

	if (bt.isJSXFragment(child)) {
		let idx = 0;
		const parts: string[] = [];
		for (const c of child.children) {
			const part = processChild(c, ctx, parentVar, idx);
			if (part === null) return null;
			parts.push(part);
			if (bt.isJSXElement(c) || bt.isJSXFragment(c)) idx++;
		}
		return parts.join('');
	}

	if (bt.isJSXSpreadChild(child)) return null;

	if (bt.isJSXExpressionContainer(child)) {
		const expr = child.expression;
		if (bt.isJSXEmptyExpression(expr)) return '';
		if (!bt.isExpression(expr)) return null;

		// Null/Boolean → no content
		if (bt.isNullLiteral(expr)) return '';
		if (bt.isBooleanLiteral(expr) && !expr.value) return '';

		// Literal → inline
		if (bt.isStringLiteral(expr)) return escapeText(expr.value);
		if (bt.isNumericLiteral(expr)) return String(expr.value);

		// Expression containing JSX → not inlineable, parent fails
		if (hasJSX(expr)) return null;

		// Dynamic → child binding
		if (parentVar === null) return null;
		ctx.bindings.push({ type: 'child', nodeVar: parentVar, expr });
		return '';
	}

	return null;
}

// ─── Utility ─────────────────────────────────────────────────────────────────

function resolveTagName(name: t.JSXIdentifier | t.JSXNamespacedName | t.JSXMemberExpression): string | null {
	if (bt.isJSXIdentifier(name)) {
		const ch = name.name[0];
		if (ch >= 'A' && ch <= 'Z') return null; // uppercase = component
		return name.name;
	}
	// Namespaced names (svg:circle, math:mi) cannot be correctly created via HTML
	// template — the browser's HTML parser doesn't understand namespace prefixes.
	// Fall back to runtime which uses createElementNS.
	if (bt.isJSXNamespacedName(name)) return null;
	return null; // JSXMemberExpression — component, not optimizable
}

function resolveAttrName(name: t.JSXIdentifier | t.JSXNamespacedName): string | null {
	if (bt.isJSXIdentifier(name)) return name.name;
	if (bt.isJSXNamespacedName(name)) return `${name.namespace.name}:${name.name.name}`;
	return null;
}

function evalStatic(expr: t.Expression): string {
	if (bt.isStringLiteral(expr)) return expr.value;
	if (bt.isNumericLiteral(expr)) return String(expr.value);
	if (bt.isBooleanLiteral(expr)) return expr.value ? 'true' : 'false';
	return '';
}
