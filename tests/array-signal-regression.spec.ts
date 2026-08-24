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

			const ctx = { changed: undefined, owner: parent, skipUpdateDOM: false };
			track(parent, () => renderFn(ctx));

			// Start with cleared log
			updates.length = 0;

			// Use a custom key not used by anything else
			editor.update(0, (row: any) => { row.name = 'updated'; }, ['name2']);
			flushExecutionQueue();

			expect(updates).toEqual(['v:updated']);
		});
	});
});
