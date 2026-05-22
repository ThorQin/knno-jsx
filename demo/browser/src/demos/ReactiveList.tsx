import { signal, bind, BaseProps } from '@knno/jsx';

export function ReactiveList(_props: BaseProps) {
	const [items, setItems] = signal<string[]>(['Apple', 'Banana', 'Cherry']);
	const [newItem, setNewItem] = signal('');
	let inputRef: HTMLInputElement | null = null;

	const addItem = () => {
		const name = newItem().trim();
		if (!name) return;
		setItems([...items(), name]);
		setNewItem('');
		inputRef?.focus();
	};

	const removeItem = (index: number) => {
		setItems(items().filter((_, i) => i !== index));
	};

	return (
		<>
			<h3>Dynamic List</h3>
			<p>Items count: {bind(() => items().length)}</p>

			<ul>
				{bind(() => items().map((item, index) => (
					<li key={String(index)}>
						{item}
						{' '}
						<button onClick={() => removeItem(index)} style={{ fontSize: '12px' }}>
							✕
						</button>
					</li>
				)))}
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
			<p style={{ fontSize: '12px', color: '#666' }}>
				{bind(() => items().length === 0 ? 'List is empty. Add some items!' : '')}
			</p>

			<h3>Clear All</h3>
			<button onClick={() => setItems([])}>Clear</button>
		</>
	);
}
