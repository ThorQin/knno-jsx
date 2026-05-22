import { signal, bind, BaseProps } from '@knno/jsx';

export function ReactiveConditional(_props: BaseProps) {
	const [show, setShow] = signal(true);
	const [mode, setMode] = signal<'a' | 'b' | 'c'>('a');
	const [count, setCount] = signal(0);

	return (
		<>
			<h3>Boolean Toggle</h3>
			{bind(() =>
				show()
					? <p style={{ color: 'green' }}>Visible content</p>
					: <p style={{ color: 'red' }}>Hidden content (replaced)</p>,
			)}
			<button onClick={() => setShow(!show())}>Toggle Show/Hide</button>

			<h3>Three-way Switch</h3>
			{bind(() => {
				switch (mode()) {
					case 'a':
						return <p style={{ color: 'blue' }}>Mode A — Blue content</p>;
					case 'b':
						return <p style={{ color: 'green' }}>Mode B — Green content</p>;
					case 'c':
						return <p style={{ color: 'red' }}>Mode C — Red content</p>;
				}
			})}
			<button onClick={() => setMode('a')}>A</button>
			<button onClick={() => setMode('b')}>B</button>
			<button onClick={() => setMode('c')}>C</button>

			<h3>Threshold-based</h3>
			<p>Count: {count}</p>
			{bind(() =>
				count() >= 10
					? <p style={{ color: 'orange' }}>High count! ({count()})</p>
					: count() >= 5
						? <p style={{ color: 'blue' }}>Medium count ({count()})</p>
						: <p style={{ color: 'gray' }}>Low count ({count()})</p>,
			)}
			<button onClick={() => setCount(count() - 1)}>-1</button>
			<button onClick={() => setCount(count() + 1)}>+1</button>
		</>
	);
}