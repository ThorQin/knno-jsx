/**
 * Core transform function: takes TSX source code and returns optimized JS.
 */
// @ts-nocheck — @babel/types type guards don't narrow unions in TS 6.0

import { parse } from '@babel/parser';
import _traverse from '@babel/traverse';
import _generate from '@babel/generator';
import _bt from '@babel/types';
import type * as bTypes from '@babel/types';
const bt = typeof _bt === 'object' ? _bt : (_bt as any).default;
import { analyzeElement, analyzeFragment } from './analyze.js';
import { generateOptimizedCode, generateTemplateDecl, exprToString } from './codegen.js';
import { INJECTED_NAMES, getInjectedSource, getInjectedDeps } from './injected-runtime.js';

const traverse = typeof _traverse === 'function' ? _traverse : (_traverse as any).default;
const generate = typeof _generate === 'function' ? _generate : (_generate as any).default;

export interface TransformOptions {
	runtimeModule?: string;
	sourcemap?: boolean;
}

export interface TransformResult {
	code: string;
	map?: string;
}

export function transform(source: string, filename: string, options?: TransformOptions): TransformResult | null {
	const runtimeModule = options?.runtimeModule ?? '@knno/jsx';

	let ast: bTypes.File;
	try {
		ast = parse(source, {
			sourceType: 'module',
			plugins: ['typescript', 'jsx'],
		});
	} catch (_e) {
		return null;
	}

	const templates: { name: string; html: string; singleRoot: boolean }[] = [];
	const helperImports = new Set<string>();
	const existingImports = new Set<string>();
	let templateCounter = 0;
	let transformed = false;

	// Phase 1: collect type info from signal/derived calls
	const typeMap = buildTypeMap(ast);

	traverse(ast, {
		ImportDeclaration(path: any) {
			if ((path.node as any).source.value === runtimeModule) {
				for (const spec of (path.node as any).specifiers) {
					if (bt.isImportSpecifier(spec) && bt.isIdentifier(spec.imported)) {
						existingImports.add(spec.imported.name);
					}
				}
			}
		},

		JSXElement: {
			exit(path: any) {
				// Only optimize root-level JSXElement (not nested inside another JSXElement)
				// Inner elements are handled by their parent's template
				if (bt.isJSXElement(path.parent) || bt.isJSXFragment(path.parent)) return;

				transformed = true;
				const el = path.node as bTypes.JSXElement;
				const result = analyzeElement(el);

				if (result.optimizable) {
					const tplName = `_tpl${templateCounter++}`;
					templates.push({ name: tplName, html: result.html, singleRoot: result.singleRoot });
					const code = generateOptimizedCode(tplName, result, helperImports, typeMap);
					const iife = `(() => {\n${code}\n})()`;
					try { path.replaceWithSourceString(iife); }
					catch (e) { console.warn(`[knno-optimizer] Failed to generate for ${filename}:`, e); }
				} else {
					// ── Phase 1: dispatch to structured call ──
					const tagName = el.openingElement.name;
					const nsUri = resolveNSFromPath(path);

					// Spread → fallback to jx()
					if (hasSpreadAttribute(el.openingElement)) {
						helperImports.add('jsx');
						try { path.replaceWithSourceString(convertToJxCall(el, typeMap, ast)); }
						catch (_e) { /* skip */ }
						return;
					}

					if (bt.isJSXIdentifier(tagName)) {
						const ch = tagName.name[0];
						if (ch >= 'A' && ch <= 'Z') {
							// Component
							const kind = resolveComponentKindSameFile(tagName.name, ast);
							if (kind === 'function') {
								try { path.replaceWithSourceString(convertToFnCompCall(el, typeMap, ast)); }
								catch (_e) { /* skip */ }
							} else if (kind === 'class') {
								try { path.replaceWithSourceString(convertToClsCompCall(el, typeMap, ast)); }
								catch (_e) { /* skip */ }
							} else {
								helperImports.add('jsx');
								try { path.replaceWithSourceString(convertToJxCall(el, typeMap, ast)); }
								catch (_e) { /* skip */ }
							}
						} else {
							// HTML element → inline DOM
							const code = convertToNodeCall(el, typeMap, ast, nsUri);
							if (code !== null) {
								try { path.replaceWithSourceString(code); }
								catch (_e) { /* skip */ }
							} else {
								helperImports.add('jsx');
								try { path.replaceWithSourceString(convertToJxCall(el, typeMap, ast)); }
								catch (_e) { /* skip */ }
							}
						}
					} else if (bt.isJSXNamespacedName(tagName)) {
						// Namespace element → inline DOM
						const code = convertToNodeNsCall(el, typeMap, ast);
						if (code !== null) {
							try { path.replaceWithSourceString(code); }
							catch (_e) { /* skip */ }
						} else {
							helperImports.add('jsx');
							try { path.replaceWithSourceString(convertToJxCall(el, typeMap, ast)); }
							catch (_e) { /* skip */ }
						}
					} else {
						// JSXMemberExpression → fallback
						helperImports.add('jsx');
						try { path.replaceWithSourceString(convertToJxCall(el, typeMap, ast)); }
						catch (_e) { /* skip */ }
					}
				}
			}
		},

		JSXFragment: {
			exit(path: any) {
				if (bt.isJSXElement(path.parent) || bt.isJSXFragment(path.parent)) return;

				transformed = true;
				const frag = path.node as bTypes.JSXFragment;
				const result = analyzeFragment(frag);

				if (result.optimizable) {
					const tplName = `_tpl${templateCounter++}`;
					templates.push({ name: tplName, html: result.html, singleRoot: result.singleRoot });
					const code = generateOptimizedCode(tplName, result, helperImports);
					const iife = `(() => {\n${code}\n})()`;
					try { path.replaceWithSourceString(iife); }
					catch (e) { console.warn(`[knno-optimizer] Failed to generate fragment for ${filename}:`, e); }
				} else {
					const fallback = convertFragmentToCall(frag, typeMap, ast);
					helperImports.add('Fragment');
					try { path.replaceWithSourceString(fallback); }
					catch (_e) { /* skip */ }
				}
			}
		},
	});

	if (!transformed) return null;

	addTemplateDeclarations(ast, templates);

	// Phase 1: scan AST for helper identifiers used by convertChildJSX/convertToNodeCall
	// (these run inside collectChildren and don't have access to helperImports)
	const allKnownHelpers = ['jsx', 'Fragment', 'setAttr', 'appendAll', 'setCSS', 'track', 'ns', 'registerRefCleanup', 'pushTracking', 'popTracking'];
	for (const name of INJECTED_NAMES) allKnownHelpers.push(name);

	// Scan AST for known helper calls to determine what to import vs inject
	const usedHelpers = new Set<string>();
	traverse(ast, {
		Identifier(path: any) {
			const name = (path.node as any).name;
			if (allKnownHelpers.includes(name) && path.parentPath?.isCallExpression()) {
				usedHelpers.add(name);
			}
		},
	});

	// Injected functions: define locally, don't import from runtime

	// Injected functions: define locally, don't import from runtime
	const injectedUsed = new Set<string>();
	for (const name of INJECTED_NAMES) {
		if (usedHelpers.has(name)) {
			injectedUsed.add(name);
			usedHelpers.delete(name);
		}
	}

	// Add imports for injected functions' dependencies
	const injectedDeps = getInjectedDeps(injectedUsed);
	for (const dep of injectedDeps) usedHelpers.add(dep);

	// Generate injected function source
	const injectedSource = getInjectedSource(injectedUsed);

	// Add all remaining used helpers as runtime imports
	for (const name of usedHelpers) helperImports.add(name);

	addRuntimeImports(ast, helperImports, existingImports, runtimeModule);

	const output = generate(ast, { sourceMaps: options?.sourcemap ?? false, filename });
	let code = output.code;

	// Prepend injected function declarations and hoisted createElement aliases
	let prefix = '';
	if (injectedSource) prefix += injectedSource + '\n\n';

	// Hoist document.createElement/createElementNS to _ce/_ceNS
	if (code.includes('_ce(') || code.includes('_ceNS(')) {
		const hasBoth = code.includes('_ce(') && code.includes('_ceNS(');
		if (hasBoth) {
			prefix += 'const _ce = document.createElement.bind(document);\nconst _ceNS = document.createElementNS.bind(document);\n\n';
		} else if (code.includes('_ce(')) {
			prefix += 'const _ce = document.createElement.bind(document);\n\n';
		} else {
			prefix += 'const _ceNS = document.createElementNS.bind(document);\n\n';
		}
	}

	if (prefix) {
		const importEnd = code.lastIndexOf('import ');
		const insertPos = importEnd >= 0
			? code.indexOf('\n', importEnd) + 1
			: 0;
		code = code.slice(0, insertPos) + prefix + code.slice(insertPos);
	}

	return { code, map: output.map?.toString() };
}

