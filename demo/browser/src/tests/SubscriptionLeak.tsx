import { signal, bind, subscribeSignal, BaseProps } from '@knno/jsx';

/**
 * 订阅泄露测试
 * 
 * 问题：SignalGetter 和 Bind 属性绑定没有保存清理函数
 * 当元素被移除时，订阅仍在 signal 的 subscribers 中
 * 
 * 验证方式：
 * 1. 创建一个全局日志数组，记录每次订阅回调
 * 2. 创建 items，每个 item 有一个 bind 订阅 testValue，回调中记录日志
 * 3. 清空 items
 * 4. 修改 testValue
 * 5. 如果泄露，日志中会出现清空后的回调记录
 */

// 全局日志
const leakLog: string[] = [];

export function SubscriptionLeak(_props: BaseProps) {
	const [items, setItems] = signal<string[]>([]);
	const [cycleCount, setCycleCount] = signal(0);
	const [logEntries, setLogEntries] = signal<string[]>([]);
	const [testValue, setTestValue] = signal(0);

	// 创建元素按钮
	const createItems = () => {
		const newItems = [];
		for (let i = 0; i < 20; i++) {
			newItems.push(`Item ${i}`);
		}
		setItems(newItems);
	};

	// 清空元素按钮
	const clearItems = () => {
		setItems([]);
	};

	// 测试泄露：修改 testValue，观察是否触发旧订阅
	const testLeak = () => {
		leakLog.length = 0;  // 清空日志
		setLogEntries([]);
		setTestValue(testValue() + 1);
		// 延迟读取日志，让所有回调执行完
		setTimeout(() => {
			setLogEntries([...leakLog]);
		}, 50);
	};

	// 增加循环次数
	const doCycle = () => {
		createItems();
		setTimeout(() => {
			clearItems();
			setCycleCount(cycleCount() + 1);
		}, 100);
	};

	return (
		<>
			<h3>Subscription Leak Test</h3>
			<p style={{ fontSize: '12px', color: '#666' }}>
				This test demonstrates subscription leaks when SignalGetter bindings are not cleaned up.
			</p>

			<div style={{ marginBottom: '16px', padding: '8px', background: '#f5f5f5', borderRadius: '4px' }}>
				<p><strong>Instructions:</strong></p>
				<ol style={{ fontSize: '12px', margin: 0, paddingLeft: '20px' }}>
					<li>Click "Create 20 Items" to add items with bind subscriptions</li>
					<li>Click "Clear Items" to remove all items</li>
					<li>Click "Test Leak" to modify the test signal</li>
					<li>Check the log below - if leaked, you'll see callbacks after clear</li>
					<li>Repeat cycle multiple times to accumulate leaks</li>
				</ol>
			</div>

			<div style={{ marginBottom: '16px' }}>
				<button onClick={createItems} style={{ marginRight: '8px' }}>Create 20 Items</button>
				<button onClick={clearItems} style={{ marginRight: '8px' }}>Clear Items</button>
				<button onClick={testLeak} style={{ marginRight: '8px' }}>Test Leak</button>
				<button onClick={doCycle}>Do 1 Cycle</button>
			</div>

			<div style={{ marginBottom: '16px', padding: '8px', border: '1px solid #ddd', borderRadius: '4px' }}>
				<p>Stats:</p>
				<ul style={{ fontSize: '12px', margin: 0, paddingLeft: '20px' }}>
					<li>Cycle count: {bind(() => cycleCount())}</li>
					<li>Items count: {bind(() => items().length)}</li>
					<li>Log entries after test: <strong>{bind(() => logEntries().length)}</strong></li>
				</ul>
			</div>

			<h4>Items List</h4>
			<div style={{ border: '1px solid #ddd', padding: '8px', borderRadius: '4px', minHeight: '60px', maxHeight: '150px', overflow: 'auto', marginBottom: '16px' }}>
				{bind(() => items().map((item, i) => (
					<div key={i} style={{ fontSize: '12px', padding: '2px 0' }}>
						{item} - testValue: {bind(() => {
							const ts = new Date().toLocaleTimeString();
							leakLog.push(`[${ts}] Item ${i} callback, testValue=${testValue()}`);
							return testValue();
						})}
					</div>
				)))}
			</div>

			<h4>Leak Log (callbacks after clear = leak)</h4>
			<div style={{ border: '1px solid #c00', padding: '8px', borderRadius: '4px', background: '#fff5f5', minHeight: '60px', maxHeight: '200px', overflow: 'auto' }}>
				{bind(() => logEntries().length === 0 
					? <span style={{ fontSize: '12px', color: '#999' }}>No log entries yet. Click "Test Leak" after creating/clearing items.</span>
					: logEntries().map((entry, i) => (
						<div key={i} style={{ fontSize: '11px', color: '#c00' }}>{entry}</div>
					))
				)}
			</div>

			<p style={{ fontSize: '12px', color: '#c00' }}>
				<strong>Expected Bug:</strong> After creating/clearing items, 
				clicking "Test Leak" should show callbacks in the log if subscriptions are not cleaned up.
				If fixed, log should be empty (no callbacks after clear).
			</p>
		</>
	);
}