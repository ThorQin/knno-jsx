import { ChildType, signal } from '@knno/jsx';
import { createContext } from '@knno/jsx';

const Theme = createContext('light');
const [rootTheme, setRootTheme] = signal('light');
const [innerTheme, setInnerTheme] = signal('dark');

function ThemedBox({ label, children }: { label: string; children?: ChildType }) {
	const t = Theme.use();
	return (
		<div style={() => ({
			margin: '8px 0', padding: '12px', borderRadius: '6px', border: '1px solid #ccc',
			color: t() === 'dark' ? '#eee' : '#333',
			background: t() === 'dark' ? '#444' : '#f9f9f9',
		})}>
			<p style={{ margin: 0, fontSize: '14px' }}>
				<strong>[{label}]</strong> theme = {t}
			</p>
			{children}
		</div>
	);
}

export function ReactiveContext() {
	return (
		<div>
			<p style={{ marginBottom: '8px' }}>Each Provider gets its own scope. Children render via render function:</p>

			<div style={{ marginBottom: '12px', display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
				<button
					onClick={() => setRootTheme('light')}
					style={() => ({ padding: '6px 14px', border: '1px solid #ccc', borderRadius: '4px', cursor: 'pointer', background: rootTheme() === 'light' ? '#0070f3' : '#eee', color: rootTheme() === 'light' ? '#fff' : '#333' })}
				>Root: Light</button>
				<button
					onClick={() => setRootTheme('dark')}
					style={() => ({ padding: '6px 14px', border: '1px solid #ccc', borderRadius: '4px', cursor: 'pointer', background: rootTheme() === 'dark' ? '#0070f3' : '#eee', color: rootTheme() === 'dark' ? '#fff' : '#333' })}
				>Root: Dark</button>
				<button
					onClick={() => setInnerTheme('light')}
					style={() => ({ padding: '6px 14px', border: '1px solid #ccc', borderRadius: '4px', cursor: 'pointer', background: innerTheme() === 'light' ? '#0070f3' : '#eee', color: innerTheme() === 'light' ? '#fff' : '#333' })}
				>Inner: Light</button>
				<button
					onClick={() => setInnerTheme('dark')}
					style={() => ({ padding: '6px 14px', border: '1px solid #ccc', borderRadius: '4px', cursor: 'pointer', background: innerTheme() === 'dark' ? '#0070f3' : '#eee', color: innerTheme() === 'dark' ? '#fff' : '#333' })}
				>Inner: Dark</button>
			</div>

			<div style={{ fontSize: '13px', color: '#666', marginBottom: '12px' }}>
				Inner scope overrides root. "Back to root" shows that the outer value is preserved.
			</div>

			<Theme.Provider value={rootTheme}>
			 {() => (
				<ThemedBox label="Root scope">
					<Theme.Provider value={innerTheme}>
					 {() => <ThemedBox label="Inner scope (overrides root)" />}
					</Theme.Provider>
					<ThemedBox label="Back to root scope" />
				</ThemedBox>
			 )}
			</Theme.Provider>
		</div>
	);
}