// ─── Type Inference (Phase 1) ────────────────────────────────────────────────

/** Build a type map from signal()/derived() calls in the current file. */
function buildTypeMap(ast: bTypes.File): Map<string, number> {
	const typeMap = new Map<string, number>();

	for (const stmt of ast.program.body) {
		if (!bt.isVariableDeclaration(stmt)) continue;
		const decl = stmt.declarations[0];
		if (!decl) continue;
		const init = decl.init;
		if (!init || !bt.isCallExpression(init) || !bt.isIdentifier(init.callee)) continue;

		const callee = init.callee.name;

		// signal(0), signal('hello'), signal(true)
		if (callee === 'signal' && bt.isArrayPattern(decl.id)) {
			const getter = decl.id.elements[0];
			if (getter && bt.isIdentifier(getter)) {
				const type = inferLiteralType(init.arguments[0]);
				if (type !== null) typeMap.set(getter.name, type);
			}
		}

		// derived(() => ...)
		if (callee === 'derived' && bt.isIdentifier(decl.id)) {
			const fn = init.arguments[0];
			if (fn && (bt.isArrowFunctionExpression(fn) || bt.isFunctionExpression(fn))) {
				const type = inferFnReturnType(fn, typeMap);
				if (type !== null) typeMap.set(decl.id.name, type);
			}
		}
	}

	return typeMap;
}

function inferLiteralType(arg: bTypes.Expression | undefined | null): number | null {
	if (!arg) return null;
	if (bt.isNumericLiteral(arg)) return 4; /* REACTIVE_NUM */
	if (bt.isStringLiteral(arg)) return 3; /* REACTIVE_STR */
	if (bt.isBooleanLiteral(arg)) return 5; /* REACTIVE_BOOL */
	return null;
}

function inferFnReturnType(
	fn: bTypes.ArrowFunctionExpression | bTypes.FunctionExpression,
	typeMap: Map<string, number>,
): number | null {
	const body = fn.body;
	if (bt.isBinaryExpression(body)) {
		if (['>', '<', '>=', '<=', '===', '!==', '==', '!='].includes(body.operator)) return 5;
		if (['+', '-', '*', '/', '%'].includes(body.operator)) {
			const lt = inferExpressionType(body.left, typeMap);
			const rt = inferExpressionType(body.right, typeMap);
			if (lt === 3 || rt === 3) return 3; /* string if any side string */
			return 4; /* number */
		}
	}
	if (bt.isCallExpression(body) && bt.isIdentifier(body.callee) && typeMap.has(body.callee.name)) {
		return typeMap.get(body.callee.name)!;
	}
	if (bt.isIdentifier(body) && typeMap.has(body.name)) {
		return typeMap.get(body.name)!;
	}
	return null;
}

