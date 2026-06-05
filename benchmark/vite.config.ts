import { resolve } from 'path';
import { defineConfig } from 'vite';
import { optimizer } from '@knno/jsx-optimizer/vite';

export default defineConfig({
	root: '.',
	plugins: [
		optimizer(),
	],
	build: {
		outDir: 'dist',
		rollupOptions: {
			input: resolve(__dirname, 'index.html'),
		},
	},
	oxc: {
		jsx: {
			throwIfNamespace: false,
		},
	},
	server: {
		port: 3000,
		open: false,
	},
});
