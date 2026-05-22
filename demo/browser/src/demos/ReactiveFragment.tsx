import { signal, bind, Fragment, BaseProps } from '@knno/jsx';

export function ReactiveFragment(_props: BaseProps) {
	const [mode, setMode] = signal<'simple' | 'medium' | 'complex'>('simple');

	return (
		<>
			<h3>Fragment Conditional Branches</h3>
			<p>Current mode: {bind(() => mode())}</p>
			<p style={{ fontSize: '12px', color: '#666' }}>
				Fragment allows returning multiple children without adding extra DOM wrapper nodes.
			</p>

			<div style={{ border: '1px dashed #999', padding: '10px', marginBottom: '10px' }}>
				<p style={{ fontSize: '12px', color: '#999' }}>← This container shows the fragment output directly</p>
				{bind(() => {
					switch (mode()) {
						case 'simple':
							return (
								<>
									<p>Simple mode — 1 child</p>
								</>
							);
						case 'medium':
							return (
								<>
									<p>Medium mode — 2 children</p>
									<p>Second paragraph (no wrapper div needed!)</p>
								</>
							);
						case 'complex':
							return (
								<>
									<p>Complex mode — 4 children</p>
									<ul>
										<li>Item A</li>
										<li>Item B</li>
									</ul>
								</>
							);
					}
				})}
			</div>

			<p style={{ fontSize: '12px', color: '#666' }}>
				Notice: No extra &lt;div&gt; or &lt;span&gt; wrapper is added around the fragment children.
			</p>

			<div style={{ marginTop: '10px' }}>
				<button onClick={() => setMode('simple')}>Simple</button>
				<button onClick={() => setMode('medium')}>Medium</button>
				<button onClick={() => setMode('complex')}>Complex</button>
			</div>
		</>
	);
}