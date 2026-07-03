import { render } from '@knno/jsx';
import { App } from './App';

// ─── Debug Logger ────────────────────────────────────────────────────────────
// 拦截 console.log，记录所有 [T] 日志到内存。
// 在控制台执行 printLog() 按时间顺序输出。
if (typeof window !== 'undefined') {
	const _logs: { time: number; msg: string; data: unknown }[] = [];
	const _origLog = console.log.bind(console);

	console.log = function (...args: unknown[]) {
		const msg = args[0];
		if (typeof msg === 'string' && msg.startsWith('[T]')) {
			_logs.push({ time: performance.now(), msg, data: args[1] });
		}
		_origLog(...args);
	};

	document.addEventListener('click', (e) => {
		const target = e.target as HTMLElement;
		const text = target?.textContent?.trim().slice(0, 40) ?? target?.tagName ?? '?';
		_logs.push({ time: performance.now(), msg: '[CLICK]', data: text });
	}, true);

	(window as any).printLog = () => {
		_logs.sort((a, b) => a.time - b.time);
		for (const l of _logs) {
			if (l.msg === '[CLICK]') {
				console.log(`%c[CLICK] %s`, 'color:#4CAF50;font-weight:bold', l.data);
			} else {
				console.log(`%c${l.msg}`, 'color:#2196F3;font-weight:bold', l.data);
			}
		}
		console.log(`%c——— ${_logs.length} entries ———`, 'font-weight:bold');
	};
}

render(() => <App />, '#app');
