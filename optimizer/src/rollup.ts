/**
 * Rollup / Rolldown plugin for @knno/jsx-optimizer
 *
 * Usage:
 *   // rollup.config.js / rolldown.config.js
 *   import { optimizer } from '@knno/jsx-optimizer/rollup';
 *   export default { plugins: [optimizer()] };
 */

import { transform, type TransformOptions } from './transform.js';

export function optimizer(options?: TransformOptions) {
	return {
		name: 'knno-jsx-optimizer',
		transform(code: string, id: string) {
			if (!id.endsWith('.tsx') && !id.endsWith('.jsx')) return null;
			const result = transform(code, id, options);
			if (!result) return null;
			return { code: result.code, map: result.map };
		},
	};
}
