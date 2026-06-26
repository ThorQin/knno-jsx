import { Outlet } from '@knno/jsx-router';

export function UsersLayout() {
	return (
		<div style={{ display: 'grid', gridTemplateColumns: '200px 1fr', gap: '20px' }}>
			<div style={{ borderRight: '1px solid #eee', paddingRight: '16px' }}>
				<h3 style={{ margin: '0 0 12px 0', fontSize: '16px' }}>Users</h3>
				<ul style={{ listStyle: 'none', padding: 0, lineHeight: '2' }}>
					<li><a href="#/users/42" style={{ color: '#0070f3', cursor: 'pointer' }}>Alice (42)</a></li>
					<li><a href="#/users/99" style={{ color: '#0070f3', cursor: 'pointer' }}>Bob (99)</a></li>
				</ul>
				<div style={{ marginTop: '24px', fontSize: '13px', lineHeight: '1.8' }}>
					<p><a href="#/demo/router" style={{ color: '#0070f3', cursor: 'pointer' }}>← Router Demo</a></p>
					<p><a href="#/" style={{ color: '#999', cursor: 'pointer' }}>← Home</a></p>
				</div>
			</div>
			<div>
				<Outlet><p style={{ color: '#999' }}>Select a user from the sidebar.</p></Outlet>
			</div>
		</div>
	);
}
