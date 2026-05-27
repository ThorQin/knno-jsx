import { signal, BaseProps } from '@knno/jsx';

/**
 * 嵌套动态订阅不清理测试
 * 
 * 问题：外层动态订阅重新渲染时，会移除旧的 DOM 子节点（包括内层动态订阅的 anchor）
 * 但内层动态订阅的信号订阅不会被取消，run() 仍会在 signal 变化时执行
 * 
 * 验证方式：
 * 1. 创建外层动态订阅，控制是否显示内层动态订阅
 * 2. 内层动态订阅订阅一个 signal
 * 3. 显示内层动态订阅，修改 signal，观察内层响应
 * 4. 隐藏内层动态订阅（外层重新渲染，返回 null）
 * 5. 修改 signal，观察控制台：如果泄露，内层 run() 仍会执行
 */

export function NestedBindLeak(_props: BaseProps) {
	const [showInner, setShowInner] = signal(true);
	const [innerSignal, setInnerSignal] = signal(0);
	const [innerRunCount, setInnerRunCount] = signal(0);
	const [outerRunCount, setOuterRunCount] = signal(0);

	return (
		<>
			<h3>Nested Dynamic Subscription Leak Test</h3>
			<p style={{ fontSize: '12px', color: '#666' }}>
				This test demonstrates that inner dynamic subscriptions are not unsubscribed 
				when outer dynamic subscription re-renders and removes them.
			</p>

			<div style={{ marginBottom: '16px', padding: '8px', background: '#f5f5f5', borderRadius: '4px' }}>
				<p><strong>Instructions:</strong></p>
				<ol style={{ fontSize: '12px', margin: 0, paddingLeft: '20px' }}>
					<li>Click "Increment Inner Signal" to verify inner dynamic subscription works</li>
					<li>Click "Hide Inner" to remove inner dynamic subscription (outer re-renders)</li>
					<li>Click "Increment Inner Signal" again</li>
					<li>Check console and innerRunCount - if leaked, it still increments!</li>
					<li>Click "Show Inner" to restore, observe inner still updates</li>
				</ol>
			</div>

			<div style={{ marginBottom: '16px' }}>
				<button onClick={() => setShowInner(!showInner())} style={{ marginRight: '8px' }}>
					{() => showInner() ? 'Hide Inner' : 'Show Inner'}
				</button>
				<button onClick={() => setInnerSignal(innerSignal() + 1)} style={{ marginRight: '8px' }}>
					Increment Inner Signal
				</button>
			</div>

			<div style={{ marginBottom: '16px', padding: '8px', border: '1px solid #ddd', borderRadius: '4px' }}>
				<p>Stats:</p>
				<ul style={{ fontSize: '12px', margin: 0, paddingLeft: '20px' }}>
					<li>Outer run count: {() => outerRunCount()}</li>
					<li>Inner run count: {() => innerRunCount()} <strong>(should stop when hidden if fixed)</strong></li>
					<li>Inner signal value: {() => innerSignal()}</li>
					<li>showInner: {() => showInner() ? 'true' : 'false'}</li>
				</ul>
			</div>

			<h4>Outer Dynamic Subscription Container</h4>
			<div style={{ padding: '16px', border: '2px solid #333', borderRadius: '4px', minHeight: '100px' }}>
				{() => {
					setOuterRunCount(outerRunCount() + 1);
					console.log(`Outer dynamic subscription run, showInner=${showInner()}`);
					
					if (!showInner()) {
						return <p style={{ color: '#999' }}>Inner dynamic subscription is hidden</p>;
					}
					
					return (
						<div style={{ padding: '8px', background: '#e8f5e9', borderRadius: '4px' }}>
							<h5>Inner Dynamic Subscription (visible)</h5>
							{() => {
								setInnerRunCount(innerRunCount() + 1);
								console.log(`Inner dynamic subscription run, innerSignal=${innerSignal()}`);
								return (
									<p>
										Inner value: <strong>{innerSignal()}</strong>
										<span style={{ fontSize: '10px', color: '#666' }}> (run #{innerRunCount()})</span>
									</p>
								);
							}}
						</div>
					);
				}}
			</div>

			<p style={{ fontSize: '12px', color: '#c00' }}>
				<strong>Expected Bug:</strong> After hiding inner dynamic subscription, 
				clicking "Increment Inner Signal" should NOT increase innerRunCount.
				But if leaked, innerRunCount still increases (subscribers remain).
			</p>

			<h4>Console Output</h4>
			<p style={{ fontSize: '12px', color: '#666' }}>
				Watch console for "Inner dynamic subscription run" messages when inner is hidden.
			</p>
		</>
	);
}