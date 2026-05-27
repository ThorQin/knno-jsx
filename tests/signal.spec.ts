/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { signal, effect, createBind, executeRun, mountBind, cleanupBindTree, isSignalGetter, subscribeSignal } from '../src/signal.js';
import { useContext } from '../src/context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('Signal', () => {
	test('Create and read a signal', () => {
		useContext(dom.window as any, () => {
			const [getter] = signal(5);
			expect(getter()).toBe(5);
		});
	});

	test('Create signal with no initial value', () => {
		useContext(dom.window as any, () => {
			const [getter] = signal<number | undefined>(undefined);
			expect(getter()).toBeUndefined();
		});
	});

	test('Update a signal', () => {
		useContext(dom.window as any, () => {
			const [getter, setter] = signal(5);
			setter(10);
			expect(getter()).toBe(10);
		});
	});

	test('Signal notifies subscribers on value change', () => {
		useContext(dom.window as any, () => {
			const [getter, setter] = signal(5);
			let notified = false;
			const unsub = subscribeSignal(getter, () => { notified = true; });

			setter(10);
			expect(notified).toBe(true);
			unsub();
		});
	});

	test('Signal does NOT notify subscribers when setting same value', () => {
		useContext(dom.window as any, () => {
			const [getter, setter] = signal(5);
			let notifyCount = 0;
			const unsub = subscribeSignal(getter, () => { notifyCount++; });

			setter(5); // Same value
			expect(notifyCount).toBe(0);

			setter(10); // Different value
			expect(notifyCount).toBe(1);

			setter(10); // Same again
			expect(notifyCount).toBe(1);

			unsub();
		});
	});

	test('Signal with object uses reference equality', () => {
		useContext(dom.window as any, () => {
			const obj = { a: 1 };
			const [getter, setter] = signal(obj);
			let notifyCount = 0;
			const unsub = subscribeSignal(getter, () => { notifyCount++; });

			setter(obj); // Same reference
			expect(notifyCount).toBe(0);

			const newObj = { a: 1 }; // Different reference, same content
			setter(newObj);
			expect(notifyCount).toBe(1);

			unsub();
		});
	});

	test('Signal with function value', () => {
		useContext(dom.window as any, () => {
			const fn = () => 'hello';
			const [getter, setter] = signal<() => string>(fn);
			expect(getter()()).toBe('hello');

			const fn2 = () => 'world';
			setter(fn2);
			expect(getter()()).toBe('world');
		});
	});

	test('Unsubscribe stops notifications', () => {
		useContext(dom.window as any, () => {
			const [getter, setter] = signal(5);
			let count = 0;
			const unsub = subscribeSignal(getter, () => { count++; });

			setter(10);
			expect(count).toBe(1);

			unsub();
			setter(20);
			expect(count).toBe(1); // Should not increase
		});
	});

	test('isSignalGetter returns true for signal getters', () => {
		useContext(dom.window as any, () => {
			const [getter] = signal(5);
			expect(isSignalGetter(getter)).toBe(true);
		});
	});

	test('isSignalGetter returns false for non-signal functions', () => {
		useContext(dom.window as any, () => {
			const fn = () => 5;
			expect(isSignalGetter(fn)).toBe(false);
		});
	});
});

