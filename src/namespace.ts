import type { JSXNode } from './types.js';

const _URL = 'http://www.w3.org/';
const MATH_NS = `${_URL}1998/Math/MathML`;
const HTML_NS = `${_URL}1999/xhtml`;
const SVG_NS = `${_URL}2000/svg`;

/**
 * Current namespace for element creation. `undefined` means HTML namespace (default).
 * Set by `NS.svg()`, `NS.math()`, `NS.html()` during their callback execution.
 * Check with `if (ns)` rather than `ns === HTML_NS` for faster branching.
 */
export let ns: string | undefined;

/**
 * Create a namespace-scoped function that temporarily switches the namespace.
 *
 * @example
 * ```tsx
 * const renderSvg = useNS(SVG_NS);
 * const svgElement = renderSvg(() => <svg>...</svg>);
 * ```
 *
 * @param namespace - Target namespace URI
 * @returns A function that executes a callback within the specified namespace
 */
export function useNS(namespace: string) {
	return (proc: () => JSXNode) => {
		const previousNs = ns;
		ns = namespace;
		try {
			return proc();
		} finally {
			ns = previousNs;
		}
	};
}

/**
 * Namespace utilities for SVG and MathML element creation.
 *
 * Solves tag name conflicts between HTML, SVG, and MathML (e.g., `<title>` exists in both).
 * Use the scoped functions to render elements in specific namespaces.
 *
 * @example
 * ```tsx
 * // SVG with title (would conflict with HTML <title>)
 * {NS.svg(() => (
 *   <svg>
 *     <title>SVG Title</title>  {/* Uses SVG namespace *}
 *   </svg>
 * ))}
 *
 * // MathML
 * {NS.math(() => (
 *   <math>
 *     <mrow><mi>x</mi><mo>+</mo><mn>1</mn></mrow>
 *   </math>
 * ))}
 * ```
 */
export const NS = {
	/** HTML namespace URI */
	HTML: HTML_NS as typeof HTML_NS,
	/** SVG namespace URI */
	SVG: SVG_NS as typeof SVG_NS,
	/** MathML namespace URI */
	MATH: MATH_NS as typeof MATH_NS,
	/** Execute callback with HTML namespace (default) */
	html: useNS(HTML_NS),
	/** Execute callback with SVG namespace */
	svg: useNS(SVG_NS),
	/** Execute callback with MathML namespace */
	math: useNS(MATH_NS),
};
