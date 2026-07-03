/** @vitest-environment jsdom */
import { describe, expect, test } from 'vitest';
import { Component } from '../src/component.js';
import { signal } from '../src/signal/signal.js';
import { useWindowContext } from '../src/window-context-node.js';

const { JSDOM } = require('jsdom');
const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>', { url: 'http://localhost' });

describe('Component', () => {
	describe('Class Component', () => {
		test('Create simple component', () => {
			useWindowContext(dom.window as any, () => {
				class MyComponent extends Component {
					render() {
						const div = document.createElement('div');
						div.textContent = 'Hello from component';
						return div;
					}
				}

				const component = new MyComponent({});
				const result = component.render();
				expect(result).toBeInstanceOf(HTMLDivElement);
				expect(result.textContent).toBe('Hello from component');
			});
		});

		test('Component with props', () => {
			useWindowContext(dom.window as any, () => {
				interface MyProps {
					name: string;
				}

				class Greeting extends Component<MyProps> {
					render() {
						const div = document.createElement('div');
						div.textContent = `Hello, ${this.props.name}!`;
						return div;
					}
				}

				const component = new Greeting({ name: 'World' });
				const result = component.render();
				expect(result.textContent).toBe('Hello, World!');
			});
		});

		test('Component with children', () => {
			useWindowContext(dom.window as any, () => {
				interface ContainerProps {
					children?: any[];
				}

				class Container extends Component<ContainerProps> {
					render() {
						const div = document.createElement('div');
						div.className = 'container';
						if (this.props.children) {
							for (const child of this.props.children) {
								if (child instanceof Node) {
									div.appendChild(child);
								} else {
									div.appendChild(document.createTextNode(String(child)));
								}
							}
						}
						return div;
					}
				}

				const child1 = document.createElement('span');
				child1.textContent = 'Child 1';
				const child2 = document.createElement('span');
				child2.textContent = 'Child 2';

				const component = new Container({ children: [child1, child2] });
				const result = component.render();
				expect(result.className).toBe('container');
				expect(result.children.length).toBe(2);
			});
		});

		test('Component with signal state', () => {
			useWindowContext(dom.window as any, () => {
				class Counter extends Component {
					private count = signal(0);

					render() {
						const div = document.createElement('div');
						div.textContent = String(this.count[0]());
						return div;
					}

					increment() {
						this.count[1](this.count[0]() + 1);
					}
				}

				const counter = new Counter({});
				const result = counter.render();
				expect(result.textContent).toBe('0');

				counter.increment();
				expect(counter.count[0]()).toBe(1);
			});
		});
	});

	describe('Function Component', () => {
		test('Function component returns element', () => {
			useWindowContext(dom.window as any, () => {
				const MyComponent = (props: { text: string }) => {
					const div = document.createElement('div');
					div.textContent = props.text;
					return div;
				};

				const result = MyComponent({ text: 'Hello' });
				expect(result).toBeInstanceOf(HTMLDivElement);
				expect(result.textContent).toBe('Hello');
			});
		});

		test('Function component with default props', () => {
			useWindowContext(dom.window as any, () => {
				const MyComponent = (props: { text?: string }) => {
					const div = document.createElement('div');
					div.textContent = props.text ?? 'Default';
					return div;
				};

				const result = MyComponent({});
				expect(result.textContent).toBe('Default');
			});
		});
	});
});
