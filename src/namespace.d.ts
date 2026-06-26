declare const MATH_NS = "http://www.w3.org/1998/Math/MathML";
declare const HTML_NS = "http://www.w3.org/1999/xhtml";
declare const SVG_NS = "http://www.w3.org/2000/svg";
/**
 * Current namespace for element creation. Defaults to HTML namespace.
 * Modified by `NS.svg()`, `NS.math()`, `NS.html()` during their callback execution.
 */
export declare let ns: string;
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
export declare function useNS(namespace: string): (proc: () => Node) => Node;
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
export declare const NS: {
    /** HTML namespace URI */
    HTML: typeof HTML_NS;
    /** SVG namespace URI */
    SVG: typeof SVG_NS;
    /** MathML namespace URI */
    MATH: typeof MATH_NS;
    /** Execute callback with HTML namespace (default) */
    html: (proc: () => Node) => Node;
    /** Execute callback with SVG namespace */
    svg: (proc: () => Node) => Node;
    /** Execute callback with MathML namespace */
    math: (proc: () => Node) => Node;
};
export {};
