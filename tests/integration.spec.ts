/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { signalArray } from '../src/signal-array.js';
import { signal, effect } from '../src/signal.js';
import { useContext } from '../src/context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('Integration Tests', () => {
	describe('Reactive list rendering', () => {
		test('Render list from signal array', () => {
			useContext(dom.window as any, () => {
				const items = signalArray(['Apple', 'Banana', 'Cherry']);
				const ul = document.createElement('ul');

				// Simulate rendering
				for (let i = 0; i < items.length(); i++) {
					const li = document.createElement('li');
					li.textContent = items.at(i);
					ul.appendChild(li);
				}

				expect(ul.children.length).toBe(3);
				expect(ul.children[0].textContent).toBe('Apple');
				expect(ul.children[1].textContent).toBe('Banana');
				expect(ul.children[2].textContent).toBe('Cherry');
			});
		});

		test('Add item to list', () => {
			useContext(dom.window as any, () => {
				const items = signalArray(['Apple', 'Banana']);
				const ul = document.createElement('ul');

				// Initial render
				for (let i = 0; i < items.length(); i++) {
					const li = document.createElement('li');
					li.textContent = items.at(i);
					ul.appendChild(li);
				}

				expect(ul.children.length).toBe(2);

				// Add item
				items.push('Cherry');

				// Re-render (simulated)
				ul.innerHTML = '';
				for (let i = 0; i < items.length(); i++) {
					const li = document.createElement('li');
					li.textContent = items.at(i);
					ul.appendChild(li);
				}

				expect(ul.children.length).toBe(3);
				expect(ul.children[2].textContent).toBe('Cherry');
			});
		});

		test('Remove item from list', () => {
			useContext(dom.window as any, () => {
				const items = signalArray(['Apple', 'Banana', 'Cherry']);
				const ul = document.createElement('ul');

				// Initial render
				for (let i = 0; i < items.length(); i++) {
					const li = document.createElement('li');
					li.textContent = items.at(i);
					ul.appendChild(li);
				}

				// Remove middle item
				items.splice(1, 1);

				// Re-render (simulated)
				ul.innerHTML = '';
				for (let i = 0; i < items.length(); i++) {
					const li = document.createElement('li');
					li.textContent = items.at(i);
					ul.appendChild(li);
				}

				expect(ul.children.length).toBe(2);
				expect(ul.children[0].textContent).toBe('Apple');
				expect(ul.children[1].textContent).toBe('Cherry');
			});
		});
	});

	describe('Signal-driven DOM updates', () => {
		test('Text content updates with signal', async () => {
			await useContext(dom.window as any, async () => {
				const [text, setText] = signal('Hello');
				const div = document.createElement('div');

				// Simulate reactive binding
				effect(() => {
					div.textContent = text();
				});

				expect(div.textContent).toBe('Hello');

				setText('World');
				await new Promise(resolve => setTimeout(resolve, 0));

				expect(div.textContent).toBe('World');
			});
		});

		test('Class name updates with signal', async () => {
			await useContext(dom.window as any, async () => {
				const [isActive, setIsActive] = signal(false);
				const div = document.createElement('div');

				effect(() => {
					div.className = isActive() ? 'active' : 'inactive';
				});

				expect(div.className).toBe('inactive');

				setIsActive(true);
				await new Promise(resolve => setTimeout(resolve, 0));

				expect(div.className).toBe('active');
			});
		});

		test('Style updates with signal', async () => {
			await useContext(dom.window as any, async () => {
				const [color, setColor] = signal('red');
				const div = document.createElement('div');

				effect(() => {
					div.style.color = color();
				});

				expect(div.style.color).toBe('red');

				setColor('blue');
				await new Promise(resolve => setTimeout(resolve, 0));

				expect(div.style.color).toBe('blue');
			});
		});

		test('Attribute updates with signal', async () => {
			await useContext(dom.window as any, async () => {
				const [href, setHref] = signal('/home');
				const a = document.createElement('a');

				effect(() => {
					a.setAttribute('href', href());
				});

				expect(a.getAttribute('href')).toBe('/home');

				setHref('/about');
				await new Promise(resolve => setTimeout(resolve, 0));

				expect(a.getAttribute('href')).toBe('/about');
			});
		});
	});

	describe('Conditional rendering', () => {
		test('Show/hide element based on signal', async () => {
			await useContext(dom.window as any, async () => {
				const [isVisible, setIsVisible] = signal(true);
				const container = document.createElement('div');

				effect(() => {
					container.innerHTML = '';
					if (isVisible()) {
						const span = document.createElement('span');
						span.textContent = 'Visible';
						container.appendChild(span);
					}
				});

				expect(container.children.length).toBe(1);
				expect(container.textContent).toBe('Visible');

				setIsVisible(false);
				await new Promise(resolve => setTimeout(resolve, 0));

				expect(container.children.length).toBe(0);
				expect(container.textContent).toBe('');
			});
		});

		test('Toggle between elements', async () => {
			await useContext(dom.window as any, async () => {
				const [mode, setMode] = signal<'a' | 'b'>('a');
				const container = document.createElement('div');

				effect(() => {
					container.innerHTML = '';
					const div = document.createElement('div');
					div.textContent = mode() === 'a' ? 'Mode A' : 'Mode B';
					container.appendChild(div);
				});

				expect(container.textContent).toBe('Mode A');

				setMode('b');
				await new Promise(resolve => setTimeout(resolve, 0));

				expect(container.textContent).toBe('Mode B');
			});
		});
	});

	describe('List operations with delete simulation', () => {
		test('Delete items sequentially', () => {
			useContext(dom.window as any, () => {
				const items = signalArray(['a', 'b', 'c', 'd', 'e']);

				// Delete from end
				while (items.length() > 0) {
					items.pop();
				}

				expect(items.get()).toEqual([]);
				expect(items.length()).toBe(0);
			});
		});

		test('Delete items by index', () => {
			useContext(dom.window as any, () => {
				const items = signalArray(['a', 'b', 'c', 'd', 'e']);

				// Delete 'c' (index 2)
				items.splice(2, 1);
				expect(items.get()).toEqual(['a', 'b', 'd', 'e']);

				// Delete 'a' (index 0)
				items.splice(0, 1);
				expect(items.get()).toEqual(['b', 'd', 'e']);
			});
		});

		test('Delete duplicate items', () => {
			useContext(dom.window as any, () => {
				const items = signalArray(['a', 'a', 'b', 'b', 'c']);

				// Remove one 'a'
				const idx = items.get().indexOf('a');
				items.splice(idx, 1);
				expect(items.get()).toEqual(['a', 'b', 'b', 'c']);

				// Remove one 'b'
				const idx2 = items.get().indexOf('b');
				items.splice(idx2, 1);
				expect(items.get()).toEqual(['a', 'b', 'c']);
			});
		});

		test('Delete and add items', () => {
			useContext(dom.window as any, () => {
				const items = signalArray(['a', 'b']);

				// Delete 'a'
				items.splice(0, 1);
				expect(items.get()).toEqual(['b']);

				// Add 'c'
				items.push('c');
				expect(items.get()).toEqual(['b', 'c']);

				// Delete 'b'
				items.splice(0, 1);
				expect(items.get()).toEqual(['c']);

				// Add 'a' again
				items.push('a');
				expect(items.get()).toEqual(['c', 'a']);
			});
		});

		test('Clear and repopulate', () => {
			useContext(dom.window as any, () => {
				const items = signalArray([1, 2, 3, 4, 5]);

				// Clear
				items.splice(0, items.length());
				expect(items.get()).toEqual([]);

				// Repopulate
				items.push(10, 20, 30);
				expect(items.get()).toEqual([10, 20, 30]);
			});
		});
	});

	describe('Complex scenarios', () => {
		test('Todo list simulation', () => {
			useContext(dom.window as any, () => {
				interface Todo {
					id: number;
					text: string;
					done: boolean;
				}

				const todos = signalArray<Todo>([], (t) => t.id);
				let nextId = 1;

				// Add todos
				todos.push({ id: nextId++, text: 'Buy groceries', done: false });
				todos.push({ id: nextId++, text: 'Clean house', done: false });
				todos.push({ id: nextId++, text: 'Write code', done: true });

				expect(todos.length()).toBe(3);

				// Mark first as done
				todos.set(0, { ...todos.at(0), done: true });
				expect(todos.at(0).done).toBe(true);

				// Remove completed
				const remaining = todos.get().filter(t => !t.done);
				todos.splice(0, todos.length(), ...remaining);
				expect(todos.length()).toBe(1);
				expect(todos.at(0).text).toBe('Clean house');
			});
		});

		test('Counter with reactive display', async () => {
			await useContext(dom.window as any, async () => {
				const [count, setCount] = signal(0);
				const display = document.createElement('span');

				effect(() => {
					display.textContent = String(count());
				});

				expect(display.textContent).toBe('0');

				// Increment
				for (let i = 0; i < 5; i++) {
					setCount(count() + 1);
					await new Promise(resolve => setTimeout(resolve, 0));
				}

				expect(display.textContent).toBe('5');
			});
		});

		test('Dynamic list with filtering', () => {
			useContext(dom.window as any, () => {
				const items = signalArray(['apple', 'banana', 'cherry', 'avocado', 'blueberry']);
				const [filter, setFilter] = signal('a');

				// Simulate filtered rendering
				const renderFiltered = () => {
					const f = filter();
					return items.get().filter(item => item.startsWith(f));
				};

				expect(renderFiltered()).toEqual(['apple', 'avocado']);

				setFilter('b');
				expect(renderFiltered()).toEqual(['banana', 'blueberry']);

				setFilter('c');
				expect(renderFiltered()).toEqual(['cherry']);
			});
		});
	});
});
