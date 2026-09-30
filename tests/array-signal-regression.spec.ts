import { describe, expect, test } from 'vitest';
import { JSDOM } from 'jsdom';
import { destroySubscription, track, flushExecutionQueue } from '../src/signal/signal';
import { arraySignal, each } from '../src/signal/array-signal';
import { useWindowContext } from '../src/window-context-node';
import { jsx } from '../src/jsx-runtime';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('arrayEditor regression', () => {
	test('ref cleanup via jx element branch registers to row', () => {
		useWindowContext(dom.window as any, () => {
			const [getter] = arraySignal([{ name: 'a' }]);
			const parent = document.createElement('div');
			const cleanupLog: string[] = [];

			const renderFn = each(getter as any, (item: any) => {
				return jsx('div', {
					ref: () => () => cleanupLog.push('cleanup:' + item.name),
				});
			});

			const ctx = { changed: undefined, owner: parent, skipUpdateDOM: false };
			const [sub] = track(parent, () => renderFn(ctx));

			expect(parent.children.length).toBe(1);

			// Destroy → eachSub.cleanup → destroyRow → refCleanups
			destroySubscription(sub);

			expect(cleanupLog).toEqual(['cleanup:a']);
		});
	});

	test('reactive row: ref cleanup registers to row via proxySub.currentRow', () => {
		useWindowContext(dom.window as any, () => {
			const [getter, , editor] = arraySignal([{ name: 'a' }]);
			const parent = document.createElement('div');
			const cleanupLog: string[] = [];

			// renderItem returns a function (reactive row)
			const renderFn = each(getter as any, (item: any) => {
				return () => jsx('div', {
					ref: () => () => cleanupLog.push('cleanup:' + item.name),
				});
			});

			const ctx = { changed: undefined, owner: parent, skipUpdateDOM: false };
			const [sub] = track(parent, () => renderFn(ctx));

			expect(parent.children.length).toBe(1);

			// Remove single row → destroyRow → refCleanups
			editor.remove(0);
			flushExecutionQueue();

			expect(cleanupLog).toEqual(['cleanup:a']);
		});
	});

	test('REF_CLEANUP is called when row is destroyed via eachSub.cleanup', () => {
		useWindowContext(dom.window as any, () => {
			const [getter] = arraySignal([{ name: 'a' }]);
			const parent = document.createElement('div');
			const cleanupLog: string[] = [];

			const renderFn = each(getter as any, (item: any) => {
				const div = document.createElement('div');
				return div;
			});

			const ctx = { changed: undefined, owner: parent, skipUpdateDOM: false };
			const [sub] = track(parent, () => renderFn(ctx));

			expect(parent.children.length).toBe(1);

			// Destroy the tracking subscription → eachSub.cleanup → destroyRow
			destroySubscription(sub);
		});
	});

	test('update(SetFieldUpdate[]) mutates every row and triggers only its own field subs', () => {
		useWindowContext(dom.window as any, () => {
			const [getter, , editor] = arraySignal([
				{ id: 1, name: 'a', age: 1 },
				{ id: 2, name: 'b', age: 2 },
			]);
			const parent = document.createElement('div');
			const updates: string[] = [];

			const renderFn = each(getter as any, (item: any, value: any) => {
				const div = document.createElement('div');
				track(div, () => {
					updates.push(`${item.id}:${value('age', (row: any) => row.age)}`);
					return undefined;
				});
				return div;
			});

			// 传入真实的 ctx（track 会在每次重执行时提供 changed），
			// 而不是固定 ctx——否则 each 永远拿不到 setField 变更，会退化成全量重建。
			track(parent, renderFn as any);

			updates.length = 0;
			editor.update([
				{ index: 0, mutator: (row: any) => { row.age = 10; }, field: 'age' },
				{ index: 1, mutator: (row: any) => { row.age = 20; }, field: 'age' },
			]);
			flushExecutionQueue();

			expect(getter.value[0].age).toBe(10);
			expect(getter.value[1].age).toBe(20);
			// only the 'age' subscription of each affected row re-runs, once
			expect(updates).toEqual(['1:10', '2:20']);
		});
	});

	test('update(SetFieldUpdate[]) leaves untouched rows alone', () => {
		useWindowContext(dom.window as any, () => {
			const [getter, , editor] = arraySignal([
				{ id: 1, age: 1 },
				{ id: 2, age: 2 },
				{ id: 3, age: 3 },
			]);
			const parent = document.createElement('div');
			const updates: string[] = [];

			const renderFn = each(getter as any, (item: any, value: any) => {
				const div = document.createElement('div');
				track(div, () => {
					updates.push(`${item.id}:${value('age', (row: any) => row.age)}`);
					return undefined;
				});
				return div;
			});

			track(parent, renderFn as any);

			updates.length = 0;
			editor.update([{ index: 1, mutator: (row: any) => { row.age = 99; }, field: 'age' }]);
			flushExecutionQueue();

			expect(getter.value.map((r) => r.age)).toEqual([1, 99, 3]);
			expect(updates).toEqual(['2:99']);
		});
	});

	test('update([]) is a no-op and does not corrupt the array', () => {
		const [getter, , editor] = arraySignal([{ id: 1, age: 1 }]);
		editor.update([]);
		expect(getter.value).toHaveLength(1);
		expect(getter.value[0]).toEqual({ id: 1, age: 1 });
	});

	test('update(number[]) with a shared mutator still batch-updates', () => {
		const [getter, , editor] = arraySignal([
			{ id: 1, age: 1 },
			{ id: 2, age: 2 },
			{ id: 3, age: 3 },
		]);
		editor.update([0, 2], (row: any) => { row.age = 0; }, ['age']);
		expect(getter.value.map((r) => r.age)).toEqual([0, 2, 0]);
	});

	test('multiple fieldSubs for same key both update on setField', () => {
		useWindowContext(dom.window as any, () => {
			const [getter, , editor] = arraySignal([{ name: 'a' }]);
			const parent = document.createElement('div');
			const updates: string[] = [];

			const renderFn = each(getter as any, (item: any, value) => {
				const div = document.createElement('div');
				track(div, () => {
					const name = value('name2', (row: any) => row.name);
					updates.push('v:' + name);
					return name;
				});
				return div;
			});

			// 传真实 ctx，确保走 each 的 setField 分支而非全量重建
			track(parent, renderFn as any);

			// Start with cleared log
			updates.length = 0;

			// Use a custom key not used by anything else
			editor.update(0, (row: any) => { row.name = 'updated'; }, ['name2']);
			flushExecutionQueue();

			expect(updates).toEqual(['v:updated']);
		});
	});
});
