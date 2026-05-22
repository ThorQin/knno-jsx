import { signal, bind, BaseProps } from '@knno/jsx';

export function SignalStyle(_props: BaseProps) {
	const [fontSize, setFontSize] = signal(16);
	const [color, setColor] = signal('#333');
	const [bgColor, setBgColor] = signal('#fff');
	const [borderRadius, setBorderRadius] = signal(0);

	return (
		<>
			<h3>Font Size</h3>
			<div style={bind(() => ({ fontSize: `${fontSize()}px` }))}>
				Text size: {bind(() => `${fontSize()}px`)} — {fontSize}
			</div>
			<button onClick={() => setFontSize(Math.max(8, fontSize() - 2))}>-</button>
			<button onClick={() => setFontSize(fontSize() + 2)}>+</button>

			<h3>Text Color</h3>
			<div style={bind(() => ({ color: color() }))}>
				Text color: {color} — {fontSize}
			</div>
			<button onClick={() => setColor('#e74c3c')}>Red</button>
			<button onClick={() => setColor('#2ecc71')}>Green</button>
			<button onClick={() => setColor('#3498db')}>Blue</button>

			<h3>Background Color</h3>
			<div style={bind(() => ({
				backgroundColor: bgColor(),
				padding: '8px',
				borderRadius: `${borderRadius()}px`
			}))}>
				Background: {bgColor}
			</div>
			<button onClick={() => setBgColor('#f1c40f')}>Yellow</button>
			<button onClick={() => setBgColor('#9b59b6')}>Purple</button>

			<h3>Border Radius</h3>
			<div style={bind(() => ({
				width: '60px',
				height: '60px',
				background: '#3498db',
				borderRadius: `${borderRadius()}px`
			}))} />
			<button onClick={() => setBorderRadius(Math.max(0, borderRadius() - 10))}>-</button>
			<button onClick={() => setBorderRadius(Math.min(60, borderRadius() + 10))}>+</button>
		</>
	);
}