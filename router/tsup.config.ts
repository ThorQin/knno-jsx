import { execSync } from 'child_process';
import { defineConfig } from 'tsup';

export default defineConfig({
	entry: ['src/index.ts'],
	format: ['esm', 'cjs'],
	clean: true,
	splitting: false,
	sourcemap: true,
	onSuccess: () => {
		try {
			execSync('tsc --project tsconfig.build.json --emitDeclarationOnly', {
				stdio: 'pipe',
			});
		} catch {
			// declaration generation may fail in watch/dev mode if
			// @knno/jsx framework types haven't been built yet.
			// Run `pnpm run build` in root first for production.
		}
	},
});
