import { navigate, path, Outlet } from '@knno/jsx-router';

const lazyCode = "element={() => import('./LazyDemo').then(m => m.LazyPage)}";

export function LazyDemo() {
	return (
		<>
			<h2>Lazy Loading</h2>
			<div class="desc">
				If a route's <code>element</code> returns a Promise (from <code>import()</code>),
				the router shows "Loading..." until the module resolves.
			</div>
			<div class="verify">
				<strong>How to verify:</strong> In RouterConfig, the lazy route is defined as
				<code>{lazyCode}</code>.
				Navigate to the lazy route below — you should briefly see "Loading..." before the content appears.
			</div>
			<div class="demo-box">
				<p>Current path: <code>{() => path()}</code></p>
				<button class="primary" onClick={() => navigate('/lazy/hello')}>
					Go to lazy route
				</button>
			</div>
			<Outlet />
		</>
	);
}

export function LazyPage({ msg }: { msg?: string }) {
	return (
		<div class="demo-box" style="border-color:#0066cc;">
			<h3>Lazy Loaded Page</h3>
			<p>This module was loaded asynchronously via dynamic import.</p>
			<p>Message: <strong>{msg ?? '(default)'}</strong></p>
			<button onClick={() => navigate('/lazy')}>Back</button>
		</div>
	);
}
