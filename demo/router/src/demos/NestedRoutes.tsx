import { Outlet, navigate } from '@knno/jsx-router';

export function NestedLayout() {
	return (
		<>
			<h2>Nested Routes</h2>
			<div class="desc">
				Parent routes render child routes via <code>&lt;Outlet /&gt;</code>.
				Navigate between sub-pages below.
			</div>
			<button class="primary" onClick={() => navigate('/nested/page-a')}>Page A</button>
			<button class="primary" onClick={() => navigate('/nested/page-b')}>Page B</button>
			<div class="demo-box" style="margin-top:12px;border-color:#0066cc;">
				<Outlet><p>Select a page above</p></Outlet>
			</div>
			<div class="verify">
				<strong>How to verify:</strong> Click Page A / Page B — the content inside the blue box changes.
			</div>
		</>
	);
}

export function NestedPageA() {
	return <p>This is <strong>Page A</strong> — rendered inside the parent's Outlet.</p>;
}

export function NestedPageB() {
	return <p>This is <strong>Page B</strong> — a different child route.</p>;
}
