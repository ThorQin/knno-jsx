import { signal, bind, BaseProps } from '@knno/jsx';

export function SignalText(_props: BaseProps) {
	const [count, setCount] = signal(0);
	const [name, setName] = signal('World');

	return (
		<>
			<h3>Counter</h3>
			<p>Count: {count}</p>
			<button onClick={() => setCount(count() + 1)}>+1</button>
			<button onClick={() => setCount(count() - 1)}>-1</button>
			<button onClick={() => setCount(0)}>Reset</button>

			<h3>Name Input</h3>
			<p>Hello, {name}!</p>
			<input
				type="text"
				value={name()}
				onInput={(e) => setName((e.target as HTMLInputElement).value)}
			/>

			<h3>Multiple Signals</h3>
			<p>{bind(() => `${count()} × ${name()} = ${count() * 10}`)}</p>
		</>
	);
}