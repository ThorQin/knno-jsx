export function UserPost({ id, slug }: { id: string; slug: string }) {
	return (
		<div style={{ border: '1px solid #e0e0e0', borderRadius: '8px', padding: '20px', background: '#fff' }}>
			<h2 style={{ margin: '0 0 12px 0' }}>Post: {slug}</h2>
			<p>By user <strong>{id}</strong></p>
			<p>Content of <strong>{slug}</strong>.</p>
			<p><a href={'#/users/' + id} style={{ color: '#0070f3', cursor: 'pointer' }}>← Back to user</a></p>
		</div>
	);
}
