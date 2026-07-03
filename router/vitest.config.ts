import { defineConfig } from 'vitest/config';
import { resolve } from 'path';

export default defineConfig({
	root: resolve(__dirname),
	test: {
		environment: 'jsdom',
		include: ['tests/**/*.spec.ts'],
	},
});
