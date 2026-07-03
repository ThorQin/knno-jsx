import { path } from '@knno/jsx-router';

export function BasicModes() {
	return (
		<>
			<h2>Basic Modes</h2>
			<div class="desc">
				The router supports hash mode (default) and history mode (HTML5 pushState).
				This demo runs in hash mode — notice the <code>#/basic</code> in the URL.
			</div>
			<div class="demo-box">
				<h3>Current Path</h3>
				<p><code>{() => path()}</code></p>
				<p>Click the sidebar links — the path updates reactively.</p>
			</div>
			<div class="verify">
				<strong>How to verify:</strong> The path above should change when you click sidebar links.
				The browser URL shows <code>#/...</code> (hash fragment).
			</div>
		</>
	);
}
