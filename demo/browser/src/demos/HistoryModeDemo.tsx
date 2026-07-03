import { signal, effect } from '@knno/jsx';

const linkStyle = { color: '#0070f3', cursor: 'pointer', marginRight: '16px', userSelect: 'none' as const };
const activeLinkStyle = { ...linkStyle, fontWeight: 'bold' as const, textDecoration: 'underline' as const };

const pages: Record<string, { title: string; body: string; bg: string }> = {
	'/': { title: 'Home', body: 'Welcome! This demonstrates history mode routing.', bg: '#f0fdf4' },
	'/about': { title: 'About', body: 'HTML5 History API routing with pushState.', bg: '#f0f4ff' },
	'/contact': { title: 'Contact', body: 'Contact form would go here (just a demo).', bg: '#fff4f0' },
};

export function HistoryModeDemo() {
	const [currentPath, setCurrentPath] = signal(window.location.pathname);

	const navigate = (to: string, replace = false) => {
		if (replace) history.replaceState(null, '', to);
		else history.pushState(null, '', to);
		setCurrentPath(to);
	};

	effect(() => {
		const onPop = () => setCurrentPath(window.location.pathname);
		addEventListener('popstate', onPop);
		return () => removeEventListener('popstate', onPop);
	});

	const page = () => {
		const p = currentPath();
		return pages[p] ?? { title: '404', body: 'Page not found.', bg: '#fef2f2' };
	};

	return (
		<div>
			<h3>History Mode Demo</h3>
			<p style={{ fontSize: '14px', color: '#666', marginBottom: '8px' }}>
				This demo uses plain signals + the History API ({'pushState'}, {'popstate'}) — no router.
				Click the links — the URL pathname changes.
			</p>

			<div style={{ marginBottom: '16px', fontSize: '13px', fontFamily: 'monospace', color: '#999' }}>
				Current path: {() => <span style={{ color: '#0070f3' }}>{currentPath()}</span>}
			</div>

			<nav style={{ marginBottom: '12px', padding: '12px', background: '#fafafa', borderRadius: '6px' }}>
				<a href="#" onClick={(e) => { e.preventDefault(); navigate('/'); }}
					style={() => currentPath() === '/' ? activeLinkStyle : linkStyle}>Home</a>
				<a href="#" onClick={(e) => { e.preventDefault(); navigate('/about'); }}
					style={() => currentPath() === '/about' ? activeLinkStyle : linkStyle}>About</a>
				<a href="#" onClick={(e) => { e.preventDefault(); navigate('/contact', true); }}
					style={() => currentPath() === '/contact' ? activeLinkStyle : linkStyle}>Contact (replace)</a>
			</nav>

			<div>{() => {
				const p = page();
				return (
					<div style={{ padding: '16px', background: p.bg, borderRadius: '6px' }}>
						<h4 style={{ margin: '0 0 8px' }}>{p.title}</h4>
						<p style={{ margin: 0, color: '#666' }}>{p.body}</p>
					</div>
				);
			}}</div>

			<div style={{ marginTop: '16px', padding: '12px', background: '#fffbe6', borderRadius: '6px', fontSize: '13px', lineHeight: '1.6' }}>
				<strong>Note:</strong> "Contact (replace)" uses <code>replaceState</code> — try Home → About → Contact,
				then browser back button.
			</div>
		</div>
	);
}
