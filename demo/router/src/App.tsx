import { Router, Route, Outlet, breadcrumbs, navigate } from '@knno/jsx-router';
import type { GuardFn } from '@knno/jsx-router';
import { Sidebar } from './Sidebar';
import { createRoutes } from './RouterConfig';
import { isLoggedIn, addNavLogEntry } from './demos/Guards';

const beforeEachGuard: GuardFn = (to, from) => {
	// Log all navigation
	addNavLogEntry(to);
};

const afterEachGuard: GuardFn = (to, from) => {
	// afterEach is also called; we already log in beforeEach
};

function BreadcrumbBar() {
	return () => {
		const items = breadcrumbs();
		if (items.length === 0) return null;
		return (
			<div style="padding: 0 0 12px 0; font-size: 13px; color: #888; border-bottom: 1px solid #eee; margin-bottom: 16px;">
				{items.map((item, i) => (
					<>
						{i > 0 && <span style="margin: 0 6px; color: #ccc;">/</span>}
						{i < items.length - 1 ? (
							<a href="#" onClick={(e: Event) => { e.preventDefault(); navigate(item.path); }}
								style="color: #0066cc; text-decoration: none;"
							>{item.label}</a>
						) : (
							<span style="color: #333;">{item.label}</span>
						)}
					</>
				))}
			</div>
		);
	};
}

export function App() {
	return (
		<Router mode="hash"
			beforeEach={beforeEachGuard}
			afterEach={afterEachGuard}
			layout={(child) => (
				<>
					<Sidebar />
					<main>
						<BreadcrumbBar />
						{child}
					</main>
				</>
			)}>
			{createRoutes()}
		</Router>
	);
}
