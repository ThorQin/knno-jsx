import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
	test: {
		globals: true,
		environment: 'jsdom',
		include: ['tests/**/*.spec.ts', 'tests/**/*.spec.tsx'],
		alias: {
			'@context': resolve(__dirname, 'src/window-context-node.ts'),
		},
	},
	resolve: {
		alias: {
			'@context': resolve(__dirname, 'src/window-context-node.ts'),
		},
	},
});
