import { arraySignal, each, signal, type BaseProps } from '@knno/jsx';

type Item = { name: string; age: number };

export function ComputedField(_props: BaseProps) {
	const [items, , editor] = arraySignal<Item>([
		{ name: 'Alice', age: 25 },
		{ name: 'Bob', age: 30 },
		{ name: 'Charlie', age: 35 },
	]);

	return (
		<>
			<h3>Field-Level Subscriptions with computed()</h3>
			<p style={{ fontSize: '12px', color: '#666' }}>
				computed(key, getter) subscribes to a specific field. Only that field's DOM updates when changed.
			</p>

			<ul>
				{each(items, (item, computed, index) => (
					<li style={{ marginBottom: '4px' }}>
						{/* 只订阅 name 字段，修改 age 时不会更新这里 */}
						<span style={{ fontWeight: 'bold' }}>{computed('name', () => item.name)}</span>
						{' — '}
						{/* 只订阅 age 字段，修改 name 时不会更新这里 */}
						<span>Age: {computed('age', () => item.age)}</span>
						{' '}
						<button onClick={() => editor.update(index(), (r) => { r.age++; }, 'age')}>+Age</button>
						<button onClick={() => editor.update(index(), (r) => { r.name += '!'; }, 'name')}>+Name</button>
					</li>
				))}
			</ul>

			<h3>Batch Field Update</h3>
			<button onClick={() => {
				const list = items();
				const indices = [];
				for (let i = 0; i < list.length; i++) indices.push(i);
				editor.update(indices, (r) => { r.age += 10; }, 'age');
			}}>All +10 Age (batch)</button>
		</>
	);
}
