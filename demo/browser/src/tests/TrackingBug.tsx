import { signal, BaseProps } from '@knno/jsx';

/**
 * reactiveTrackingDisabled 状态测试
 * 
 * 问题：mount() 和 getValue() 中 reactiveTrackingDisabled = true 直接赋值
 * 会导致全局跟踪状态被永久禁用，后续的动态订阅无法正确跟踪信号
 * 
 * 验证方式：
 * 1. 创建第一个动态订阅，mount 后检查状态
 * 2. 创建第二个动态订阅，观察是否能正常跟踪
 * 3. 修改各自的 signal，观察是否都响应
 */

export function TrackingBug(_props: BaseProps) {
	const [signal1, setSignal1] = signal(0);
	const [signal2, setSignal2] = signal(0);
	const [signal3, setSignal3] = signal(0);
	const [renderCount1, setRenderCount1] = signal(0);
	const [renderCount2, setRenderCount2] = signal(0);
	const [renderCount3, setRenderCount3] = signal(0);

	return (
		<>
			<h3>Tracking Bug Test</h3>
			<p style={{ fontSize: '12px', color: '#666' }}>
				This test verifies if reactiveTrackingDisabled is correctly reset after mount/getValue.
				If bug exists, subsequent dynamic subscriptions may not track signals properly.
			</p>

			<div style={{ marginBottom: '16px', padding: '8px', background: '#f5f5f5', borderRadius: '4px' }}>
				<p><strong>Instructions:</strong></p>
				<ol style={{ fontSize: '12px', margin: 0, paddingLeft: '20px' }}>
					<li>Click buttons to increment each signal</li>
					<li>Observe if all three dynamic subscriptions update correctly</li>
					<li>Check render counts - all should increment when their signal changes</li>
					<li>If any dynamic subscription stops updating, that's the bug</li>
				</ol>
			</div>

			<div style={{ marginBottom: '16px' }}>
				<button onClick={() => { setSignal1(signal1() + 1); setRenderCount1(renderCount1() + 1); }} style={{ marginRight: '8px' }}>
					Increment Signal 1
				</button>
				<button onClick={() => { setSignal2(signal2() + 1); setRenderCount2(renderCount2() + 1); }} style={{ marginRight: '8px' }}>
					Increment Signal 2
				</button>
				<button onClick={() => { setSignal3(signal3() + 1); setRenderCount3(renderCount3() + 1); }}>
					Increment Signal 3
				</button>
			</div>

			<h4>Dynamic Subscription 1 (first mount)</h4>
			<div style={{ padding: '8px', border: '1px solid #ddd', borderRadius: '4px', marginBottom: '8px' }}>
				<p>signal1 value: <strong>{() => signal1()}</strong></p>
				<p>render count: <strong>{() => renderCount1()}</strong></p>
			</div>

			<h4>Dynamic Subscription 2 (after Subscription 1 mount)</h4>
			<div style={{ padding: '8px', border: '1px solid #ddd', borderRadius: '4px', marginBottom: '8px' }}>
				<p>signal2 value: <strong>{() => signal2()}</strong></p>
				<p>render count: <strong>{() => renderCount2()}</strong></p>
			</div>

			<h4>Dynamic Subscription 3 (after Subscription 2 mount)</h4>
			<div style={{ padding: '8px', border: '1px solid #ddd', borderRadius: '4px', marginBottom: '8px' }}>
				<p>signal3 value: <strong>{() => signal3()}</strong></p>
				<p>render count: <strong>{() => renderCount3()}</strong></p>
			</div>

			<h4>Sequential Dynamic Subscription Test</h4>
			<div style={{ padding: '8px', border: '1px solid #ddd', borderRadius: '4px', marginBottom: '8px' }}>
				{() => {
					const v = signal1();
					return (
						<div>
							<span>Outer (signal1): {v} </span>
							<span>Inner (signal2): {() => signal2()} </span>
							<span>Deeper (signal3): {() => signal3()}</span>
						</div>
					);
				}}
			</div>
			<p style={{ fontSize: '12px' }}>
				Sequential dynamic subscription render counts: 
				Outer: {() => renderCount1()}, 
				Inner should track signal2, 
				Deeper should track signal3
			</p>

			<p style={{ fontSize: '12px', color: '#c00' }}>
				<strong>Expected Bug:</strong> If reactiveTrackingDisabled is not properly reset,
				subsequent dynamic subscriptions (Subscription 2, Subscription 3, or nested ones) may not track their signals.
			</p>
		</>
	);
}