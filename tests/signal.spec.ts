/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { signal, effect, track, updateDOM, destroySubscription, getPendingCount, isScheduled, pushOwner, popOwner, flushExecutionQueue } from '../src/signal.js';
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

	test('Signal notifies subscribers on value change', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal(5);
			let notified = false;

			pushOwner(parent);
			effect(() => {
				getter();
				notified = true;
			});
			popOwner();

			expect(notified).toBe(true);
			notified = false;

			setter(10);
			flushExecutionQueue();

			expect(notified).toBe(true);
		});
	});

	test('Signal does NOT notify subscribers when setting same value', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal(5);
			let notifyCount = 0;

			pushOwner(parent);
			effect(() => {
				getter();
				notifyCount++;
			});
			popOwner();

			expect(notifyCount).toBe(1);

			setter(5); // Same value
			flushExecutionQueue();

			expect(notifyCount).toBe(1);

			setter(10); // Different value
			flushExecutionQueue();

			expect(notifyCount).toBe(2);

			setter(10); // Same again
			flushExecutionQueue();

			expect(notifyCount).toBe(2);
		});
	});

	test('Signal with object uses reference equality', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const obj = { a: 1 };
			const [getter, setter] = signal(obj);
			let notifyCount = 0;

			pushOwner(parent);
			effect(() => {
				getter();
				notifyCount++;
			});
			popOwner();

			expect(notifyCount).toBe(1);

			setter(obj); // Same reference
			flushExecutionQueue();

			expect(notifyCount).toBe(1);

			const newObj = { a: 1 }; // Different reference, same content
			setter(newObj);
			flushExecutionQueue();

			expect(notifyCount).toBe(2);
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

	test('Signal with options returns editor', () => {
		useContext(dom.window as any, () => {
			const [getter, setter, editor] = signal(
				[1, 2, 3],
				{
					push: (prev: number[], item: number): [number[], { type: 'push'; items: number[] }] => {
						return [[...prev, item], { type: 'push', items: [item] }];
					},
				},
			);

			expect(getter()).toEqual([1, 2, 3]);
			editor.push(4);
			expect(getter()).toEqual([1, 2, 3, 4]);
		});
	});
});

describe('Effect', () => {
	test('Effect runs immediately', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter] = signal(5);
			let result = 0;

			pushOwner(parent);
			effect(() => {
				result = getter();
			});
			popOwner();

			expect(result).toBe(5);
		});
	});

	test('Effect re-runs on signal change', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal(5);
			let result = 0;

			pushOwner(parent);
			effect(() => {
				result = getter();
			});
			popOwner();

			expect(result).toBe(5);

			setter(10);
			flushExecutionQueue();

			expect(result).toBe(10);
		});
	});

	test('Effect does NOT re-run when setting same value', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal(5);
			let runCount = 0;

			pushOwner(parent);
			effect(() => {
				getter();
				runCount++;
			});
			popOwner();

			expect(runCount).toBe(1);

			setter(5); // Same value
			flushExecutionQueue();

			expect(runCount).toBe(1); // Should NOT re-run

			setter(10); // Different value
			flushExecutionQueue();

			expect(runCount).toBe(2); // Should re-run
		});
	});

	test('Effect cleanup runs before re-execute', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal(5);
			const order: string[] = [];

			pushOwner(parent);
			effect(() => {
				getter();
				order.push('execute');
				return () => {
					order.push('cleanup');
				};
			});
			popOwner();

			expect(order).toEqual(['execute']);

			setter(10);
			flushExecutionQueue();

			expect(order).toEqual(['execute', 'cleanup', 'execute']);
		});
	});

	test('Effect cleanup runs on subscription destroy', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			let cleaned = false;

			const [sub] = track(parent, () => {
				return () => { cleaned = true; };
			});

			expect(cleaned).toBe(false);
			destroySubscription(sub);
			expect(cleaned).toBe(true);
		});
	});

	test('Multiple signals in one effect', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [a, setA] = signal(1);
			const [b, setB] = signal(2);
			let sum = 0;

			pushOwner(parent);
			effect(() => {
				sum = a() + b();
			});
			popOwner();

			expect(sum).toBe(3);

			setA(10);
			flushExecutionQueue();
			expect(sum).toBe(12);

			setB(20);
			flushExecutionQueue();
			expect(sum).toBe(30);
		});
	});

	test('Conditional signal tracking - unused signal does not trigger', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [condition, setCondition] = signal(true);
			const [a, setA] = signal(1);
			const [b, setB] = signal(2);
			let result = 0;

			pushOwner(parent);
			effect(() => {
				result = condition() ? a() : b();
			});
			popOwner();

			expect(result).toBe(1);

			// Changing b should NOT trigger when condition is true
			setB(20);
			flushExecutionQueue();
			expect(result).toBe(1); // Still 1, not 20

			// Change condition to false - now effect reads b()
			setCondition(false);
			flushExecutionQueue();
			expect(result).toBe(20); // Now reads b() which is 20

			// Now changing a should NOT trigger
			setA(100);
			flushExecutionQueue();
			expect(result).toBe(20); // Still 20

			// But changing b should trigger
			setB(30);
			flushExecutionQueue();
			expect(result).toBe(30);
		});
	});

	test('Batching - multiple signal updates in one microtask trigger single re-run', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [a, setA] = signal(0);
			const [b, setB] = signal(0);
			let runCount = 0;
			let lastSum = 0;

			pushOwner(parent);
			effect(() => {
				runCount++;
				lastSum = a() + b();
			});
			popOwner();

			runCount = 0;

			// Update both signals synchronously
			setA(1);
			setB(2);

			flushExecutionQueue();

			// Should batch and only run once
			expect(runCount).toBe(1);
			expect(lastSum).toBe(3);
		});
	});

	test('Multiple effects run independently', async () => {
		useContext(dom.window as any, () => {
			const parentA = document.createElement('div');
			const parentB = document.createElement('div');
			const [value, setValue] = signal(1);
			let resultA = 0;
			let resultB = 0;

			pushOwner(parentA);
			effect(() => {
				resultA = value() * 2;
			});
			popOwner();

			pushOwner(parentB);
			effect(() => {
				resultB = value() * 3;
			});
			popOwner();

			expect(resultA).toBe(2);
			expect(resultB).toBe(3);

			setValue(5);
			flushExecutionQueue();

			expect(resultA).toBe(10);
			expect(resultB).toBe(15);
		});
	});
});

