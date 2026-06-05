export function optimizer(options?: {
	runtimeModule?: string;
	sourcemap?: boolean;
}): {
	name: string;
	setup(build: {
		onLoad(filter: { filter: RegExp }, callback: (args: { path: string; pluginData?: string }) => Promise<{ contents: string; loader: string } | null>): void;
	}): void;
};
