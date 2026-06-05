import { arraySignal, each, signal, type BaseProps } from '@knno/jsx';

export function EditorInsert(_props: BaseProps) {
	const [items, , editor] = arraySignal(['A', 'B', 'C', 'D', 'E']);
	const [insertIdx, setInsertIdx] = signal(0);

	return (
		<>
			<h3>Insert Operations</h3>
			<p style={{ fontSize: '12px', color: '#666' }}>
				editor.insert(index, ...items) inserts elements at the specified position.
			</p>

			<ul>
				{each(items, (item, _computed, index) => (
					<li>
						{item}
						<button onClick={() => editor.remove(index())} style={{ marginLeft: '8px', fontSize: '12px' }}>✕</button>
					</li>
				))}
			</ul>

			<div style={{ marginTop: '12px' }}>
				<input
					type="number"
					min="0"
					max={() => items().length}
					prop:value={insertIdx}
					onInput={(e) => setInsertIdx(Number((e.target as HTMLInputElement).value))}
					style={{ width: '60px' }}
				/>
				<button onClick={() => editor.insert(insertIdx.value, 'New')}>Insert Single</button>
				<button onClick={() => editor.insert(insertIdx.value, 'X', 'Y', 'Z')}>Insert 3 at once</button>
			</div>
		</>
	);
}
