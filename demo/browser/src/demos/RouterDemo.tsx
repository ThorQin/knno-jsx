import { pathParams, searchParams } from '@knno/jsx-router';

export function RouterDemo() {
	return (
		<div>
			<p style={{ color: '#666', fontSize: '14px', marginBottom: '12px' }}>
				These links demonstrate nested routes via <code>children</code> in the route config. Navigate through <code>/users</code> → <code>/users/:id</code> → <code>/users/:id/posts/:slug</code>. Check the browser URL — it updates with each level.
			</p>

			<ul style={{ lineHeight: '2', padding: 0, listStyle: 'none' }}>
				<li><a href="#/users" style={{ color: '#0070f3', cursor: 'pointer' }}>/users — User list</a></li>
				<li><a href="#/users/42" style={{ color: '#0070f3', cursor: 'pointer' }}>/users/42 — User profile</a></li>
				<li><a href="#/users/99" style={{ color: '#0070f3', cursor: 'pointer' }}>/users/99 — User profile</a></li>
				<li><a href="#/users/42/posts/first-post" style={{ color: '#0070f3', cursor: 'pointer' }}>/users/42/posts/first-post — User post (3 levels deep)</a></li>
				<li><a href="#/users?tab=active&sort=asc" style={{ color: '#0070f3', cursor: 'pointer' }}>/users?tab=active&amp;sort=asc — Search params demo</a></li>
			</ul>

			<div style={{ marginTop: '12px', padding: '12px', background: '#f9f9f9', borderRadius: '6px', fontSize: '13px', fontFamily: 'monospace', lineHeight: '1.6' }}>
				<div>Route config: /users → /:id → /posts/:slug</div>
				<div style={{ marginTop: '8px', color: '#0070f3' }}>Search params: {() => JSON.stringify(searchParams())}</div>
			</div>
		</div>
	);
}
