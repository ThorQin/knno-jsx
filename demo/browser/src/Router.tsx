import type { ChildType } from '@knno/jsx';
import { Router, Route, Outlet } from '@knno/jsx-router';
import type { RouteParams } from '@knno/jsx-router';
import { Home } from './Home';
import { DemoPage } from './Demo';
import { UsersLayout } from './Users';
import { UserProfile } from './users/Profile';
import { UserPost } from './users/Post';

function AppLayout(child: unknown) {
	return (
		<div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', maxWidth: '900px', margin: '0 auto', padding: '20px' }}>
			<a href="#/" style={{ textDecoration: 'none', color: 'inherit' }}>
				<div style={{ borderBottom: '2px solid #333', paddingBottom: '12px', marginBottom: '20px' }}>
					<h1 style={{ fontSize: '24px', margin: '0 0 4px 0' }}>@knno/jsx Demo</h1>
					<p style={{ fontSize: '14px', color: '#666', margin: 0 }}>Lightweight JSX runtime — no virtual DOM, direct DOM manipulation</p>
				</div>
			</a>
			{child as ChildType}
		</div>
	);
}

/** Posts list or child post. */
function UserPosts({ id }: { id: string }) {
	return (
		<Outlet>
			<div>
				<h2>Posts by user {id}</h2>
				<p><a href={'#/users/' + id + '/posts/first-post'} style={{ color: '#0070f3', cursor: 'pointer' }}>First post</a></p>
				<p><a href={'#/users/' + id} style={{ color: '#0070f3', cursor: 'pointer' }}>← Back to user</a></p>
			</div>
		</Outlet>
	);
}

export function AppRouter() {
	return (
		<Router layout={AppLayout}>
			<Route path="/" element={() => <Home />} />
			<Route path="/demo/:demoKey" element={({ demoKey }: RouteParams) => <DemoPage demoKey={demoKey} />} />
			<Route path="/users" element={() => <UsersLayout />}>
				<Route path="/:id" element={({ id }: RouteParams) => <UserProfile id={id} />} enterClass="fade-in" leaveClass="fade-out">
					<Route path="/posts" element={(p: RouteParams) => <UserPosts id={p.id} />}>
						<Route path="/:slug" element={({ id, slug }: RouteParams) => <UserPost id={id} slug={slug} />} />
					</Route>
				</Route>
			</Route>
		</Router>
	);
}
