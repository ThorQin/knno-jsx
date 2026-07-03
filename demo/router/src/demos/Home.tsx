import { Outlet, navigate } from '@knno/jsx-router';

export function Home() {
	return (
		<>
			<h2>@knno/jsx-router Demo</h2>
			<div class="desc">
				A reactive hash-based router for @knno/jsx with fine-grained updates.
				Select a feature from the sidebar to see it in action.
			</div>
			<div class="demo-box">
				<h3>Features</h3>
				<ul>
					<li>Hash &amp; History mode</li>
					<li>Nested routes with &lt;Outlet&gt;</li>
					<li>URL params, wildcard, search params</li>
					<li>Programmatic navigation</li>
					<li>Navigation guards (beforeEach, afterEach, beforeEnter)</li>
					<li>KeepAlive (buffered) — DOM caching</li>
					<li>CSS transitions on route change</li>
					<li>Data loader with loading/error states</li>
					<li>Global loading bar</li>
					<li>Scroll restoration</li>
					<li>Page title management</li>
					<li>Lazy loading</li>
					<li>Navigate component</li>
				</ul>
			</div>
			<p>Start by clicking a link on the left.</p>
		</>
	);
}
