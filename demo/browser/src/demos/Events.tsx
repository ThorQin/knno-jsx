import { signal, bind, BaseProps } from '@knno/jsx';

export function Events(_props: BaseProps) {
	const [clickCount, setClickCount] = signal(0);
	const [inputVal, setInputVal] = signal('');
	const [mousePos, setMousePos] = signal({ x: 0, y: 0 });

	return (
		<>
			<h3>Click Event</h3>
			<p>Click count: {clickCount}</p>
			<button onClick={() => setClickCount(clickCount() + 1)}>Click me</button>

			<h3>Double Click</h3>
			<button onDblClick={() => setClickCount(0)}>Double click to reset</button>

			<h3>Input Event</h3>
			<p>Value: {bind(() => inputVal())}</p>
			<input
				type="text"
				value={inputVal}
				onInput={(e) => setInputVal((e.target as HTMLInputElement).value)}
			/>

			<h3>Mouse Move (capture area)</h3>
			<p>Position: ({bind(() => mousePos().x)}, {bind(() => mousePos().y)})</p>
			<div
				style={{
					width: '200px',
					height: '100px',
					border: '1px solid #ccc',
					borderRadius: '4px',
					lineHeight: '100px',
					textAlign: 'center',
					cursor: 'crosshair',
				}}
				onMouseMove={(e) => setMousePos({ x: e.offsetX, y: e.offsetY })}
			>
				Move mouse here
			</div>

			<h3>Key Events (Escape to clear)</h3>
			<input
				type="text"
				placeholder="Type something..."
				onKeyDown={(e) => {
					if (e.key === 'Escape') {
						(e.target as HTMLInputElement).value = '';
					}
				}}
			/>

			<h3>Focus/Blur (capture)</h3>
			<input
				type="text"
				placeholder="Focus/blur capture..."
				onFocusCapture={() => console.log('focus captured')}
				onBlurCapture={() => console.log('blur captured')}
			/>
		</>
	);
}
