import { arraySignal, each, signal, type BaseProps } from '@knno/jsx';

type Item = { id: number; name: string };

export function KeyedSubscription(_props: BaseProps) {
	const [items, , editor] = arraySignal<Item>([
		{ id: 1, name: 'Alice' },
		{ id: 2, name: 'Bob' },
		{ id: 3, name: 'Charlie' },
	]);

	// selectedId 使用 keyed subscription
	const [selectedId, setSelectedId] = signal<number | null>(null);

	return (
		<>
			<h3>Keyed Subscriptions</h3>
			<p style={{ fontSize: '12px', color: '#666' }}>
				selectedId{'{{key: row.id}}'} uses keyed subscription for O(1) lookup.
			</p>

			<ul>
				{each(items, (row) => (
					<li
						style={{
							padding: '4px 8px',
							cursor: 'pointer',
							// 使用 keyed subscription：selectedId({ key: row.id })
							background: selectedId({ key: row.id }) === row.id ? '#e0e0ff' : 'transparent',
						}}
						onClick={() => {
							// 触发 keyed subscription：key 传新旧两个 id
							setSelectedId(selectedId.value === row.id ? null : row.id, { key: [selectedId.value, row.id] });
						}}
					>
						{row.name}
						<span style={{ fontSize: '12px', color: '#999', marginLeft: '8px' }}>id={row.id}</span>
					</li>
				))}
			</ul>

			<p>Selected: {() => selectedId() ?? 'none'}</p>
		</>
	);
}
