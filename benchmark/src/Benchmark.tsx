import { signal, signalArray, BaseProps } from '@knno/jsx';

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
	const rows = signalArray<RowData>([], (r) => r.id);
	const [selectedId, setSelectedId] = signal<number | null>(null);

	const run = () => {
		// Replace all rows atomically
		const newRows = buildRows(1000);
		// splice all existing, then push new
		rows.splice(0, rows.length(), ...newRows);
		setSelectedId(null);
	};

	const runLots = () => {
		const newRows = buildRows(10000);
		rows.splice(0, rows.length(), ...newRows);
		setSelectedId(null);
	};

	const add = () => {
		const newRows = buildRows(1000);
		rows.push(...newRows);
	};

	const update = () => {
		// Fine-grained: update every 10th row via `set`.
		// This only triggers re-render for those specific rows.
		const len = rows.length();
		for (let i = 0; i < len; i += 10) {
			const row = rows.at(i);
			rows.set(i, { ...row, label: row.label + ' !!!' });
		}
	};

	const swapRows = () => {
		if (rows.length() < 1000) return;
		const a = rows.at(1);
		const b = rows.at(998);
		rows.set(1, b);
		rows.set(998, a);
	};

	const clear = () => {
		rows.splice(0, rows.length());
		setSelectedId(null);
	};

	const select = (id: number) => {
		setSelectedId(id);
	};

	const deleteRow = (id: number) => {
		// Find the index of the row to delete via array snapshot
		const all = rows.get();
		const idx = all.findIndex((r) => r.id === id);
		if (idx >= 0) {
			rows.splice(idx, 1);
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
					{rows.map((row) => (
						<tr class={() => selectedId() === row().id ? 'selected' : ''}>
							<td class="label-cell" onClick={() => select(row().id)}>
								{() => row().label}
							</td>
							<td class="delete-cell" onClick={() => deleteRow(row().id)}>
								<span class="glyphicon-remove">&#x2715;</span>
							</td>
						</tr>
					))}
				</tbody>
			</table>
		</div>
	);
}
