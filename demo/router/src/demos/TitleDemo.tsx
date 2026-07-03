export function TitleDemo() {
	return (
		<>
			<h2>Page Title</h2>
			<div class="desc">
				Routes with a <code>title</code> prop automatically set
				<code>document.title</code> when navigated to.
			</div>
			<div class="verify">
				<strong>How to verify:</strong> Check the browser tab title.
				It should show "Router Demo - Page Title".
				Navigate to other pages — the title changes back to the default.
			</div>
			<div class="demo-box">
				<p>Browser tab title: <code>{() => document.title}</code></p>
				<p>The sidebar links without a <code>title</code> prop don't change the title.</p>
			</div>
		</>
	);
}
