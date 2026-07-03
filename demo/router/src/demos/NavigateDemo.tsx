import { navigate, push, replace, path, pathParams, searchParams } from '@knno/jsx-router';

export function NavigateDemo() {
	return (
		<>
			<h2>Programmatic Navigation</h2>
			<div class="desc">
				Use <code>navigate()</code>, <code>push()</code>, or <code>replace()</code>
				to navigate programmatically. <code>replace()</code> replaces the current history entry.
			</div>
			<div class="demo-box">
				<h3>Current State</h3>
				<pre>
path:        {() => path()}
pathParams:  {() => JSON.stringify(pathParams())}
searchParams:{() => JSON.stringify(searchParams())}
				</pre>
			</div>
			<h3>navigate()</h3>
			<button onClick={() => navigate('/navigate')}>/navigate (self)</button>
			<button onClick={() => navigate('/params/demo')}>/params/demo</button>
			<button onClick={() => navigate('/search?q=test')}>/search?q=test</button>

			<h3>push() vs replace()</h3>
			<button onClick={() => push('/nested/page-a')}>push → /nested/page-a</button>
			<button onClick={() => replace('/nested/page-b')}>replace → /nested/page-b</button>

			<div class="verify" style="margin-top:12px;">
				<strong>How to verify:</strong> Watch the path/pathParams/searchParams update reactively.
				Try browser back button after <code>push</code> vs <code>replace</code> —
				<code>replace</code> does not create a new history entry.
			</div>
		</>
	);
}
