import { searchParams, navigate } from '@knno/jsx-router';

export function SearchParamsDemo() {
	return (
		<>
			<h2>Search Params</h2>
			<div class="desc">
				Query string parameters are accessible via <code>searchParams()</code>.
				They are reactive — changes trigger re-render.
			</div>
			<div class="demo-box">
				<p>Current search params:</p>
				<pre>{() => JSON.stringify(searchParams(), null, 2)}</pre>
			</div>
			<button onClick={() => navigate('/search?page=1&sort=name')}>page=1, sort=name</button>
			<button onClick={() => navigate('/search?page=2&sort=date&filter=active')}>3 params</button>
			<button onClick={() => navigate('/search')}>No params</button>
			<div class="verify" style="margin-top:12px;">
				<strong>How to verify:</strong> Click each button — the JSON output updates with the new query string.
			</div>
		</>
	);
}
