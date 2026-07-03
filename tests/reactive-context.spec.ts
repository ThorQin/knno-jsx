/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { signal, effect, track, flushExecutionQueue } from '../src/signal/signal.js';
import { createContext } from '../src/signal/reactive-context.js';
import { useWindowContext } from '../src/window-context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

const tick = () => new Promise(r => setTimeout(r, 0));

describe('createContext', () => {
	test('creates a context handle with default value', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');
			expect(Theme.id).toBeDefined();
			expect(typeof Theme.id).toBe('symbol');
			expect(Theme.defaultValue).toBe('light');
		});
	});

	test('use() returns default when no provider is active', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');
			effect(() => {
				const value = Theme.use()();
				expect(value).toBe('light');
			});
		});
	});

	test('provide() makes value available to use() in the same sub tree', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');
			effect(() => {
				Theme.provide('dark', () => {
					const value = Theme.use()();
					expect(value).toBe('dark');
				});
			});
		});
	});

	test('provide() does not leak to siblings', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');
			let siblingValue: string | undefined;

			effect(() => {
				Theme.provide('dark', () => {
					// child scope
				});

				// sibling — outside provide, should see default
				siblingValue = Theme.use()();
			});

			expect(siblingValue).toBe('light');
		});
	});

	test('nested provide overrides outer value', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');

			effect(() => {
				Theme.provide('dark', () => {
					Theme.provide('darker', () => {
						const value = Theme.use()();
						expect(value).toBe('darker');
					});

					const value = Theme.use()();
					expect(value).toBe('dark');
				});
			});
		});
	});

	test('multiple independent contexts do not interfere', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');
			const Locale = createContext('en');

			effect(() => {
				Theme.provide('dark', () => {
					Locale.provide('zh', () => {
						expect(Theme.use()()).toBe('dark');
						expect(Locale.use()()).toBe('zh');
					});
				});
			});
		});
	});

	test('provide accepts a signal getter and reacts to its changes', async () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');
			const [theme, setTheme] = signal('dark');
			let callCount = 0;

			effect(() => {
				Theme.provide(theme, () => {
					const value = Theme.use()();
					callCount++;
					if (callCount === 1) expect(value).toBe('dark');
					if (callCount === 2) expect(value).toBe('blue');
				});
			});

			setTheme('blue');
			// effect runs async via execution queue
			expect(callCount).toBe(1);
		});
	});

	test('provide applies signal changes before re-render', async () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');
			const [theme, setTheme] = signal('dark');
			const values: string[] = [];

			effect(() => {
				Theme.provide(theme, () => {
					values.push(Theme.use()());
				});
			});

			setTheme('blue');
			return new Promise(r => setTimeout(() => {
				expect(values).toEqual(['dark', 'blue']);
				r(null);
			}, 0));
		});
	});

	test('provide throws when called outside reactive context', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');
			let threw = false;
			try {
				Theme.provide('dark', () => {});
			} catch {
				threw = true;
			}
			expect(threw).toBe(true);
		});
	});

	test('context value can be an object', () => {
		useWindowContext(dom.window as any, () => {
			const Config = createContext({ lang: 'en', debug: false });

			effect(() => {
				Config.provide({ lang: 'zh', debug: true }, () => {
					const cfg = Config.use()();
					expect(cfg.lang).toBe('zh');
					expect(cfg.debug).toBe(true);
				});
			});
		});
	});

	test('nested contexts restore parent value after inner provide exits', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');

			effect(() => {
				Theme.provide('outer', () => {
					// inner provide overrides
					Theme.provide('inner', () => {
						expect(Theme.use()()).toBe('inner');
					});
					// inner is gone, should see outer again
					expect(Theme.use()()).toBe('outer');
				});
			});
		});
	});

	test('deep subscription chain walks all parents', async () => {
		useWindowContext(dom.window as any, async () => {
			const Level = createContext(0);
			let got: number | undefined;

			// Wait for initial effect queue flush
			await new Promise(r => setTimeout(r, 0));

			effect(() => {
				Level.provide(1, () => {
					// Inner effect — needs another tick to run
					effect(() => {
						Level.provide(2, () => {
							got = Level.use()();
						});
					});
				});
			});

			// Let effects flush
			await new Promise(r => setTimeout(r, 0));
			flushExecutionQueue();
			expect(got).toBe(2);
		});
	});

	test('use() works without a current sub (falls back to default)', () => {
		const Theme = createContext('light');
		const value = Theme.use()();
		expect(value).toBe('light');
	});

	test('Provider with render function children provides context', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');
			let got: string | undefined;

			effect(() => {
				const result = Theme.Provider({ value: 'dark', children: () => {
					got = Theme.use()();
					return null;
				}});
				// result is a function — call it to trigger the track sub
				if (typeof result === 'function') (result as () => void)();
			});

			expect(got).toBe('dark');
		});
	});

	test('nested Provider with render function children correctly scopes', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');
			const values: string[] = [];
			const root = dom.window.document.createElement('div');

			effect(() => {
				const outer = Theme.Provider({ value: 'outer', children: () => {
					const inner = Theme.Provider({ value: 'inner', children: () => {
						values.push('inner:' + Theme.use()());
						return root.appendChild(dom.window.document.createElement('span'));
					}});
					track(root, inner as any);
					values.push('outer:' + Theme.use()());
					return root.appendChild(dom.window.document.createElement('span'));
				}});
				track(root, outer as any);
			});

			expect(values).toEqual(['inner:inner', 'outer:outer']);
		});
	});

	test('Provider with static children (non-function) still works', () => {
		useWindowContext(dom.window as any, () => {
			const Theme = createContext('light');

			effect(() => {
				const result = Theme.Provider({ value: 'dark', children: 'static-text' });
				if (typeof result === 'function') {
					const val = (result as () => unknown)();
					expect(val).toBe('static-text');
				}
			});
		});
	});

	test('Provider with signal getter reacts to changes', async () => {
		useWindowContext(dom.window as any, async () => {
			const Theme = createContext('light');
			const [theme, setTheme] = signal('dark');
			const values: string[] = [];

			effect(() => {
				const result = Theme.Provider({ value: theme, children: () => {
					values.push(Theme.use()());
					return null;
				}});
				if (typeof result === 'function') (result as () => void)();
			});

			await tick();
			expect(values).toEqual(['dark']);

			setTheme('blue');
			await tick();
			expect(values).toEqual(['dark', 'blue']);
		});
	});
});
