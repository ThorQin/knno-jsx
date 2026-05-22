import { unsafe, signal, bind, BaseProps } from '@knno/jsx';

export function UnsafeHtml(_props: BaseProps) {
	const [html, setHtml] = signal('<span style="color: red;">Hello <b>bold</b> world!</span>');

	return (
		<>
			<h3>Static Unsafe HTML</h3>
			<div>
				{unsafe('<p style="color: blue;">This is unsafe HTML content.</p>')}
			</div>

			<h3>Complex Unsafe HTML</h3>
			<div>
				{unsafe(`
					<style>
						.unsafe-table { border-collapse: collapse; width: 100%; }
						.unsafe-table th, .unsafe-table td { border: 1px solid #ddd; padding: 8px; text-align: left; }
						.unsafe-table th { background: #f2f2f2; }
					</style>
					<table class="unsafe-table">
						<tr><th>Name</th><th>Age</th></tr>
						<tr><td>Alice</td><td>30</td></tr>
						<tr><td>Bob</td><td>25</td></tr>
					</table>
				`)}
			</div>

			<h3>Dynamic Unsafe HTML</h3>
			<div>
				{bind(() => unsafe(html()))}
			</div>
			<textarea
				value={html}
				onInput={(e) => setHtml((e.target as HTMLTextAreaElement).value)}
				style={{ width: '100%', height: '60px', fontFamily: 'monospace' }}
			/>
		</>
	);
}
