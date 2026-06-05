export function optimizer(options?: {
	runtimeModule?: string;
	sourcemap?: boolean;
}): {
	name: string;
	transform(code: string, id: string): { code: string; map?: string } | null;
};
