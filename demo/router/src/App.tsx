import { Router, Route, Outlet } from '@knno/jsx-router';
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

export function App() {
	return (
		<Router mode="hash"
			beforeEach={beforeEachGuard}
			afterEach={afterEachGuard}
			layout={(child) => (
				<>
					<Sidebar />
					<main>{child}</main>
				</>
			)}>
			{createRoutes()}
		</Router>
	);
}
