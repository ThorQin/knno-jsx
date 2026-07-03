export function ScrollDemo() {
	return (
		<>
			<h2>Scroll Restoration</h2>
			<div class="desc">
				Scroll position is automatically saved when leaving a route
				and restored when returning. Enabled by default.
			</div>
			<div class="verify">
				<strong>How to verify:</strong> Scroll down, then click a sidebar link,
				then click "Scroll Restoration" again — the page should scroll back
				to where you were.
			</div>
			<div class="demo-box" style="height:2000px;">
				<p>Scroll down to see more content, then navigate away and back.</p>
				<div style="margin-top:800px;background:#f0f0f0;padding:20px;border-radius:8px;">
					<p>👋 You found the bottom section!</p>
					<p>Now click another link on the sidebar, then come back.</p>
					<p>The page should scroll back here automatically.</p>
				</div>
				<div style="margin-top:600px;background:#e8f4e8;padding:20px;border-radius:8px;">
					<p>🌿 Even further down. This text is at about 1400px scroll.</p>
				</div>
			</div>
		</>
	);
}
