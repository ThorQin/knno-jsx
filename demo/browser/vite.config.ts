import { resolve } from 'path';
import { defineConfig } from 'vite';

export default defineConfig({
	root: '.',
	publicDir: 'public',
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