function inferExpressionType(expr: bTypes.Expression, typeMap: Map<string, number>): number | null {
	if (bt.isNumericLiteral(expr)) return 4;
	if (bt.isStringLiteral(expr)) return 3;
	if (bt.isBooleanLiteral(expr)) return 5;
	if (bt.isIdentifier(expr) && typeMap.has(expr.name)) return typeMap.get(expr.name)!;
	if (bt.isCallExpression(expr) && bt.isIdentifier(expr.callee) && typeMap.has(expr.callee.name)) {
		return typeMap.get(expr.callee.name)!;
	}
	return null;
}

// ─── Component Kind Detection ──────────────────────────────────────────────

/**
 * Same-file component kind detection.
 * Returns 'function', 'class', or null (unresolved → fallback to jx()).
 */
function resolveComponentKindSameFile(name: string, ast: bTypes.File): 'function' | 'class' | null {
	for (const stmt of ast.program.body) {
		// FunctionDeclaration: function MyComp() {}
		if (bt.isFunctionDeclaration(stmt) && stmt.id?.name === name) return 'function';
		// ClassDeclaration: class MyComp extends Component {}
		if (bt.isClassDeclaration(stmt) && stmt.id?.name === name) {
			return stmt.superClass ? 'class' : 'class';
		}
		// VariableDeclaration: const MyComp = () => {} or function() {}
		if (bt.isVariableDeclaration(stmt)) {
			for (const decl of stmt.declarations) {
				if (bt.isIdentifier(decl.id) && decl.id.name === name) {
					if (decl.init && (bt.isArrowFunctionExpression(decl.init) || bt.isFunctionExpression(decl.init))) {
						return 'function';
					}
				}
			}
		}
		// ExportNamedDeclaration: export function / export class
		if (bt.isExportNamedDeclaration(stmt) && stmt.declaration) {
			if (bt.isFunctionDeclaration(stmt.declaration) && stmt.declaration.id?.name === name) return 'function';
			if (bt.isClassDeclaration(stmt.declaration) && stmt.declaration.id?.name === name) return 'class';
		}
	}
	return null;
}

// ─── Phase 1: Structured AttrEntry Codegen ──────────────────────────────────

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

/** Detect event handler attribute (onXxx → { event, capture }). */
function isEventAttr(name: string): { event: string; capture: boolean } | null {
	if (!name.startsWith('on')) return null;
	let capture = false;
	let eventName = name;
	if (
		name.endsWith('Capture') &&
		name !== 'onGotPointerCapture' &&
		name !== 'onLostPointerCapture'
	) {
		capture = true;
		eventName = name.substring(0, name.length - 7);
	}
	return { event: eventName.substring(2).toLowerCase(), capture };
}

/** Build AttrEntry[] string for a JSX opening element. Returns null on spread. */
function buildAttrEntryArray(opening: bTypes.JSXOpeningElement, typeMap: Map<string, number>): string | null {
	const entries: string[] = [];

	for (const attr of opening.attributes) {
		if (!bt.isJSXAttribute(attr)) return null; // spread → fallback

		const name = resolveAttrName(attr.name);
		if (name === null) continue;
		if (name === 'children' || name === 'key') continue;

		const entry = makeAttrEntry(name, attr, typeMap);
		if (entry === null) continue;
		entries.push(entry);
	}

	return `[${entries.join(', ')}]`;
}

function makeAttrEntry(name: string, attr: bTypes.JSXAttribute, typeMap: Map<string, number>): string | null {
	const value = attr.value;

	// Event handler: onClick={fn} → TYPES.EVENT (7)
	const eventInfo = isEventAttr(name);
	if (eventInfo) {
		const exprStr = valueToExprStr(value);
		if (exprStr === null) return null;
		const capture = eventInfo.capture ? ', capture: true' : '';
		return `{ key: ${JSON.stringify(eventInfo.event)}, value: ${exprStr}, type: 7${capture} }`;
	}

	// ref={fn} → TYPES.REF (15)
	if (name === 'ref') {
		const exprStr = valueToExprStr(value);
		if (exprStr === null) return null;
		return `{ key: "ref", value: ${exprStr}, type: 15 }`;
	}

	// className → class
	if (name === 'className') {
		return makeClassEntry(value, typeMap);
	}

	// style
	if (name === 'style') {
		return makeStyleEntry(value);
	}

	// prop: prefix → TYPES.PROP (8) / PROP_REACTIVE (9)
	if (name.startsWith('prop:')) {
		const propKey = JSON.stringify(name.slice(5));
		if (value === null || value === undefined) return null;
		if (bt.isStringLiteral(value)) {
			return `{ key: ${propKey}, value: ${JSON.stringify(value.value)}, type: 8 }`;
		}
		if (bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
			const expr = value.expression;
			if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
				return `{ key: ${propKey}, value: ${exprToString(expr)}, type: 9 }`;
			}
			return `{ key: ${propKey}, value: ${exprToString(expr)}, type: 8 }`;
		}
		return null;
	}

	// Boolean attribute without value: disabled → TYPES.STATIC_BOOL (2)
	if (value === null || value === undefined) {
		return `{ key: ${JSON.stringify(name)}, value: true, type: 2 }`;
	}

	// String literal: attr="foo" → TYPES.STATIC_STR (0)
	if (bt.isStringLiteral(value)) {
		return `{ key: ${JSON.stringify(name)}, value: ${JSON.stringify(value.value)}, type: 0 }`;
	}

	// Expression container
	if (bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
		const expr = value.expression;
		const exprStr = exprToString(expr);

		// Arrow/Function expression → REACTIVE_ANY (6) — treat as reactive getter
		if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
			return `{ key: ${JSON.stringify(name)}, value: ${exprStr}, type: 6 }`;
		}

		// Literals → static
		if (bt.isStringLiteral(expr)) return `{ key: ${JSON.stringify(name)}, value: ${JSON.stringify(expr.value)}, type: 0 }`;
		if (bt.isNumericLiteral(expr)) return `{ key: ${JSON.stringify(name)}, value: ${expr.value}, type: 1 }`;
		if (bt.isBooleanLiteral(expr)) return `{ key: ${JSON.stringify(name)}, value: ${expr.value ? 'true' : 'false'}, type: 2 }`;
		if (bt.isNullLiteral(expr)) return null;

		// Identifier or call expression → reactive with type hint
		const reactiveType = resolveReactiveType(expr, typeMap);
		return `{ key: ${JSON.stringify(name)}, value: ${exprStr}, type: ${reactiveType} }`;
	}

	return null;
}

