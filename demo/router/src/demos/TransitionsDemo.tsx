import { navigate } from '@knno/jsx-router';

export function TransitionsDemo() {
	return (
		<>
			<h2>Transitions</h2>
			<div class="desc">
				Routes with <code>enterClass</code> / <code>leaveClass</code> animate
				on page changes. This page uses <code>enterClass="fade-in" leaveClass="fade-out"</code>.
			</div>
			<div class="verify">
				<strong>How to verify:</strong> Navigate away and back — the content fades in/out.
				Old content stays visible during leave animation, new content fades in on top.
			</div>
			<div class="demo-box anim-wrapper">
				<h3>Animated Content</h3>
				<p>This content fades in when the page loads.</p>
				<p>Try navigating to another page — the fade-out animation runs.</p>
				<button onClick={() => navigate('/basic')}>Go to /basic (fade-out)</button>
			</div>
		</>
	);
}