describe('Effect', () => {
	test('Effect runs immediately', () => {
		useContext(dom.window as any, () => {
			const [getter] = signal(5);
			let result = 0;

			const dispose = effect(() => {
				result = getter();
			});

			expect(result).toBe(5);
			dispose();
		});
	});

	test('Effect re-runs on signal change', async () => {
		await useContext(dom.window as any, async () => {
			const [getter, setter] = signal(5);
			let result = 0;

			const dispose = effect(() => {
				result = getter();
			});

			expect(result).toBe(5);

			setter(10);
			await new Promise(resolve => setTimeout(resolve, 0));

			expect(result).toBe(10);
			dispose();
		});
	});

	test('Effect does NOT re-run when setting same value', async () => {
		await useContext(dom.window as any, async () => {
			const [getter, setter] = signal(5);
			let runCount = 0;

			const dispose = effect(() => {
				getter();
				runCount++;
			});

			expect(runCount).toBe(1);

			setter(5); // Same value
			await new Promise(resolve => setTimeout(resolve, 0));

			expect(runCount).toBe(1); // Should NOT re-run

			setter(10); // Different value
			await new Promise(resolve => setTimeout(resolve, 0));

			expect(runCount).toBe(2); // Should re-run

			dispose();
		});
	});

	test('Effect cleanup runs before re-execute', async () => {
		await useContext(dom.window as any, async () => {
			const [getter, setter] = signal(5);
			const order: string[] = [];

			const dispose = effect(() => {
				getter();
				order.push('execute');
				return () => {
					order.push('cleanup');
				};
			});

			expect(order).toEqual(['execute']);

			setter(10);
			await new Promise(resolve => setTimeout(resolve, 0));

			expect(order).toEqual(['execute', 'cleanup', 'execute']);
			dispose();
		});
	});

	test('Effect cleanup runs on dispose', () => {
		useContext(dom.window as any, () => {
			let cleaned = false;

			const dispose = effect(() => {
				return () => { cleaned = true; };
			});

			expect(cleaned).toBe(false);
			dispose();
			expect(cleaned).toBe(true);
		});
	});

	test('Effect dispose stops tracking', async () => {
		await useContext(dom.window as any, async () => {
			const [getter, setter] = signal(5);
			let result = 0;

			const dispose = effect(() => {
				result = getter();
			});

			expect(result).toBe(5);
			dispose();

			setter(10);
			await new Promise(resolve => setTimeout(resolve, 0));

			expect(result).toBe(5); // Should still be 5
		});
	});

	test('Multiple signals in one effect', async () => {
		await useContext(dom.window as any, async () => {
			const [a, setA] = signal(1);
			const [b, setB] = signal(2);
			let sum = 0;

			const dispose = effect(() => {
				sum = a() + b();
			});

			expect(sum).toBe(3);

			setA(10);
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(sum).toBe(12);

			setB(20);
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(sum).toBe(30);

			dispose();
		});
	});

	test('Conditional signal tracking - unused signal does not trigger', async () => {
		await useContext(dom.window as any, async () => {
			const [condition, setCondition] = signal(true);
			const [a, setA] = signal(1);
			const [b, setB] = signal(2);
			let result = 0;

			const dispose = effect(() => {
				result = condition() ? a() : b();
			});

			expect(result).toBe(1);

			// Changing b should NOT trigger when condition is true
			setB(20);
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(result).toBe(1); // Still 1, not 20

			// Change condition to false - now effect reads b()
			setCondition(false);
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(result).toBe(20); // Now reads b() which is 20

			// Now changing a should NOT trigger
			setA(100);
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(result).toBe(20); // Still 20

			// But changing b should trigger
			setB(30);
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(result).toBe(30);

			dispose();
		});
	});

	test('Nested effects', async () => {
		await useContext(dom.window as any, async () => {
			const [outer, setOuter] = signal('outer');
			const [inner, setInner] = signal('inner');
			const log: string[] = [];

			const disposeOuter = effect(() => {
				log.push('outer:' + outer());

				const disposeInner = effect(() => {
					log.push('inner:' + inner());
				});

				// Return cleanup that disposes inner
				return () => {
					disposeInner();
					log.push('outer-cleanup');
				};
			});

			expect(log).toEqual(['outer:outer', 'inner:inner']);

			setInner('inner2');
			await new Promise(resolve => setTimeout(resolve, 0));
			expect(log).toEqual(['outer:outer', 'inner:inner', 'inner:inner2']);

			setOuter('outer2');
			await new Promise(resolve => setTimeout(resolve, 0));
			// Outer changes -> cleanup runs -> inner disposed -> outer re-runs -> new inner created
			expect(log).toContain('outer-cleanup');

			disposeOuter();
		});
	});

	test('Batching - multiple signal updates in one effect trigger single re-run', async () => {
		await useContext(dom.window as any, async () => {
			const [a, setA] = signal(0);
			const [b, setB] = signal(0);
			let runCount = 0;
			let lastSum = 0;

			const dispose = effect(() => {
				runCount++;
				lastSum = a() + b();
			});

			runCount = 0;

			// Update both signals synchronously
			setA(1);
			setB(2);

			await new Promise(resolve => setTimeout(resolve, 0));

			// Should batch and only run once
			expect(runCount).toBe(1);
			expect(lastSum).toBe(3);

			dispose();
		});
	});

	test('Multiple effects run independently', async () => {
		await useContext(dom.window as any, async () => {
			const [value, setValue] = signal(1);
			let resultA = 0;
			let resultB = 0;

			const disposeA = effect(() => {
				resultA = value() * 2;
			});

			const disposeB = effect(() => {
				resultB = value() * 3;
			});

			expect(resultA).toBe(2);
			expect(resultB).toBe(3);

			setValue(5);
			await new Promise(resolve => setTimeout(resolve, 0));

			expect(resultA).toBe(10);
			expect(resultB).toBe(15);

			disposeA();
			disposeB();
		});
	});
});

