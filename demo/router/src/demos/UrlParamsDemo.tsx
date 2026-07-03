import { navigate } from '@knno/jsx-router';

export function UrlParamsDemo({ id }: { id: string }) {
	return (
		<>
			<h2>URL Params</h2>
			<div class="desc">
				Dynamic segments like <code>/:id</code> are captured as route params.
				The matched value is passed to the element function.
			</div>
			<div class="demo-box">
				<p>Param <code>id</code> = <strong>{() => id}</strong></p>
			</div>
			<button onClick={() => navigate('/params/hello')}>/params/hello</button>
			<button onClick={() => navigate('/params/world')}>/params/world</button>
			<button onClick={() => navigate('/params/42')}>/params/42</button>
			<div class="verify" style="margin-top:12px;">
				<strong>How to verify:</strong> Click each button — the <code>id</code> value changes.
			</div>
		</>
	);
}