function makeClassEntry(value: bTypes.JSXAttribute['value'], typeMap: Map<string, number>): string | null {
	if (bt.isStringLiteral(value)) {
		return `{ key: "class", value: ${JSON.stringify(value.value)}, type: 13 }`;
	}
	if (value && bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
		const expr = value.expression;
		const exprStr = exprToString(expr);
		if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
			return `{ key: "class", value: ${exprStr}, type: 14 }`;
		}
		// Literal
		if (bt.isStringLiteral(expr)) return `{ key: "class", value: ${JSON.stringify(expr.value)}, type: 13 }`;
		if (bt.isNullLiteral(expr)) return null;
		// Identifier → reactive
		const reactiveType = resolveReactiveType(expr, typeMap);
		if (reactiveType === 3 /* string */) {
			return `{ key: "class", value: ${exprStr}, type: 14 }`;
		}
		return `{ key: "class", value: ${exprStr}, type: 14 }`;
	}
	return null;
}

function makeStyleEntry(value: bTypes.JSXAttribute['value']): string | null {
	if (bt.isStringLiteral(value)) {
		return `{ key: "style", value: ${JSON.stringify(value.value)}, type: 10 }`;
	}
	if (value && bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
		const expr = value.expression;
		const exprStr = exprToString(expr);
		if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
			return `{ key: "style", value: ${exprStr}, type: 12 }`;
		}
		// Object expression → one-time setCSS
		if (bt.isObjectExpression(expr)) {
			return `{ key: "style", value: ${exprStr}, type: 11 }`;
		}
		// Other expressions → one-time setCSS
		return `{ key: "style", value: ${exprStr}, type: 11 }`;
	}
	return null;
}

function resolveReactiveType(expr: bTypes.Expression, typeMap: Map<string, number>): number {
	if (bt.isIdentifier(expr) && typeMap.has(expr.name)) {
		return typeMap.get(expr.name)!;
	}
	if (bt.isCallExpression(expr) && bt.isIdentifier(expr.callee) && typeMap.has(expr.callee.name)) {
		return typeMap.get(expr.callee.name)!;
	}
	return 6; /* REACTIVE_ANY */
}

function valueToExprStr(value: bTypes.JSXAttribute['value']): string | null {
	if (value === null || value === undefined) return null;
	if (bt.isStringLiteral(value)) return JSON.stringify(value.value);
	if (bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) return exprToString(value.expression);
	return null;
}

/** Check if opening element has any spread attribute. */
function hasSpreadAttribute(opening: bTypes.JSXOpeningElement): boolean {
	for (const attr of opening.attributes) {
		if (bt.isJSXSpreadAttribute(attr)) return true;
	}
	return false;
}

/** Extract the value of the `is` attribute for custom element extension. Returns null if not present. */
function extractIsAttr(opening: bTypes.JSXOpeningElement): string | null {
	for (const attr of opening.attributes) {
		if (!bt.isJSXAttribute(attr)) continue;
		const name = resolveAttrName(attr.name);
		if (name === 'is') return valueToExprStr(attr.value);
	}
	return null;
}

/** Get known namespace URI from prefix, or null if unknown. */
function getNamespaceUri(prefix: string): string | null {
	if (prefix === 'svg') return 'http://www.w3.org/2000/svg';
	if (prefix === 'math') return 'http://www.w3.org/1998/Math/MathML';
	if (prefix === 'html') return 'http://www.w3.org/1999/xhtml';
	return null;
}

/** Walk up Babel path to find the nearest NS.svg/math/html() caller. */
function resolveNSFromPath(path: any): string | undefined {
	let current = path.parentPath;
	while (current) {
		const node = current.node;
		if (node?.type === 'CallExpression' &&
			node.callee?.type === 'MemberExpression' &&
			node.callee.object?.type === 'Identifier' &&
			node.callee.object.name === 'NS' &&
			node.callee.property?.type === 'Identifier') {
			const prop = node.callee.property.name;
			if (prop === 'svg') return 'http://www.w3.org/2000/svg';
			if (prop === 'math') return 'http://www.w3.org/1998/Math/MathML';
			if (prop === 'html') return undefined; // explicit HTML — same as default
		}
		current = current.parentPath;
	}
	return undefined;
}

// ─── Phase 1: jx_cls_comp call codegen ─

