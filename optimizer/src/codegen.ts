/**
 * Code generation: takes an AnalysisResult and produces code strings for the optimized output.
 */

import _bt from '@babel/types';
const bt = typeof _bt === 'object' ? _bt : (_bt as any).default;
import { default as _generate } from '@babel/generator';
import type { AnalysisResult, Binding, ElementDesc } from './analyze.js';

const generate = typeof _generate === 'function' ? _generate : (_generate as any).default;

export function exprToString(expr: any): string {
	return generate(expr).code;
}

// ─── Template Factory ────────────────────────────────────────────────────────

export function generateTemplateDecl(name: string, html: string, singleRoot: boolean): string {
	const returnExpr = singleRoot
		? '() => _t.content.firstElementChild.cloneNode(true)'
		: '() => _t.content.cloneNode(true)';
	// Use _ce (hoisted createElement alias) when available; fallback to document.createElement
	return `const ${name} = /* @__PURE__ */ (() => {\n  const _t = typeof _ce !== 'undefined' ? _ce("template") : document.createElement("template");\n  _t.innerHTML = ${JSON.stringify(html)};\n  return ${returnExpr};\n})();`;
}

// ─── Node Navigation ─────────────────────────────────────────────────────────

/**
 * Determine which elements actually need variable declarations.
 * An element is "needed" if:
 * 1. It's referenced by a binding, OR
 * 2. It's on the navigation path from root to a needed element
 * 3. It's the "previous sibling" used for navigation
 */
function computeNeededElements(
	elements: ElementDesc[],
	bindings: Binding[],
): Set<string> {
	if (elements.length === 0) return new Set();

	const needed = new Set<string>();

	// Root elements with childIndex === 0 are always needed (entry points)
	for (const el of elements) {
		if (el.parentVar === null && el.childIndex === 0) {
			needed.add(el.varName);
		}
	}

	// Collect all elements referenced by bindings
	for (const b of bindings) {
		needed.add(b.nodeVar);
	}

	// Build lookup
	const byName = new Map<string, ElementDesc>();
	for (const el of elements) byName.set(el.varName, el);

	// Add ancestors for all needed elements
	const queue = [...needed];
	for (const name of queue) {
		const el = byName.get(name);
		if (!el || el.parentVar === null) continue;
		let p: string | null = el.parentVar;
		while (p && !needed.has(p)) {
			needed.add(p);
			const parent = byName.get(p);
			p = parent?.parentVar ?? null;
		}
	}

	// Add previous siblings for navigation
	const queue2 = [...needed];
	for (const name of queue2) {
		const el = byName.get(name);
		if (!el || el.parentVar === null || el.childIndex === 0) continue;
		const prev = findPrevSibling(elements, el);
		if (prev) needed.add(prev);
	}

	return needed;
}

export function generateNavigation(
	elements: ElementDesc[],
	singleRoot: boolean,
	bindings: Binding[],
): string[] {
	if (elements.length === 0) return [];

	const needed = computeNeededElements(elements, bindings);
	const lines: string[] = [];
	const varMap = new Map<string, string>();

	// The first root element is always needed (it's _root itself or _root.firstElementChild)
	let firstRootVar: string | null = null;

	for (const el of elements) {
		const v = el.varName;

		// Skip if not needed (and it's not the entry point for root navigation)
		if (!needed.has(v) && el.parentVar !== null) continue;

		if (el.parentVar === null) {
			if (singleRoot && el.childIndex === 0) {
				// Single root: _root IS the element, always needed
				lines.push(`const ${v} = _root;`);
				firstRootVar = v;
			} else if (el.childIndex === 0) {
				// Fragment: first child of DocumentFragment
				lines.push(`const ${v} = _root.firstElementChild;`);
				firstRootVar = v;
			} else if (needed.has(v)) {
				const prev = findPrevSibling(elements, el);
				if (prev) {
					lines.push(`const ${v} = ${prev}.nextElementSibling;`);
				}
			}
			varMap.set(v, v);
			continue;
		}

		// Only needed elements get variables
		const prevSibling = findPrevSibling(elements, el);
		if (prevSibling) {
			lines.push(`const ${v} = ${prevSibling}.nextElementSibling;`);
		} else {
			const parentRef = varMap.get(el.parentVar) || el.parentVar;
			lines.push(`const ${v} = ${parentRef}.firstElementChild;`);
		}
		varMap.set(v, v);
	}

	return lines;
}

function findPrevSibling(elements: ElementDesc[], el: ElementDesc): string | null {
	for (let i = elements.length - 1; i >= 0; i--) {
		const other = elements[i];
		if (other.parentVar === el.parentVar && other.childIndex === el.childIndex - 1) {
			return other.varName;
		}
	}
	return null;
}

// ─── Child Expression Type Classification ─────────────────────────────────────

/** Classify a child expression's runtime type (same logic as transform.ts). */
type ChildKind = 'string' | 'number' | 'null' | 'function' | 'node' | 'unknown';

