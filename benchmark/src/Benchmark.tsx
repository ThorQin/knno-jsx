import { arraySignal, each, signal, type BaseProps } from '@knno/jsx';

interface RowData {
	id: number;
	label: string;
}

let nextId = 1;

function buildRows(count: number): RowData[] {
	const adjectives = ['pretty', 'large', 'big', 'small', 'tall', 'short', 'long', 'huge', 'tiny'];
	const colors = ['red', 'blue', 'green', 'pink', 'brown', 'purple', 'cyan', 'teal', 'azure'];
	const nouns = ['house', 'car', 'tree', 'bird', 'boat', 'dog', 'cat', 'fish', 'book'];

	const rows: RowData[] = [];
	for (let i = 0; i < count; i++) {
		const adj = adjectives[Math.floor(Math.random() * adjectives.length)];
		const color = colors[Math.floor(Math.random() * colors.length)];
		const noun = nouns[Math.floor(Math.random() * nouns.length)];
		rows.push({
			id: nextId++,
			label: `${adj} ${color} ${noun}`,
		});
	}
	return rows;
}

export function Benchmark(_props: BaseProps) {
	const [rows, setRows, editor] = arraySignal<RowData>([]);
	const [selectedId, setSelectedId] = signal<number | null>(null);

	const run = () => {
		const newRows = buildRows(1000);
		setRows(newRows);
		setSelectedId(null);
	};

	const runLots = () => {
		const newRows = buildRows(10000);
		setRows(newRows);
		setSelectedId(null);
	};

	const add = () => {
		for (const row of buildRows(1000)) {
			editor.push(row);
		}
	};

	const update = () => {
		const len = rows().length;
		for (let i = 0; i < len; i += 10) {
			editor.setField(i, 'label', (item) => {
				item.label += ' !!!';
			});
		}
	};

	const swapRows = () => {
		const list = rows();
		if (list.length < 1000) return;
		const a = list[1];
		const b = list[998];
		editor.update(1, b);
		editor.update(998, a);
	};

	const clear = () => {
		setRows([]);
		setSelectedId(null);
	};

	const select = (id: number) => {
		setSelectedId(id, { changed: id });
	};

	const deleteRow = (id: number) => {
		const list = rows();
		const idx = list.findIndex((r) => r.id === id);
		if (idx >= 0) {
			editor.remove(idx);
		}
		if (selectedId() === id) {
			setSelectedId(null);
		}
	};

	return (
		<div class="container">
			<div class="jumbotron">
				<h1>@knno/jsx Benchmark</h1>
				<p>A lightweight JSX runtime without virtual DOM</p>
			</div>

			<div class="btn-group">
				<button class="btn" onClick={run}>
					Create 1,000 rows
				</button>
				<button class="btn" onClick={runLots}>
					Create 10,000 rows
				</button>
				<button class="btn" onClick={add}>
					Append 1,000 rows
				</button>
				<button class="btn" onClick={update}>
					Update every 10th row
				</button>
				<button class="btn" onClick={swapRows}>
					Swap rows
				</button>
				<button class="btn" onClick={clear}>
					Clear
				</button>
				<button class="btn" onClick={() => {
					const id = selectedId();
					if (id !== null) {
						deleteRow(id);
					}
				}}>
					Delete
				</button>
			</div>

			<table class="table">
				<thead>
					<tr>
						<th>Label</th>
						<th></th>
					</tr>
				</thead>
				<tbody>
					{each(rows, (row, field) => (
						<tr class={() => {
							selectedId({ key: String(row.id) });
							return selectedId() === row.id ? 'selected' : '';
						}}>
							<td class="label-cell" onClick={() => select(row.id)}>
								{field('label', () => row.label)}
							</td>
							<td class="delete-cell" onClick={() => deleteRow(row.id)}>
								<span class="glyphicon-remove">&#x2715;</span>
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
