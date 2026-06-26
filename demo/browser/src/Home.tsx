import { navItems } from './Demo';

export function Home() {
	return (
		<ul style={{
			listStyle: 'none',
			padding: 0,
			margin: 0,
			display: 'grid',
			gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
			gap: '8px',
		}}>
			{navItems.map((item) => (
				<li
					style={{ border: '1px solid #ddd', borderRadius: '6px', background: '#fafafa' }}
				>
					<a href={'#/demo/' + item.key} style={{ display: 'flex', flexDirection: 'column', gap: '4px', padding: '12px 16px', textDecoration: 'none', color: 'inherit' }}>
						<span style={{ fontWeight: 600, fontSize: '15px' }}>{item.title}</span>
						<span style={{ fontSize: '12px', color: '#888' }}>{item.desc}</span>
					</a>
				</li>
			))}
		</ul>
	);
}
