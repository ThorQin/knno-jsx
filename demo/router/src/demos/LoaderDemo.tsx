import { isLoading, navigate, reload } from '@knno/jsx-router';
import type { RouteParams } from '@knno/jsx-router';

export function LoaderDemo({ data }: Record<string, unknown>) {
	return (
		<>
			<h2>Data Loader</h2>
			<div class="desc">
				Routes can specify a <code>loader</code> function that fetches data
				before rendering. The data is merged into the element's params.
			</div>
			<div class="demo-box">
				<h3>Loaded Data</h3>
				{data ? (
					<pre>{JSON.stringify(data, null, 2)}</pre>
				) : (
					<p>The loader hasn't completed yet — you should see a loading state above.</p>
				)}
			</div>
			<button onClick={() => reload()}>Reload (re-fetches data)</button>
			<div class="verify" style="margin-top:12px;">
				<strong>How to verify:</strong> On initial load, you briefly see "Loading data..."
				Then the data appears. Click reload to see the loading state again.
			</div>
		</>
	);
}

/** Fake loader: simulates a 1.5s API call. */
export function fakeLoader(params: RouteParams): Promise<Record<string, unknown>> {
	return new Promise(resolve => {
		setTimeout(() => {
			resolve({
				data: {
					user: 'Alice',
					items: [1, 2, 3],
					timestamp: Date.now(),
				},
			});
		}, 1500);
	});
}

export function LoadingPlaceholder() {
	return (
		<div class="demo-box">
			<div class="loading-bar" />
			<p>Loading data... (fake 1.5s delay)</p>
		</div>
	);
}

export function LoaderError() {
	return (
		<div class="demo-box" style="background:#fff0f0;border-color:#cc0000;">
			<p>❌ Failed to load data. Check console for details.</p>
		</div>
	);
}

export function LoadingBarDemo() {
	return (
		<>
			<h2>Global Loading Bar</h2>
			<div class="desc">
				<code>isLoading()</code> returns <code>true</code> when any route loader is pending.
				Use it in layouts to show a global loading indicator.
			</div>
			<div class="demo-box">
				{() => isLoading() ? <div class="loading-bar" /> : null}
				<p>Global loading status: <strong>{() => isLoading() ? '🔄 Loading...' : '✅ Idle'}</strong></p>
			</div>
			<button class="primary" onClick={() => navigate('/loader')}>
				Trigger loader (navigate to /loader)
			</button>
			<div class="verify">
				<strong>How to verify:</strong> Click the button — the loading bar appears and the
				status shows "Loading..." until the data arrives.
			</div>
		</>
	);
}