/** Generate a single inline statement for a JSX attribute. */
function generateAttrStmt(elVar: string, name: string, attr: bTypes.JSXAttribute, typeMap: Map<string, number>): string | null {
	const value = attr.value;

	// Event handler
	const eventInfo = isEventAttr(name);
	if (eventInfo) {
		if (bt.isStringLiteral(value)) {
			return `${elVar}.setAttribute(${JSON.stringify('on' + eventInfo.event)}, ${JSON.stringify(value.value)});`;
		}
		const exprStr = valueToExprStr(value);
		if (exprStr === null) return null;
		if (eventInfo.capture) {
			return `${elVar}.addEventListener(${JSON.stringify(eventInfo.event)}, ${exprStr}, { capture: true });`;
		}
		if (KNOWN_EVENTS.has(eventInfo.event)) {
			return `${elVar}.on${eventInfo.event} = ${exprStr};`;
		}
		return `${elVar}.addEventListener(${JSON.stringify(eventInfo.event)}, ${exprStr});`;
	}

	// ref — needs pushTracking(null)/popTracking() to isolate the callback from the current tracking context
	if (name === 'ref') {
		const exprStr = valueToExprStr(value);
		if (exprStr === null) return null;
		return `let _rc; pushTracking(null); try { _rc = (${exprStr})(${elVar}); } finally { popTracking(); } if (typeof _rc === 'function') registerRefCleanup(_rc);`;
	}

	// className → class
	if (name === 'className') {
		return generateClassStmt(elVar, value, typeMap);
	}

	// style
	if (name === 'style') {
		return generateStyleStmt(elVar, value);
	}

	// prop: prefix
	if (name.startsWith('prop:')) {
		const propKey = name.slice(5);
		if (value === null || value === undefined) return `${elVar}.${propKey} = '';`;
		if (bt.isStringLiteral(value)) {
			return `${elVar}.${propKey} = ${JSON.stringify(value.value)};`;
		}
		if (bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
			const expr = value.expression;
			if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
				return `track(${elVar}, () => { ${elVar}.${propKey} = (${exprToString(expr)})(); return [${elVar}]; });`;
			}
			return `${elVar}.${propKey} = ${exprToString(expr)};`;
		}
		return null;
	}

	// Boolean attribute without value: disabled → STATIC_BOOL true
	if (value === null || value === undefined) {
		return `${elVar}.setAttribute(${JSON.stringify(name)}, ${JSON.stringify(name)});`;
	}

	// String literal: attr="foo"
	if (bt.isStringLiteral(value)) {
		return `${elVar}.setAttribute(${JSON.stringify(name)}, ${JSON.stringify(value.value)});`;
	}

	// Expression container
	if (bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
		const expr = value.expression;
		const exprStr = exprToString(expr);

		// Arrow/Function expression → treat as reactive getter
		if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
			return `track(${elVar}, () => { setAttr(${elVar}, ${JSON.stringify(name)}, (${exprStr})()); return [${elVar}]; });`;
		}

		// Literals → static
		if (bt.isStringLiteral(expr)) return `${elVar}.setAttribute(${JSON.stringify(name)}, ${JSON.stringify(expr.value)});`;
		if (bt.isNumericLiteral(expr)) return `${elVar}.setAttribute(${JSON.stringify(name)}, ${String(expr.value)});`;
		if (bt.isBooleanLiteral(expr)) {
			if (expr.value) return `${elVar}.setAttribute(${JSON.stringify(name)}, ${JSON.stringify(name)});`;
			return `// removed: ${name}`; // false → skip
		}
		if (bt.isNullLiteral(expr)) return null;

		// Identifier or call expression → reactive with type hint
		const reactiveType = resolveReactiveType(expr, typeMap);
		return generateReactiveAttrStmt(elVar, name, exprStr, reactiveType);
	}

	return null;
}

function generateClassStmt(elVar: string, value: bTypes.JSXAttribute['value'], typeMap: Map<string, number>): string | null {
	if (bt.isStringLiteral(value)) {
		return `${elVar}.setAttribute("class", ${JSON.stringify(value.value)});`;
	}
	if (value && bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
		const expr = value.expression;
		const exprStr = exprToString(expr);
		if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
			return `track(${elVar}, () => { setAttr(${elVar}, "class", (${exprStr})()); return [${elVar}]; });`;
		}
		if (bt.isStringLiteral(expr)) return `${elVar}.setAttribute("class", ${JSON.stringify(expr.value)});`;
		if (bt.isNullLiteral(expr)) return null;
		// CallExpression (e.g. cls()) may return a function — check at runtime
		if (bt.isCallExpression(expr)) {
			return `track(${elVar}, () => { const _c = ${exprStr}; setAttr(${elVar}, "class", typeof _c === 'function' ? _c() : _c); return [${elVar}]; });`;
		}
		return `track(${elVar}, () => { setAttr(${elVar}, "class", ${exprStr}); return [${elVar}]; });`;
	}
	return null;
}

function generateStyleStmt(elVar: string, value: bTypes.JSXAttribute['value']): string | null {
	if (bt.isStringLiteral(value)) {
		return `setCSS(${elVar}, ${JSON.stringify(value.value)});`;
	}
	if (value && bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
		const expr = value.expression;
		const exprStr = exprToString(expr);
		if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) {
			return `track(${elVar}, () => { setCSS(${elVar}, (${exprStr})()); return [${elVar}]; });`;
		}
		// Runtime does typeof check: function → track+call, else → setCSS
		return `track(${elVar}, () => { const _v = ${exprStr}; if (typeof _v === 'function') setCSS(${elVar}, _v()); else setCSS(${elVar}, _v); return [${elVar}]; });`;
	}
	return null;
}

function generateReactiveAttrStmt(elVar: string, key: string, exprStr: string, type: number): string {
	switch (type) {
		case 3: /* REACTIVE_STR */
			return `track(${elVar}, () => { ${elVar}.setAttribute(${JSON.stringify(key)}, ${exprStr}); return [${elVar}]; });`;
		case 4: /* REACTIVE_NUM */
			return `track(${elVar}, () => { ${elVar}.setAttribute(${JSON.stringify(key)}, String(${exprStr})); return [${elVar}]; });`;
		case 5: /* REACTIVE_BOOL */
			return `track(${elVar}, () => { (${exprStr}) ? ${elVar}.setAttribute(${JSON.stringify(key)}, ${JSON.stringify(key)}) : ${elVar}.removeAttribute(${JSON.stringify(key)}); return [${elVar}]; });`;
		default:
			return `track(${elVar}, () => { const _v = ${exprStr}; setAttr(${elVar}, ${JSON.stringify(key)}, typeof _v === 'function' ? _v() : _v); return [${elVar}]; });`;
	}
}

