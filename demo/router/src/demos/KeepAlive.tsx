import { Outlet, navigate } from '@knno/jsx-router';
import { signal } from '@knno/jsx';

export function KeepAliveLayout() {
	return (
		<>
			<h2>KeepAlive</h2>
			<div class="desc">
				Routes marked <code>keepAlive</code> cache their DOM in memory.
				When navigating away and back, the DOM is restored — no re-render.
			</div>
			<div class="verify">
				<strong>How to verify:</strong> Increment a counter below, then navigate to the other page,
				then come back. The counter should still show the previous value — the DOM was cached.
			</div>
			<button class="primary" onClick={() => navigate('/keep-alive/a')}>Page A</button>
			<button class="primary" onClick={() => navigate('/keep-alive/b')}>Page B</button>
			<button onClick={() => navigate('/basic')}>Leave (then come back via sidebar)</button>
			<div class="demo-box" style="margin-top:12px;">
				<Outlet><p>Select Page A or B</p></Outlet>
			</div>
		</>
	);
}

// Module-level counters persist across navigations since these components don't re-mount
let [_counterA, setCounterA] = signal(0);
let [_counterB, setCounterB] = signal(0);

export function KeepAlivePageA() {
	return (
		<>
			<h3>Page A (keepAlive)</h3>
			<p>Counter: <strong>{_counterA}</strong></p>
			<button class="primary" onClick={() => setCounterA(_counterA.value + 1)}>Increment</button>
			<p>Navigate to Page B — the counter value stays. Come back — it's still here.</p>
		</>
	);
}

export function KeepAlivePageB() {
	return (
		<>
			<h3>Page B (keepAlive)</h3>
			<p>Counter: <strong>{_counterB}</strong></p>
			<button class="primary" onClick={() => setCounterB(_counterB.value + 1)}>Increment</button>
			<p>The DOM is cached. The button and counter are the same elements.</p>
		</>
	);
}
