import { defineConfig } from 'tsup';

export default defineConfig({
	entry: ['src/index.ts', 'src/vite.ts', 'src/rollup.ts', 'src/esbuild.ts'],
	format: ['esm', 'cjs'],
	clean: true,
	splitting: false,
	sourcemap: true,
});
