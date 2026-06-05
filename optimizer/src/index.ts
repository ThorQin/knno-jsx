/**
 * @knno/jsx-optimizer — Compile-time optimizer for @knno/jsx
 *
 * Transforms JSX into template cloning + precise DOM bindings,
 * eliminating runtime createElement/setAttribute/prop-dispatch overhead.
 */

export { transform } from './transform.js';
export type { TransformOptions, TransformResult } from './transform.js';