describe('Bind (DOM updates)', () => {
	test('Bind renders text content', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');

			const bind = createBind(() => 'Hello');
			bind._domParent = parent;
			bind._ctx = dom.window as any;
			executeRun(bind);

			expect(parent.textContent).toBe('Hello');
		});
	});

	test('Bind renders number as text', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');

			const bind = createBind(() => 42);
			bind._domParent = parent;
			bind._ctx = dom.window as any;
			executeRun(bind);

			expect(parent.textContent).toBe('42');
		});
	});

	test('Bind updates on signal change', async () => {
		await useContext(dom.window as any, async () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal('Hello');

			const bind = createBind(() => getter());
			bind._domParent = parent;
			bind._ctx = dom.window as any;
			executeRun(bind);

			expect(parent.textContent).toBe('Hello');

			setter('World');
			await new Promise(resolve => setTimeout(resolve, 0));

			expect(parent.textContent).toBe('World');
		});
	});

	test('Bind renders element node', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const span = document.createElement('span');
			span.textContent = 'Test';

			const bind = createBind(() => span);
			bind._domParent = parent;
			bind._ctx = dom.window as any;
			executeRun(bind);

			expect(parent.children.length).toBe(1);
			expect(parent.children[0].tagName).toBe('SPAN');
			expect(parent.children[0].textContent).toBe('Test');
		});
	});

	test('Bind handles null value - removes previous content', async () => {
		await useContext(dom.window as any, async () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal<string | null>('Hello');

			const bind = createBind(() => getter());
			bind._domParent = parent;
			bind._ctx = dom.window as any;
			executeRun(bind);

			expect(parent.textContent).toBe('Hello');

			setter(null);
			await new Promise(resolve => setTimeout(resolve, 0));

			expect(parent.textContent).toBe('');
			expect(parent.childNodes.length).toBe(0);
		});
	});

	test('Bind handles undefined value', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');

			const bind = createBind(() => undefined);
			bind._domParent = parent;
			bind._ctx = dom.window as any;
			executeRun(bind);

			expect(parent.childNodes.length).toBe(0);
		});
	});

	test('Bind handles array value', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');

			const bind = createBind(() => ['Hello', ' ', 'World']);
			bind._domParent = parent;
			bind._ctx = dom.window as any;
			executeRun(bind);

			expect(parent.textContent).toBe('Hello World');
		});
	});

	test('Bind replaces old nodes on update', async () => {
		await useContext(dom.window as any, async () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal('first');

			const bind = createBind(() => {
				const span = document.createElement('span');
				span.textContent = getter();
				return span;
			});
			bind._domParent = parent;
			bind._ctx = dom.window as any;
			executeRun(bind);

			expect(parent.children.length).toBe(1);
			expect(parent.textContent).toBe('first');

			setter('second');
			await new Promise(resolve => setTimeout(resolve, 0));

			expect(parent.children.length).toBe(1);
			expect(parent.textContent).toBe('second');
		});
	});

	test('Nested binds - inner updates independently', async () => {
		await useContext(dom.window as any, async () => {
			const parent = document.createElement('div');
			const [innerSignal, setInnerSignal] = signal('inner');

			const outerBind = createBind(() => {
				const wrapper = document.createElement('div');
				wrapper.className = 'wrapper';

				const innerBind = createBind(() => {
					const span = document.createElement('span');
					span.textContent = innerSignal();
					return span;
				});
				innerBind._domParent = wrapper;
				innerBind._ctx = dom.window as any;
				mountBind(innerBind, wrapper);

				return wrapper;
			});
			outerBind._domParent = parent;
			outerBind._ctx = dom.window as any;
			executeRun(outerBind);

			expect(parent.querySelector('.wrapper')?.textContent).toBe('inner');

			setInnerSignal('updated');
			await new Promise(resolve => setTimeout(resolve, 0));

			expect(parent.querySelector('.wrapper')?.textContent).toBe('updated');
		});
	});
});
