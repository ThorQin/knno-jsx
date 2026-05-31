import { defineConfig } from 'tsup';

export default defineConfig([
	{
		name: 'node-esm',
		entry: ['src/index.ts'],
		format: ['esm'],
		platform: 'node',
		outDir: 'dist/node/esm',
		tsconfig: './tsconfig.node.json',
		dts: {
			entry: 'src/index.ts',
			resolve: true,
		},
		external: ['csstype'],
		clean: false,
		sourcemap: false,
		minify: false,
	},
	{
		name: 'node-cjs',
		entry: ['src/index.ts'],
		format: ['cjs'],
		platform: 'node',
		outDir: 'dist/node/cjs',
		tsconfig: './tsconfig.node.json',
		dts: {
			entry: 'src/index.ts',
			resolve: true,
		},
		external: ['csstype'],
		clean: false,
		sourcemap: false,
		minify: false,
	},
	{
		name: 'browser-esm',
		entry: ['src/index.ts'],
		format: ['esm'],
		platform: 'browser',
		outDir: 'dist/browser/esm',
		tsconfig: './tsconfig.browser.json',
		dts: {
			entry: 'src/index.ts',
			resolve: true,
		},
		external: ['csstype'],
		clean: true,
		sourcemap: false,
		minify: false,
	},
]);
