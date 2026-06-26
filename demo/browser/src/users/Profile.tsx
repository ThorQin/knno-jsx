import { Outlet } from '@knno/jsx-router';

export function UserProfile({ id }: { id: string }) {
	return (
		<div>
			<div style={{ border: '1px solid #e0e0e0', borderRadius: '8px', padding: '20px', background: '#fff' }}>
				<h2 style={{ margin: '0 0 12px 0' }}>User: {id}</h2>
				<p>Profile of user <strong>{id}</strong>.</p>
				<p><a href={'#/users/' + id + '/posts'} style={{ color: '#0070f3', cursor: 'pointer' }}>View posts</a></p>
			</div>
			<Outlet />
		</div>
	);

}
