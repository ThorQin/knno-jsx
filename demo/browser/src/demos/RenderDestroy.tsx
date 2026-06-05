import { signal, render, type BaseProps } from '@knno/jsx';

export function RenderDestroy(_props: BaseProps) {
	const [active, setActive] = signal(false);
	let destroyFn: (() => void) | null = null;

	return (
		<>
			<h3>render() Returns Destroy Function</h3>
			<p style={{ fontSize: '12px', color: '#666' }}>
				render() returns a destroy function that cleans up all subscriptions.
			</p>

			<button onClick={() => {
				if (active.value) {
					destroyFn?.();
					destroyFn = null;
					setActive(false);
				} else {
					// 用 JSX 创建子渲染，框架自动处理响应式
					destroyFn = render(() => {
						const [innerCount, setInnerCount] = signal(0);
						return (
							<div style="padding: 8px; margin: 8px 0; border: 1px solid #ddd; border-radius: 4px;">
								<p>Inner reactive content (click to increment):</p>
								<button onClick={() => setInnerCount(innerCount() + 1)}>
									{innerCount}
								</button>
							</div>
						);
					}, document.getElementById('render-target')!);
					setActive(true);
				}
			}}>
				{() => active() ? 'Destroy Inner Render' : 'Create Inner Render'}
			</button>

			<div id="render-target" style={{ minHeight: '60px' }}></div>

			<p style={{ fontSize: '12px', color: '#666' }}>
				Status: {() => active() ? 'Active (inner render exists)' : 'Inactive (no inner render)'}
			</p>
		</>
	);
}
