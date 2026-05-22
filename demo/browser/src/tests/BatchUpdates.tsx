import { signal, bind, effect, BaseProps } from '@knno/jsx';

/**
 * 无节流机制测试
 * 
 * 问题：连续修改多个 signal 时，每个 signal setter 都会立即触发订阅者
 * 没有批处理/调度机制，导致 run() 多次执行
 * 
 * 验证方式：
 * 1. 创建多个 signal 和一个订阅所有 signal 的 bind
 * 2. 记录 run() 执行次数
 * 3. 点击按钮同时修改所有 signal
 * 4. 观察：如果没有节流，run() 会执行 N 次（N = signal 数量）
 * 5. 对比：理想情况应该只执行 1 次
 */

export function BatchUpdates(_props: BaseProps) {
	const [signal1, setSignal1] = signal(0);
	const [signal2, setSignal2] = signal(0);
	const [signal3, setSignal3] = signal(0);
	const [signal4, setSignal4] = signal(0);
	const [signal5, setSignal5] = signal(0);
	
	const [runCount, setRunCount] = signal(0);
	const [expectedRuns, setExpectedRuns] = signal(0);

	// 用于追踪是否在同一个"事务"中
	let inTransaction = false;
	let transactionRuns = 0;

	const incrementAll = () => {
		setExpectedRuns(expectedRuns() + 1);  // 理想情况：只应该触发 1 次 run
		
		// 同时修改所有 5 个 signal
		setSignal1(signal1() + 1);
		setSignal2(signal2() + 1);
		setSignal3(signal3() + 1);
		setSignal4(signal4() + 1);
		setSignal5(signal5() + 1);
		
		// 没有 batch 机制，run() 会执行 5 次
	};

	const incrementSequential = () => {
		setExpectedRuns(expectedRuns() + 5);  // 顺序修改，确实应该 5 次
		
		setSignal1(signal1() + 1);
		setSignal2(signal2() + 1);
		setSignal3(signal3() + 1);
		setSignal4(signal4() + 1);
		setSignal5(signal5() + 1);
	};

	const reset = () => {
		setSignal1(0);
		setSignal2(0);
		setSignal3(0);
		setSignal4(0);
		setSignal5(0);
		setRunCount(0);
		setExpectedRuns(0);
	};

	return (
		<>
			<h3>Batch Updates Test</h3>
			<p style={{ fontSize: '12px', color: '#666' }}>
				This test demonstrates lack of batching/scheduling mechanism.
				Without batching, modifying multiple signals triggers run() multiple times.
			</p>

			<div style={{ marginBottom: '16px', padding: '8px', background: '#f5f5f5', borderRadius: '4px' }}>
				<p><strong>Instructions:</strong></p>
				<ol style={{ fontSize: '12px', margin: 0, paddingLeft: '20px' }}>
					<li>Click "Increment All (5 signals)" - modifies all 5 at once</li>
					<li>Compare actual runs vs expected runs</li>
					<li>Without batching: 5 runs per click (bad)</li>
					<li>With batching: 1 run per click (ideal)</li>
					<li>Click 10 times and observe the difference</li>
				</ol>
			</div>

			<div style={{ marginBottom: '16px' }}>
				<button onClick={incrementAll} style={{ marginRight: '8px', padding: '8px 16px', background: '#e3f2fd' }}>
					Increment All (5 signals)
				</button>
				<button onClick={incrementSequential} style={{ marginRight: '8px' }}>
					Increment Sequential
				</button>
				<button onClick={reset}>Reset</button>
			</div>

			<div style={{ marginBottom: '16px', padding: '12px', border: '1px solid #ddd', borderRadius: '4px' }}>
				<p><strong>Run Count Comparison:</strong></p>
				<div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
					<div style={{ padding: '8px', background: '#ffebee', borderRadius: '4px' }}>
						<p>Actual runs: <strong style={{ fontSize: '24px', color: '#c00' }}>{bind(() => runCount())}</strong></p>
						<p style={{ fontSize: '12px' }}>Current behavior (no batching)</p>
					</div>
					<div style={{ padding: '8px', background: '#e8f5e9', borderRadius: '4px' }}>
						<p>Ideal runs: <strong style={{ fontSize: '24px', color: '#2e7d32' }}>{bind(() => expectedRuns())}</strong></p>
						<p style={{ fontSize: '12px' }}>With proper batching</p>
					</div>
				</div>
				<p style={{ fontSize: '14px', marginTop: '8px' }}>
					Difference (wasted runs): 
					<strong style={{ color: bind(() => runCount() > expectedRuns() ? '#c00' : '#2e7d32') }}>
						{bind(() => runCount() - expectedRuns())}
					</strong>
				</p>
			</div>

			<h4>Single Bind subscribed to all 5 signals</h4>
			<div style={{ padding: '16px', border: '2px solid #333', borderRadius: '4px' }}>
				{bind(() => {
					setRunCount(runCount() + 1);
					console.log(`Bind run #${runCount()}`);
					
					// 订阅所有 5 个 signal
					const v1 = signal1();
					const v2 = signal2();
					const v3 = signal3();
					const v4 = signal4();
					const v5 = signal5();
					
					return (
						<p>
							S1={v1} S2={v2} S3={v3} S4={v4} S5={v5}
							<span style={{ fontSize: '10px', color: '#666' }}> (run #{runCount()})</span>
						</p>
					);
				})}
			</div>

			<h4>Effect subscribed to all 5 signals</h4>
			<p style={{ fontSize: '12px' }}>
				Effect also runs multiple times when signals change:
			</p>
			<div style={{ padding: '8px', background: '#f5f5f5', borderRadius: '4px' }}>
				{(() => {
					let effectRuns = 0;
					effect(() => {
						effectRuns++;
						console.log(`Effect run #${effectRuns}, values: ${signal1()},${signal2()},${signal3()},${signal4()},${signal5()}`);
					});
					return <span style={{ fontSize: '12px' }}>Effect running - check console</span>;
				})()}
			</div>

			<p style={{ fontSize: '12px', color: '#c00' }}>
				<strong>Expected Bug:</strong> Clicking "Increment All" should ideally trigger 1 run,
				but without batching it triggers 5 runs (one per signal).
				The "Difference" shows wasted computation.
			</p>

			<h4>Performance Impact</h4>
			<p style={{ fontSize: '12px', color: '#666' }}>
				In real apps, a single user action might update many signals.
				Without batching, the UI re-renders multiple times wastefully.
				Vue/Svelte/Solid all have batching via microtask scheduling.
			</p>
		</>
	);
}