import { signal, bind, BaseProps } from '@knno/jsx';

export function FineGrainedEffect(_props: BaseProps) {
	const [count, setCount] = signal(0);
	const [color, setColor] = signal('#333');
	const [fontSize, setFontSize] = signal(16);
	const [bgColor, setBgColor] = signal('#f0f0f0');
	const [visible, setVisible] = signal(true);

	return (
		<>
			<h3>Fine-Grained Bind Usage</h3>
			<p>Each attribute uses its own bind for minimal re-render:</p>

		<div
			style={bind(() => ({
				color: color(),
				fontSize: `${fontSize()}px`,
				backgroundColor: bgColor(),
				padding: '10px',
				display: visible() ? 'block' : 'none',
			}))}
			class={bind(() => `box ${visible() ? 'visible' : 'hidden'}`)}
		>
			{bind(() => `Count: ${count()}`)}
		</div>

			<h3>Controls</h3>
			<button onClick={() => setCount(count() + 1)}>+1</button>
			<button onClick={() => setCount(count() - 1)}>-1</button>
			<button onClick={() => setColor('#e74c3c')}>Red</button>
			<button onClick={() => setColor('#2ecc71')}>Green</button>
			<button onClick={() => setFontSize(fontSize() + 2)}>Font+</button>
			<button onClick={() => setFontSize(fontSize() - 2)}>Font-</button>
			<button onClick={() => setBgColor('#ffffcc')}>Yellow BG</button>
			<button onClick={() => setBgColor('#f0f0f0')}>Default BG</button>
			<button onClick={() => setVisible(!visible())}>
				{bind(() => visible() ? 'Hide' : 'Show')}
			</button>

			<h3>Coarse vs Fine Grained</h3>
			<div style={{ border: '1px solid #ccc', padding: '10px', marginBottom: '10px' }}>
				<h4>Coarse (whole element re-render):</h4>
				{bind(() =>
					<div style={{ color: color() }}>
						Count: {count()}
					</div>,
				)}
			</div>
			<div style={{ border: '1px solid #ccc', padding: '10px' }}>
				<h4>Fine (each attribute independent):</h4>
				<div
					style={bind(() => ({ color: color() }))}
					class={bind(() => count() > 5 ? 'high' : 'low')}
				>
					{bind(() => `Count: ${count()}`)}
				</div>
			</div>
		</>
	);
}