/** Generate a child statement: inline known types, appendAll for unknown. */
function generateChildStmt(elVar: string, child: ChildCode): string | null {
	switch (child.kind) {
		case 'string':
			return `${elVar}.append(${child.expr});`;
		case 'number':
			return `${elVar}.append(String(${child.expr}));`;
		case 'null':
			return null; // skip
		case 'function':
			// appendAll does track() + updateDOM() for function children — can't inline without updateDOM
			return `appendAll(${elVar}, ${child.expr});`;
		case 'node':
			return `${elVar}.append(${child.expr});`;
		default: // unknown → fall back to appendAll for runtime type dispatch
			return `appendAll(${elVar}, ${child.expr});`;
	}
}

/**
 * Inline element creation: generates direct DOM code, eliminating array/object allocation, for-loop, and switch dispatch.
 */
function convertToNodeCall(
	element: bTypes.JSXElement,
	typeMap: Map<string, number>,
	ast: bTypes.File,
	nsUri?: string,
): string | null {
	const opening = element.openingElement;
	const tagName = (opening.name as bTypes.JSXIdentifier).name;

	// Spread → fallback to jsx()
	if (hasSpreadAttribute(opening)) return null;

	const lines: string[] = [];
	const elVar = '_el';

	// Extract is= attribute for custom element extension (createElement option, not setAttribute)
	const isValue = extractIsAttr(opening);
	const createOptions = isValue ? `, { is: ${isValue} }` : '';

	// Create element — namespace is resolved at compile time from nearest NS.svg/math/html()
	if (nsUri) {
		lines.push(`const ${elVar} = _ceNS(${JSON.stringify(nsUri)}, ${JSON.stringify(tagName)}${createOptions});`);
	} else {
		lines.push(`const ${elVar} = _ce(${JSON.stringify(tagName)}${createOptions});`);
	}

	// Generate inline attr statements (skip 'is'/'ref' — handled separately)
	let refStmt: string | null = null;
	for (const attr of opening.attributes) {
		if (!bt.isJSXAttribute(attr)) continue;
		const name = resolveAttrName(attr.name);
		if (name === null || name === 'children' || name === 'key' || name === 'is') continue;
		if (name === 'ref') { refStmt = generateAttrStmt(elVar, name, attr, typeMap); continue; }
		const stmt = generateAttrStmt(elVar, name, attr, typeMap);
		if (stmt !== null) lines.push(stmt);
	}

	// Children — inline known types, fall back to appendAll for unknown
	const children = collectChildren(element.children, typeMap, ast, nsUri);
	for (const child of children) {
		const stmt = generateChildStmt(elVar, child);
		if (stmt) lines.push(stmt);
	}

	// ref — after children, matching runtime order (jsxGen before ref in jx())
	if (refStmt) lines.push(refStmt);

	lines.push(`return ${elVar};`);
	return `(() => {\n${lines.join('\n')}\n})()`;
}

/** Inline version for namespaced elements (svg:circle, math:mi). */
function convertToNodeNsCall(
	element: bTypes.JSXElement,
	typeMap: Map<string, number>,
	ast: bTypes.File,
	ctxNs?: string,
): string | null {
	const tagName = element.openingElement.name as bTypes.JSXNamespacedName;
	const prefix = tagName.namespace.name;
	const local = tagName.name.name;

	const explicitNs = getNamespaceUri(prefix);
	if (explicitNs === null) return null; // unknown prefix → fallback

	const opening = element.openingElement;
	if (hasSpreadAttribute(opening)) return null;

	const lines: string[] = [];
	const elVar = '_el';

	// Extract is= attribute for custom element extension (createElementNS option, not setAttribute)
	const isValue = extractIsAttr(opening);
	const createOptions = isValue ? `, { is: ${isValue} }` : '';

	lines.push(`const ${elVar} = _ceNS(${JSON.stringify(explicitNs)}, ${JSON.stringify(local)}${createOptions});`);

	// Generate inline attr statements (skip 'is'/'ref' — handled separately)
	let refStmt: string | null = null;
	for (const attr of opening.attributes) {
		if (!bt.isJSXAttribute(attr)) continue;
		const name = resolveAttrName(attr.name);
		if (name === null || name === 'children' || name === 'key' || name === 'is') continue;
		if (name === 'ref') { refStmt = generateAttrStmt(elVar, name, attr, typeMap); continue; }
		const stmt = generateAttrStmt(elVar, name, attr, typeMap);
		if (stmt !== null) lines.push(stmt);
	}

	// Children inherit namespace from this element's explicit prefix
	const children = collectChildren(element.children, typeMap, ast, explicitNs);
	for (const child of children) {
		const stmt = generateChildStmt(elVar, child);
		if (stmt) lines.push(stmt);
	}

	// ref — after children, matching runtime order (jsxGen before ref in jx())
	if (refStmt) lines.push(refStmt);

	lines.push(`return ${elVar};`);
	return `(() => {\n${lines.join('\n')}\n})()`;
}

/** Inline a function component call: MyComp({ name: x }) — no wrapper function needed. */
function convertToFnCompCall(element: bTypes.JSXElement, typeMap: Map<string, number>, ast: bTypes.File): string {
	const tag = jsxNameToString(element.openingElement.name); // unquoted identifier
	return `${tag}({ ${buildPropsString(element, typeMap, ast)} })`;
}

