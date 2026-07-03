import { path, navigate } from '@knno/jsx-router';

export function WildcardDemo({ rest }: { rest: string }) {
	return (
		<>
			<h2>Wildcard</h2>
			<div class="desc">
				<code>*</code> captures all remaining path segments.
			</div>
			<div class="demo-box">
				<p>Current full path: <code>{() => path()}</code></p>
				<p>Captured wildcard value: <code>{() => rest}</code></p>
			</div>
			<button onClick={() => navigate('/wildcard/foo')}>/wildcard/foo</button>
			<button onClick={() => navigate('/wildcard/a/b/c')}>/wildcard/a/b/c</button>
			<button onClick={() => navigate('/wildcard/x/y/z/deep')}>/wildcard/x/y/z/deep</button>
			<div class="verify" style="margin-top:12px;">
				<strong>How to verify:</strong> The wildcard value captures everything after <code>/wildcard/</code>.
			</div>
		</>
	);
}
