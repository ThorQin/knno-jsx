/**
 * Vite plugin for @knno/jsx-optimizer
 *
 * Usage:
 *   // vite.config.ts
 *   import { optimizer } from '@knno/jsx-optimizer/vite';
 *   export default { plugins: [optimizer()] };
 */

import { transform, type TransformOptions } from './transform.js';

interface VitePlugin {
	name: string;
	enforce?: 'pre' | 'post';
	transform(source: string, id: string): { code: string; map?: string } | null;
}

export function optimizer(options?: TransformOptions): VitePlugin {
	return {
		name: 'knno-jsx-optimizer',
		enforce: 'pre',

		transform(source: string, id: string) {
			if (!id.endsWith('.tsx') && !id.endsWith('.jsx')) return null;
			const result = transform(source, id, options);
			if (!result) return null;
			return { code: result.code, map: result.map };
		},
	};
}
