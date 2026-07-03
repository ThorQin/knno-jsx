import { navigate, Navigate, Outlet } from '@knno/jsx-router';

export function NavCompDemo() {
	return (
		<>
			<h2>Navigate Component</h2>
			<div class="desc">
				<code>&lt;Navigate to="/path" replace /&gt;</code> creates an effect
				that navigates on render. Useful for redirects inside route elements.
			</div>
			<div class="verify">
				<strong>How to verify:</strong> Click the button below to navigate to a route
				that uses <code>&lt;Navigate&gt;</code>. It should immediately redirect.
			</div>
			<div class="demo-box">
				<p>The route <code>/navigate-comp/redirect</code> uses <code>&lt;Navigate&gt;</code>
				to redirect to <code>/navigate-comp</code> (replace mode).</p>
				<button class="primary" onClick={() => navigate('/navigate-comp/redirect')}>
					Go to /navigate-comp/redirect (auto-redirects back)
				</button>
			</div>
			<Outlet />
		</>
	);
}

export function RedirectDemo() {
	return <Navigate to="/navigate-comp" replace />;
}