/** Generate a jx_cls_comp() call for a same-file class component. */
function convertToClsCompCall(element: bTypes.JSXElement, typeMap: Map<string, number>, ast: bTypes.File): string {
	const tag = jsxNameToString(element.openingElement.name);
	return `jx_cls_comp(${tag}, { ${buildPropsString(element, typeMap, ast)} })`;
}

/** Build a props object string (for component calls). */
/** Quote property key if it contains non-alphanumeric characters. */
function propKey(name: string): string {
	return /^[a-zA-Z_$][a-zA-Z0-9_$]*$/.test(name) ? name : JSON.stringify(name);
}

function buildPropsString(
	element: bTypes.JSXElement,
	typeMap?: Map<string, number>,
	ast?: bTypes.File,
): string {
	const parts: string[] = [];
	for (const attr of element.openingElement.attributes) {
		if (!bt.isJSXAttribute(attr)) continue;
		const name = resolveAttrName(attr.name);
		if (name === null || name === 'children') continue;
		const value = attr.value;
		if (value === null || value === undefined) {
			parts.push(`${propKey(name)}: true`);
		} else if (bt.isStringLiteral(value)) {
			parts.push(`${propKey(name)}: ${JSON.stringify(value.value)}`);
		} else if (bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
			parts.push(`${propKey(name)}: ${exprToString(value.expression)}`);
		}
	}
	const children = collectChildren(element.children, typeMap, ast);
	if (children.length > 0) {
		const exprs = children.map(c => c.expr);
		parts.push(`children: ${exprs.length === 1 ? exprs[0] : `[${exprs.join(', ')}]`}`);
	}
	return parts.join(', ');
}

// ─── Fallbacks (original jsx/Fragment calls) ───────────────────────────────

function convertToJxCall(element: bTypes.JSXElement, typeMap?: Map<string, number>, ast?: bTypes.File): string {
	const opening = element.openingElement;
	const tag = jsxNameToString(opening.name);
	const props: string[] = [];

	for (const attr of opening.attributes) {
		if (bt.isJSXSpreadAttribute(attr)) {
			props.push(`...${exprToString(attr.argument)}`);
			continue;
		}
		// Must be JSXAttribute
		const name = resolveAttrName(attr.name);
		if (name === null) continue;
		if (name === 'children') continue;

		const value = attr.value;
		if (value === null || value === undefined) {
			props.push(`${propKey(name)}: true`);
		} else if (bt.isStringLiteral(value)) {
			props.push(`${propKey(name)}: ${JSON.stringify(value.value)}`);
		} else if (bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
			props.push(`${propKey(name)}: ${exprToString(value.expression)}`);
		}
	}

	const children = collectChildren(element.children, typeMap, ast);
	if (children.length > 0) {
		const exprs = children.map(c => c.expr);
		props.push(`children: ${exprs.length === 1 ? exprs[0] : `[${exprs.join(', ')}]`}`);
	}

	return `jsx(${tag}, ${props.length > 0 ? `{ ${props.join(', ')} }` : 'null'})`;
}

function convertFragmentToCall(fragment: bTypes.JSXFragment, typeMap?: Map<string, number>, ast?: bTypes.File, nsUri?: string): string {
	const children = collectFragmentChildren(fragment.children, typeMap, ast, nsUri);
	const exprs = children.map(c => c.expr);
	return `Fragment({ children: ${exprs.length === 1 ? exprs[0] : `[${exprs.join(', ')}]`} })`;
}

/**
 * Child code descriptor: tells convertToNodeCall how to handle each child expression.
 * Only the 5 safe-to-inline kinds are emitted directly; everything else falls back
 * to appendAll which does runtime type dispatch.
 */
type ChildKind = 'string' | 'number' | 'null' | 'function' | 'node' | 'unknown';
interface ChildCode {
	expr: string;
	kind: ChildKind;
}

/** Phase 1 dispatch for a child JSXElement: inline DOM / jx_cls_comp / jsx (fallback). */
function convertChildJSX(
	element: bTypes.JSXElement,
	typeMap: Map<string, number>,
	ast: bTypes.File,
	nsUri?: string,
): string {
	const tagName = element.openingElement.name;

	// Spread → can't encode as AttrEntry[], fallback to jsx()
	if (hasSpreadAttribute(element.openingElement)) {
		return convertToJxCall(element, typeMap, ast);
	}

	if (bt.isJSXIdentifier(tagName)) {
		const ch = tagName.name[0];
		if (ch >= 'A' && ch <= 'Z') {
			// Component
			const kind = resolveComponentKindSameFile(tagName.name, ast);
			if (kind === 'function') return convertToFnCompCall(element, typeMap, ast);
			if (kind === 'class') return convertToClsCompCall(element, typeMap, ast);
			return convertToJxCall(element, typeMap, ast); // unresolved → fallback
		}
		// Lowercase HTML element → inline DOM
		const code = convertToNodeCall(element, typeMap, ast, nsUri);
		if (code !== null) return code;
		return convertToJxCall(element, typeMap, ast); // null (spread edge case) → fallback
	} else if (bt.isJSXNamespacedName(tagName)) {
		const code = convertToNodeNsCall(element, typeMap, ast, nsUri);
		if (code !== null) return code;
		return convertToJxCall(element, typeMap, ast); // unknown prefix → fallback
	} else {
		// JSXMemberExpression (Foo.Bar)
		return convertToJxCall(element, typeMap, ast);
	}
}

