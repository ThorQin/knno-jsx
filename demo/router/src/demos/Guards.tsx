import { navigate } from '@knno/jsx-router';
import { signal } from '@knno/jsx';

// Module-level auth state shared across guard demos (signal for reactivity)
const [_loginSignal, setLoginSignal] = signal(false);

export function isLoggedIn(): boolean {
	// Call signal getter to create subscription in reactive context
	return _loginSignal();
}

export function toggleLogin(): void {
	// Use .value for non-reactive reads (event handler context)
	setLoginSignal(!_loginSignal.value);
}

// ─── Guard: Basic (beforeEach / afterEach) ─────────────────────────────

let _navLog: string[] = [];
const logListeners = new Set<() => void>();

function addLog(msg: string): void {
	_navLog = [..._navLog.slice(-9), msg];
	logListeners.forEach(fn => fn());
}

function navLog(): string[] { return _navLog; }
function onLogChange(fn: () => void): () => void { logListeners.add(fn); return () => logListeners.delete(fn); }

export function GuardBasic() {
	return (
		<>
			<h2>beforeEach / afterEach</h2>
			<div class="desc">
				Global guards run on every navigation. <code>beforeEach</code> returns <code>undefined</code> to proceed.
				<code>afterEach</code> logs the navigation.
			</div>
			<div class="demo-box">
				<h3>Nav Log (last 10):</h3>
				<pre>{() => navLog().join('\n') || '(empty)'}</pre>
			</div>
			<button onClick={() => navigate('/nested/page-a')}>Go to Page A</button>
			<button onClick={() => navigate('/params/xyz')}>Go to /params/xyz</button>
			<div class="verify">
				<strong>How to verify:</strong> Each navigation should appear in the log.
				The guard checks that <code>beforeEach</code> and <code>afterEach</code> both run.
			</div>
		</>
	);
}

export function addNavLogEntry(to: string): void {
	addLog('Navigated to: ' + to + ' at ' + new Date().toLocaleTimeString());
}

// ─── Guard: beforeEnter ────────────────────────────────────────────────

const [_guardMsg, setGuardMsg] = signal('');

export function GuardEnter() {
	return (
		<>
			<h2>Route-level beforeEnter</h2>
			<div class="desc">
				<code>beforeEnter</code> guards on specific routes block navigation.
				Routes <code>/guards/blocked</code> redirects to <code>/guards/enter</code>.
			</div>
			<div class="demo-box">
				<p>Click the button below to try navigating to a blocked route:</p>
				<button onClick={() => { setGuardMsg('🛑 Guard blocked navigation to /guards/blocked — redirected back to /guards/enter'); navigate('/guards/blocked'); }}>Try /guards/blocked</button>
				{() => _guardMsg() ? <div class="demo-box" style="background:#fff8e1;border-color:#f5a623;margin-top:8px;"><strong>{_guardMsg()}</strong></div> : null}
			</div>
			<div class="verify">
				<strong>How to verify:</strong> Click the button — you stay on this page because
				<code>beforeEnter</code> on <code>/guards/blocked</code> redirects back.
			</div>
		</>
	);
}

// ─── Guard: requiresAuth ───────────────────────────────────────────────

const [_authMsg, setAuthMsg] = signal('');

export function GuardAuth() {
	return (
		<>
			<h2>Requires Auth</h2>
			<div class="desc">
				<code>requiresAuth(check)</code> guard factory. Routes with admin protection redirect
				to <code>/login</code> when not logged in.
			</div>
			<div class="demo-box">
				<p>Login status: <strong>{() => isLoggedIn() ? '✅ Logged in' : '❌ Not logged in'}</strong></p>
				<button class="primary" onClick={() => { toggleLogin(); setAuthMsg(''); }}>
					{() => isLoggedIn() ? 'Logout' : 'Login'}
				</button>
			</div>
			<button onClick={() => { setAuthMsg(isLoggedIn() ? '✅ Access granted to /guards/admin — navigating...' : '🛑 Redirected to /login (not authenticated)'); navigate('/guards/admin'); }}>
				Try /guards/admin {() => isLoggedIn() ? '(should work)' : '(will redirect)'}
			</button>
			{() => _authMsg() ? <div class="demo-box" style="background:#fff8e1;border-color:#f5a623;">{_authMsg()}</div> : null}
			<div class="verify" style="margin-top:12px;">
				<strong>How to verify:</strong> When logged out, <code>/guards/admin</code> redirects to
				<code>/login</code>. After logging in, it works.
			</div>
		</>
	);
}

export function AdminPage() {
	return (
		<>
			<h2>Admin Page</h2>
			<p>You are authenticated. This page is only accessible when logged in.</p>
		</>
	);
}

export function LoginFake() {
	return (
		<>
			<h2>Login Required</h2>
			<p>This page is shown when an unauthenticated user tries to access a protected route.</p>
			<p>Log in and try again.</p>
		</>
	);
}

export function BlockedPage() {
	return <p>You shouldn't see this — the beforeEnter guard should redirect.</p>;
}
