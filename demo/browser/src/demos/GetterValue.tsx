import { signal, type BaseProps } from '@knno/jsx';

export function GetterValue(_props: BaseProps) {
	const [count, setCount] = signal(0);
	const [name, setName] = signal('World');

	return (
		<>
			<h3>Side-Effect-Free Reads with .value</h3>
			<p style={{ fontSize: '12px', color: '#666' }}>
				getter.value returns the current value without creating a subscription.
				Use it in event handlers or outside reactive contexts.
			</p>

			<p>Count: {count}</p>
			<p>Name: {name}</p>
			<p style={{ fontSize: '12px', color: '#888' }}>
				{() => count.value > 5 ? 'Count > 5: clicking Conditional update will change name!' : 'Increase count to > 5 first'}
			</p>

			<div style={{ marginTop: '12px' }}>
				<button onClick={() => setCount(count() + 1)}>+1 (reactive)</button>
				<button onClick={() => {
					// .value 读取不会创建订阅
					alert(`Current count: ${count.value}, name: ${name.value}`);
				}}>
					Alert values (.value)
				</button>
				<button onClick={() => {
					// 在事件处理器中用 .value 读取
					if (count.value > 5) {
						setName('High counter!');
					} else {
						setName('World');
					}
				}}>
					Conditional update (.value)
				</button>
			</div>
		</>
	);
}
