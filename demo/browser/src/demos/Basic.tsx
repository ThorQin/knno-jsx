import { Fragment, BaseProps } from '@knno/jsx';

export function Basic(_props: BaseProps) {
	return (
		<>
			<h3>Elements</h3>
			<div>
				<p>This is a paragraph inside a div.</p>
				<span>Inline span text</span>
				<br />
				<a href="#">Link (does nothing)</a>
			</div>

			<h3>Text Nodes</h3>
			<div>
				Plain text content
				{'Special chars: > - < - &'}
				{123}
				{true && 'conditional text'}
				{false && 'hidden text'}
			</div>

			<h3>Fragments</h3>
			<>
				<p>First fragment child</p>
				<p>Second fragment child</p>
			</>

			<h3>Nested Structure</h3>
			<ul>
				<li>Item 1</li>
				<li>
					Item 2
					<ol>
						<li>Nested 1</li>
						<li>Nested 2</li>
					</ol>
				</li>
				<li>Item 3</li>
			</ul>

			<h3>Self-closing Elements</h3>
			<div>
				Line 1<br />
				Line 2
				<hr />
				<img src="data:image/svg+xml,<svg xmlns='http://www.w3.org/2000/svg' width='20' height='20'><rect width='20' height='20' fill='red'/></svg>" alt="tiny red square" />
			</div>
		</>
	);
}
