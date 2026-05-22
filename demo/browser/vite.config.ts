import { defineConfig } from 'vite';
import { resolve } from 'path';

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
		port: 8080,
		open: false,
	},
});
