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
					const code = generateOptimizedCode(tplName, result, helperImports);
					const iife = `(() => {\n${code}\n})()`;
					try { path.replaceWithSourceString(iife); }
					catch (e) { console.warn(`[knno-optimizer] Failed to generate for ${filename}:`, e); }
				} else {
					const fallback = convertToJxCall(el);
					helperImports.add('jsx');
					try { path.replaceWithSourceString(fallback); }
					catch (_e) { /* skip */ }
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
					const fallback = convertFragmentToCall(frag);
					helperImports.add('Fragment');
					try { path.replaceWithSourceString(fallback); }
					catch (_e) { /* skip */ }
				}
			}
		},
	});

	if (!transformed) return null;

	addTemplateDeclarations(ast, templates);
	addRuntimeImports(ast, helperImports, existingImports, runtimeModule);

	const output = generate(ast, { sourceMaps: options?.sourcemap ?? false, filename });
	return { code: output.code, map: output.map?.toString() };
}

// ─── Fallbacks ───────────────────────────────────────────────────────────────

function convertToJxCall(element: bTypes.JSXElement): string {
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
			props.push(`${name}: true`);
		} else if (bt.isStringLiteral(value)) {
			props.push(`${name}: ${JSON.stringify(value.value)}`);
		} else if (bt.isJSXExpressionContainer(value) && bt.isExpression(value.expression)) {
			props.push(`${name}: ${exprToString(value.expression)}`);
		}
	}

	const children = collectChildren(element.children);
	if (children.length > 0) {
		props.push(`children: ${children.length === 1 ? children[0] : `[${children.join(', ')}]`}`);
	}

	return `jsx(${tag}, ${props.length > 0 ? `{ ${props.join(', ')} }` : 'null'})`;
}

function convertFragmentToCall(fragment: bTypes.JSXFragment): string {
	const children = collectFragmentChildren(fragment.children);
	return `Fragment({ children: ${children.length === 1 ? children[0] : `[${children.join(', ')}]`} })`;
}

function collectChildren(children: bTypes.JSXElement['children']): string[] {
	return collectFragmentChildren(children);
}

function collectFragmentChildren(children: readonly (bTypes.JSXElement | bTypes.JSXFragment | bTypes.JSXExpressionContainer | bTypes.JSXSpreadChild | bTypes.JSXText)[]): string[] {
	const result: string[] = [];
	for (const child of children) {
		if (bt.isJSXText(child)) {
			const text = child.value.trim();
			if (text) result.push(JSON.stringify(text));
		} else if (bt.isJSXExpressionContainer(child) && bt.isExpression(child.expression)) {
			result.push(exprToString(child.expression));
		} else if (bt.isJSXElement(child)) {
			result.push(convertToJxCall(child));
		} else if (bt.isJSXFragment(child)) {
			result.push(convertFragmentToCall(child));
		} else if (bt.isJSXSpreadChild(child)) {
			result.push(`...${exprToString(child.expression)}`);
		} else {
			// Already processed AST node (e.g., component replaced by jsx() call)
			result.push(exprToString(child as any));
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
