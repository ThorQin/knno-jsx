/**
 * Code generation: takes an AnalysisResult and produces code strings for the optimized output.
 */

import _bt from '@babel/types';
const bt = typeof _bt === 'object' ? _bt : (_bt as any).default;
import { default as _generate } from '@babel/generator';
import type { AnalysisResult, Binding, ElementDesc } from './analyze.js';

const generate = typeof _generate === 'function' ? _generate : (_generate as any).default;

/** Events that have onxxx = handler property on all HTMLElement (GlobalEventHandlers mixin). */
const KNOWN_EVENTS = /* @__PURE__ */ new Set([
	'click','dblclick','mousedown','mouseup','mouseover','mousemove','mouseout',
	'mouseenter','mouseleave','contextmenu','auxclick','wheel',
	'keydown','keypress','keyup',
	'focus','blur','focusin','focusout',
	'input','beforeinput','change','select','invalid','formdata',
	'touchstart','touchend','touchmove','touchcancel',
	'pointerdown','pointerup','pointermove','pointerover','pointerout',
	'pointerenter','pointerleave','pointercancel','gotpointercapture','lostpointercapture',
	'drag','dragstart','dragend','dragenter','dragleave','dragover','drop',
	'scroll','scrollend','resize','wheel','error','abort',
	'animationstart','animationend','animationiteration','animationcancel',
	'transitionstart','transitionend','transitionrun','transitioncancel',
	'copy','cut','paste',
	'compositionstart','compositionend','compositionupdate',
	'toggle','slotchange','close',
])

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

	// Add previous siblings for navigation (growing queue — prev siblings chain may be long)
	const queue2 = [...needed];
	for (let i = 0; i < queue2.length; i++) {
		const el = byName.get(queue2[i]);
		if (!el || el.parentVar === null || el.childIndex === 0) continue;
		const prev = findPrevSibling(elements, el);
		if (prev && !needed.has(prev)) {
			needed.add(prev);
			queue2.push(prev);
		}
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
			return `track(${binding.nodeVar}, (ctx) => { ctx.skipUpdateDOM = true; const _c = ${exprStr}; ${binding.nodeVar}.className = typeof _c === 'function' ? _c() : _c; return [${binding.nodeVar}]; });`;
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
			if (KNOWN_EVENTS.has(binding.event)) {
				return `${binding.nodeVar}.on${binding.event} = ${exprStr};`;
			}
			return `${binding.nodeVar}.addEventListener(${JSON.stringify(binding.event)}, ${exprStr});`;
		}

		case 'ref': {
			helperImports.add('registerRefCleanup');
			helperImports.add('pushTracking');
			helperImports.add('popTracking');
			const exprStr = exprToString(binding.expr);
			return `let _rc; pushTracking(null); try { _rc = (${exprStr})(${binding.nodeVar}); } finally { popTracking(); } if (typeof _rc === 'function') registerRefCleanup(_rc);`;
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

/** Extract the value expression from a reactive binding's expr.
 *  Arrow: `() => expr` → `expr`.  Otherwise: `typeof expr === 'function' ? expr() : expr`. */
function extractValueExpr(expr: any): string {
	const exprStr = exprToString(expr);
	if (bt.isArrowFunctionExpression(expr) && !bt.isBlockStatement(expr.body)) {
		return exprToString(expr.body);
	}
	return `typeof ${exprStr} === 'function' ? ${exprStr}() : ${exprStr}`;
}

/** Check if element has JSX element children (textContent would destroy them). */
function hasChildElements(nodeVar: string, elements: ElementDesc[]): boolean {
	return elements.some(el => el.parentVar === nodeVar);
}

function addToGroup(map: Map<string, Binding[]>, key: string, binding: Binding): void {
	const group = map.get(key);
	if (group) group.push(binding);
	else map.set(key, [binding]);
}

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

	// Group bindings:
	//   - oneTime: event, child(non-function), non-reactive style, non-function attr
	//   - byNode:  all reactive bindings grouped by nodeVar
	//   - refBindings: ref bindings (emitted after track callbacks)
	const oneTime: Binding[] = [];
	const byNode = new Map<string, Binding[]>();
	const refBindings: Binding[] = [];

	for (const binding of result.bindings) {
		switch (binding.type) {
			case 'event':
				oneTime.push(binding);
				break;
			case 'ref':
				// Ref bindings are emitted after track callbacks (not merged into track blocks)
				refBindings.push(binding);
				break;
			case 'style':
				if (binding.reactive) addToGroup(byNode, binding.nodeVar, binding);
				else oneTime.push(binding);
				break;
			case 'attr':
				if (bt.isArrowFunctionExpression(binding.expr) || bt.isFunctionExpression(binding.expr)) {
					addToGroup(byNode, binding.nodeVar, binding);
				} else {
					oneTime.push(binding);
				}
				break;
			case 'child': {
				const kind = classifyChildExpr(binding.expr, typeMap);
				if (kind === 'function') addToGroup(byNode, binding.nodeVar, binding);
				else oneTime.push(binding);
				break;
			}
			case 'styleProps':
				// Already a group of reactive .setProperty calls — merge into same-element track
				addToGroup(byNode, binding.nodeVar, binding);
				break;
			default:
				// class, prop → always reactive
				addToGroup(byNode, binding.nodeVar, binding);
				break;
		}
	}

	// Emit one-time bindings
	for (const binding of oneTime) {
		lines.push(generateBinding(binding, helperImports, typeMap));
	}

	// Emit reactive bindings, merging if ≥2 on same nodeVar
	for (const [nodeVar, group] of byNode) {
		if (group.length >= 2) {
			// Merge ≥2 bindings on the same element into one track
			helperImports.add('track');
			const stmts: string[] = [];
			for (const binding of group) {
				switch (binding.type) {
					case 'class':
						stmts.push(`${binding.nodeVar}.className = ${extractValueExpr(binding.expr)};`);
						break;
					case 'child': {
						// child(function): extract arrow body, use textContent when safe
						const bodyStr = extractValueExpr(binding.expr);
						if (hasChildElements(binding.nodeVar, result.elements)) {
							helperImports.add('appendAll');
							stmts.push(`appendAll(${binding.nodeVar}, ${exprToString(binding.expr)});`);
						} else {
							stmts.push(`${binding.nodeVar}.textContent = String(${bodyStr});`);
						}
						break;
					}
					case 'attr':
						helperImports.add('setAttr');
						stmts.push(`setAttr(${binding.nodeVar}, ${JSON.stringify(binding.attr)}, ${extractValueExpr(binding.expr)});`);
						break;
					case 'style':
						helperImports.add('setCSS');
						stmts.push(`setCSS(${binding.nodeVar}, ${extractValueExpr(binding.expr)});`);
						break;
					case 'styleProps':
						for (const p of binding.props) {
							stmts.push(`${binding.nodeVar}.style.setProperty(${JSON.stringify(p.property)}, ${exprToString(p.expr)});`);
						}
						break;
					case 'prop':
						stmts.push(`${binding.nodeVar}.${binding.prop} = ${exprToString(binding.expr)};`);
						break;
				}
			}
			const stmtBlock = stmts.join(' ');
			lines.push(`track(${nodeVar}, (ctx) => { ctx.skipUpdateDOM = true; ${stmtBlock} return [${nodeVar}]; });`);
		} else {
			// Single binding on this node — emit as-is
			const binding = group[0];
			if (binding.type === 'styleProps') {
				helperImports.add('track');
				const propSetters = binding.props.map(
					(p) => `${binding.nodeVar}.style.setProperty(${JSON.stringify(p.property)}, ${exprToString(p.expr)})`,
				);
				lines.push(
					`track(${binding.nodeVar}, (ctx) => { ctx.skipUpdateDOM = true; ${propSetters.join('; ')}; return [${binding.nodeVar}]; });`,
				);
			} else {
				lines.push(generateBinding(binding, helperImports, typeMap));
			}
		}
	}

	// Emit ref bindings after track callbacks (outside reactive context)
	for (const binding of refBindings) {
		lines.push(generateBinding(binding, helperImports, typeMap));
	}

	lines.push('return _root;');
	return lines.join('\n');
}