describe('Track + updateDOM', () => {
	test('Track creates subscription and returns result', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [sub, result, skipUpdateDOM] = track(parent, () => 'Hello');

			expect(result).toBe('Hello');
			expect(skipUpdateDOM).toBe(false);
			expect(sub.owner).toBe(parent);
		});
	});

	test('Track with skipUpdateDOM skips DOM update', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [sub, result, skipUpdateDOM] = track(parent, (ctx) => {
				ctx!.skipUpdateDOM = true;
				return ['A', 'B'];
			});

			expect(result).toEqual(['A', 'B']);
			expect(skipUpdateDOM).toBe(true);
			expect(sub._domNodes).toEqual(['A', 'B']);
		});
	});

	test('updateDOM creates text nodes', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [sub] = track(parent, () => 'Hello');

			updateDOM(sub, 'Hello');

			expect(parent.textContent).toBe('Hello');
		});
	});

	test('updateDOM replaces old nodes on update', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal('first');

			pushOwner(parent);
			const [sub] = track(parent, () => getter());
			popOwner();
			updateDOM(sub, 'first');

			expect(parent.textContent).toBe('first');

			setter('second');
			flushExecutionQueue();

			expect(parent.textContent).toBe('second');
		});
	});

	test('updateDOM handles null value with comment anchor', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [sub] = track(parent, () => 'Hello');

			updateDOM(sub, 'Hello');
			updateDOM(sub, null);

			expect(parent.childNodes.length).toBe(1);
			expect(parent.childNodes[0].nodeType).toBe(8); // Comment node
		});
	});

	test('updateDOM handles array value', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [sub] = track(parent, () => ['Hello', ' ', 'World']);

			updateDOM(sub, ['Hello', ' ', 'World']);

			expect(parent.textContent).toBe('Hello World');
		});
	});

	test('updateDOM handles element node', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const span = document.createElement('span');
			span.textContent = 'Test';

			const [sub] = track(parent, () => span);
			updateDOM(sub, span);

			expect(parent.children.length).toBe(1);
			expect(parent.children[0].tagName).toBe('SPAN');
		});
	});
});

describe('Pending queue', () => {
	test('getPendingCount returns 0 when idle', async () => {
		flushExecutionQueue();
		expect(getPendingCount()).toBe(0);
	});

	test('isScheduled returns false when idle', async () => {
		flushExecutionQueue();
		expect(isScheduled()).toBe(false);
	});
});

describe('RenderCtx', () => {
	test('ctx.changed is undefined for initial render', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			let receivedChanged: unknown = 'not-set';

			track(parent, (ctx) => {
				receivedChanged = ctx?.changed;
				return null;
			});

			expect(receivedChanged).toBeUndefined();
		});
	});

	test('ctx.changed carries descriptor from setter', async () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			const [getter, setter] = signal(0);
			const receivedChanges: unknown[] = [];

			track(parent, (ctx) => {
				getter();
				receivedChanges.push(ctx?.changed);
				return null;
			});

			expect(receivedChanges[0]).toBeUndefined();

			setter(1, { changed: { type: 'custom', detail: 'test' } });
			flushExecutionQueue();

			expect(receivedChanges[1]).toEqual({ type: 'custom', detail: 'test' });
		});
	});

	test('ctx.owner points to the container element', () => {
		useContext(dom.window as any, () => {
			const parent = document.createElement('div');
			let receivedOwner: Element | undefined;

			track(parent, (ctx) => {
				receivedOwner = ctx?.owner;
				return null;
			});

			expect(receivedOwner).toBe(parent);
		});
	});
});
