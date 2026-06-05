/**
 * esbuild / tsup plugin for @knno/jsx-optimizer
 *
 * Usage:
 *   // esbuild.config.js
 *   import { optimizer } from '@knno/jsx-optimizer/esbuild';
 *   await esbuild.build({ plugins: [optimizer()], ... });
 *
 *   // tsup.config.ts
 *   import { optimizer } from '@knno/jsx-optimizer/esbuild';
 *   export default { esbuildPlugins: [optimizer()] };
 */

import { readFileSync } from 'node:fs';
import { transform, type TransformOptions } from './transform.js';

export function optimizer(options?: TransformOptions) {
	return {
		name: 'knno-jsx-optimizer',
		setup(build: any) {
			build.onLoad({ filter: /\.(tsx|jsx)$/ }, (args: any) => {
				const source = readFileSync(args.path, 'utf-8');
				const result = transform(source, args.path, options);
				if (!result) return null;
				return { contents: result.code, loader: 'js' };
			});
		},
	};
}