function classifyChildExpr(expr: any, typeMap?: Map<string, number>): ChildKind {
	if (bt.isStringLiteral(expr)) return 'string';
	if (bt.isNumericLiteral(expr)) return 'number';
	if (bt.isNullLiteral(expr) || bt.isBooleanLiteral(expr)) return 'null';
	if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) return 'function';
	if (bt.isIdentifier(expr) && typeMap?.has(expr.name)) return 'function';
	if (bt.isTemplateLiteral(expr)) return 'string';
	if (bt.isUnaryExpression(expr)) {
		if (expr.operator === '!') return 'null';
		return 'string';
	}
	if (bt.isBinaryExpression(expr)) return 'string';
	return 'unknown';
}

// ─── Binding Code Generation ─────────────────────────────────────────────────

export function generateBinding(binding: Binding, helperImports: Set<string>, typeMap?: Map<string, number>): string {
	switch (binding.type) {
		case 'attr': {
			helperImports.add('setAttr');
			const exprStr = exprToString(binding.expr);
			if (bt.isArrowFunctionExpression(binding.expr) || bt.isFunctionExpression(binding.expr)) {
				helperImports.add('track');
				return `track(${binding.nodeVar}, (ctx) => { ctx.skipUpdateDOM = true; setAttr(${binding.nodeVar}, ${JSON.stringify(binding.attr)}, (${exprStr})()); return [${binding.nodeVar}]; });`;
			}
			return `setAttr(${binding.nodeVar}, ${JSON.stringify(binding.attr)}, ${exprStr});`;
		}

		case 'class': {
			helperImports.add('track');
			const exprStr = exprToString(binding.expr);
			return `track(${binding.nodeVar}, (ctx) => { ctx.skipUpdateDOM = true; ${binding.nodeVar}.className = (${exprStr})(); return [${binding.nodeVar}]; });`;
		}

		case 'style': {
			const exprStr = exprToString(binding.expr);
			if (binding.reactive) {
				helperImports.add('setCSS');
				helperImports.add('track');
				return `track(${binding.nodeVar}, (ctx) => { ctx.skipUpdateDOM = true; setCSS(${binding.nodeVar}, (${exprStr})()); return [${binding.nodeVar}]; });`;
			}
			// Non-reactive style (ObjectExpression, Identifier, etc.) — one-time setCSS
			helperImports.add('setCSS');
			return `setCSS(${binding.nodeVar}, ${exprStr});`;
		}

		case 'prop': {
			const exprStr = exprToString(binding.expr);
			return `${binding.nodeVar}.${binding.prop} = ${exprStr};`;
		}

		case 'event': {
			const exprStr = exprToString(binding.expr);
			if (binding.capture) {
				return `${binding.nodeVar}.addEventListener(${JSON.stringify(binding.event)}, ${exprStr}, { capture: true });`;
			}
			return `${binding.nodeVar}.on${binding.event} = ${exprStr};`;
		}

		case 'ref': {
			helperImports.add('REF_CLEANUP');
			const exprStr = exprToString(binding.expr);
			return `${binding.nodeVar}[REF_CLEANUP] = (${exprStr})(${binding.nodeVar}) ?? undefined;`;
		}

		case 'child': {
			const exprStr = exprToString(binding.expr);
			const kind = classifyChildExpr(binding.expr, typeMap);
			switch (kind) {
				case 'string':
					return `${binding.nodeVar}.append(${exprStr});`;
				case 'number':
					return `${binding.nodeVar}.append(String(${exprStr}));`;
				case 'null':
					return ''; // skip
				case 'function':
					// appendAll does track() + updateDOM() — can't inline
					helperImports.add('appendAll');
					return `appendAll(${binding.nodeVar}, ${exprStr});`;
				case 'node':
					return `${binding.nodeVar}.append(${exprStr});`;
				default:
					helperImports.add('appendAll');
					return `appendAll(${binding.nodeVar}, ${exprStr});`;
			}
		}
		default:
			return '';
	}
}

// ─── Full Code Generation ────────────────────────────────────────────────────

export function generateOptimizedCode(
	templateName: string,
	result: AnalysisResult,
	helperImports: Set<string>,
	typeMap?: Map<string, number>,
): string {
	const lines: string[] = [];
	lines.push(`const _root = ${templateName}();`);
	const navLines = generateNavigation(result.elements, result.singleRoot, result.bindings);
	lines.push(...navLines);
	// Group styleProps bindings by nodeVar for a single track call per element
	const stylePropsByNode = new Map<string, { property: string; expr: any }[]>();
	const bindingsToEmit: Binding[] = [];
	for (const binding of result.bindings) {
		if (binding.type === 'styleProps') {
			const group = stylePropsByNode.get(binding.nodeVar) || [];
			group.push(...binding.props);
			stylePropsByNode.set(binding.nodeVar, group);
		} else {
			bindingsToEmit.push(binding);
		}
	}

	for (const binding of bindingsToEmit) {
		lines.push(generateBinding(binding, helperImports, typeMap));
	}

	// Generate grouped style property bindings as single track call per element
	for (const [nodeVar, props] of stylePropsByNode) {
		helperImports.add('track');
		const propSetters = props.map(
			(p) => `${nodeVar}.style.setProperty(${JSON.stringify(p.property)}, ${exprToString(p.expr)})`,
		);
		lines.push(
			`track(${nodeVar}, (ctx) => { ctx.skipUpdateDOM = true; ${propSetters.join('; ')}; return [${nodeVar}]; });`,
		);
	}

	lines.push('return _root;');
	return lines.join('\n');
}
