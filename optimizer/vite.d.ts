declare module '@knno/jsx-optimizer/vite' {
	export function optimizer(options?: {
		runtimeModule?: string;
		sourcemap?: boolean;
	}): {
		name: string;
		enforce: 'pre';
		transform(source: string, id: string): { code: string; map?: string } | null;
	};
}
