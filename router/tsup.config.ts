import { defineConfig } from 'tsup';

export default defineConfig({
	entry: ['src/index.ts'],
	format: ['esm'],
	platform: 'browser',
	clean: true,
	splitting: false,
	sourcemap: true,
	dts: {
		entry: 'src/index.ts',
		resolve: true,
	},
	external: ['@knno/jsx'],
});