/** Classify a child expression's runtime type for safe inlining. */
function classifyChildExpr(expr: bTypes.Expression, typeMap?: Map<string, number>): ChildKind {
	if (bt.isStringLiteral(expr)) return "string";
	if (bt.isNumericLiteral(expr)) return "number";
	if (bt.isNullLiteral(expr) || bt.isBooleanLiteral(expr)) return "null";
	if (bt.isArrowFunctionExpression(expr) || bt.isFunctionExpression(expr)) return "function";
	// Signal getter (identifier whose typeMap entry is function)
	if (bt.isIdentifier(expr) && typeMap?.has(expr.name)) return "function";
	if (bt.isTemplateLiteral(expr)) return "string";
	if (bt.isUnaryExpression(expr)) return classifyUnaryExpr(expr, typeMap);
	// Binary expression: String() conversion is safe for any result
	if (bt.isBinaryExpression(expr)) return "string";
	// Everything else goes to appendAll
	return "unknown";
}
function classifyUnaryExpr(expr: bTypes.UnaryExpression, typeMap?: Map<string, number>): ChildKind {
	if (expr.operator === "!") return "null"; // !x is always boolean → skip
	if (expr.operator === "typeof") return "string";
	return "string"; // +x, -x, ~x all produce numbers/strings
}

function collectChildren(
	children: bTypes.JSXElement['children'],
	typeMap?: Map<string, number>,
	ast?: bTypes.File,
): string[] {
	return collectFragmentChildren(children, typeMap, ast);
}

function collectFragmentChildren(
	children: readonly (bTypes.JSXElement | bTypes.JSXFragment | bTypes.JSXExpressionContainer | bTypes.JSXSpreadChild | bTypes.JSXText)[],
	typeMap?: Map<string, number>,
	ast?: bTypes.File,
	nsUri?: string,
): ChildCode[] {
	const result: ChildCode[] = [];
	for (const child of children) {
		if (bt.isJSXText(child)) {
			const text = child.value.trim();
			if (text) result.push({ expr: JSON.stringify(text), kind: "string" });
		} else if (bt.isJSXExpressionContainer(child) && bt.isExpression(child.expression)) {
			result.push({ expr: exprToString(child.expression), kind: classifyChildExpr(child.expression, typeMap) });
		} else if (bt.isJSXElement(child)) {
			// Phase 1: use structured dispatch for all nested JSX elements
			result.push({ expr: typeMap && ast ? convertChildJSX(child, typeMap, ast, nsUri) : convertToJxCall(child), kind: "node" });
		} else if (bt.isJSXFragment(child)) {
			result.push({ expr: convertFragmentToCall(child, typeMap, ast, nsUri), kind: "node" });
		} else if (bt.isJSXSpreadChild(child)) {
			result.push({ expr: `...${exprToString(child.expression)}`, kind: "unknown" });
		} else {
			// Already processed AST node (e.g., component replaced by jsx() call)
			result.push({ expr: exprToString(child as any), kind: "unknown" });
		}
	}
	return result;
}

function jsxNameToString(name: bTypes.JSXIdentifier | bTypes.JSXMemberExpression | bTypes.JSXNamespacedName): string {
	if (bt.isJSXIdentifier(name)) {
		const ch = name.name[0];
		if (ch >= 'A' && ch <= 'Z') return name.name; // uppercase = component → identifier
		return JSON.stringify(name.name); // lowercase = HTML tag → quoted string
	}
	if (bt.isJSXNamespacedName(name)) return JSON.stringify(`${name.namespace.name}:${name.name.name}`);
	if (bt.isJSXMemberExpression(name)) return `${jsxNameToString(name.object)}.${name.property.name}`;
	return '';
}

function resolveAttrName(name: bTypes.JSXAttribute['name']): string | null {
	if (bt.isJSXIdentifier(name as any)) return (name as bTypes.JSXIdentifier).name;
	if (bt.isJSXNamespacedName(name as any)) return `${(name as bTypes.JSXNamespacedName).namespace.name}:${(name as bTypes.JSXNamespacedName).name.name}`;
	return null;
}

// ─── Template Declarations ───────────────────────────────────────────────────

function addTemplateDeclarations(
	ast: bTypes.File,
	templates: { name: string; html: string; singleRoot: boolean }[],
): void {
	if (templates.length === 0) return;
	const declCode = templates.map((tpl) => generateTemplateDecl(tpl.name, tpl.html, tpl.singleRoot)).join('\n\n');
	try {
		const declAst = parse(declCode, { sourceType: 'module' });
		let insertIndex = 0;
		for (let i = 0; i < ast.program.body.length; i++) {
			if (bt.isImportDeclaration(ast.program.body[i])) {
				insertIndex = i + 1;
			} else {
				break;
			}
		}
		ast.program.body.splice(insertIndex, 0, ...declAst.program.body);
	} catch (e) {
		console.warn('[knno-optimizer] Failed to add template declarations:', e);
	}
}

// ─── Runtime Imports ─────────────────────────────────────────────────────────

function addRuntimeImports(
	ast: bTypes.File,
	needed: Set<string>,
	existing: Set<string>,
	runtimeModule: string,
): void {
	const missing: string[] = [];
	for (const name of needed) {
		if (!existing.has(name)) missing.push(name);
	}
	if (missing.length === 0) return;

	let existingImportNode: bTypes.ImportDeclaration | null = null;
	for (const node of ast.program.body) {
		if (bt.isImportDeclaration(node) && node.source.value === runtimeModule) {
			existingImportNode = node;
			break;
		}
	}

	if (existingImportNode) {
		for (const name of missing) {
			(existingImportNode as any).specifiers.push({
				type: 'ImportSpecifier',
				imported: { type: 'Identifier', name },
				local: { type: 'Identifier', name },
			});
		}
	} else {
		const importCode = missing.join(', ');
		const importDeclCode = `import { ${importCode} } from ${JSON.stringify(runtimeModule)};`;
		try {
			const importAst = parse(importDeclCode, { sourceType: 'module' });
			const node = importAst.program.body[0];
			if (bt.isImportDeclaration(node)) {
				ast.program.body.unshift(node);
			}
		} catch (e) {
			console.warn('[knno-optimizer] Failed to add import:', e);
		}
	}
}
