import { signal, signalArray, BaseProps } from '@knno/jsx';

export function ReactiveList(_props: BaseProps) {
	const items = signalArray<string>(['Apple', 'Banana', 'Cherry']);
	const [newItem, setNewItem] = signal('');
	let inputRef: HTMLInputElement | null = null;

	const addItem = () => {
		const name = newItem().trim();
		if (!name) return;
		items.push(name);
		setNewItem('');
		inputRef?.focus();
	};

	const removeItem = (index: number) => {
		items.splice(index, 1);
	};

	const updateFirst = () => {
		if (items.length() > 0) {
			items.set(0, items.at(0) + ' (updated)');
		}
	};

	return (
		<>
			<h3>Fine-Grained Dynamic List</h3>
			<p>Items count: {() => items.length()}</p>

			<ul>
				{items.map((item, index) => (
					<li>
						<span style={{ fontWeight: 'bold' }}>{item}</span>
						{' '}
						<button onClick={() => removeItem(index())} style={{ fontSize: '12px' }}>
							✕
						</button>
					</li>
				))}
			</ul>

			<h3>Add Item</h3>
			<input
				ref={(el) => { inputRef = el; }}
				type="text"
				value={newItem}
				onInput={(e) => setNewItem((e.target as HTMLInputElement).value)}
				onKeyDown={(e) => { if (e.key === 'Enter') addItem(); }}
				placeholder="Type item name and click Add"
			/>
			<button onClick={addItem}>Add</button>

			<h3>Fine-Grained Update</h3>
			<button onClick={updateFirst}>Update first item</button>
			<span style={{ fontSize: '12px', color: '#666', marginLeft: '8px' }}>
				Only that row re-renders — others stay untouched
			</span>

			<h3>Clear</h3>
			<button onClick={() => items.splice(0, items.length())}>Clear</button>
		</>
	);
}