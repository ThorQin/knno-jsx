/* eslint-disable @typescript-eslint/no-explicit-any */
import { getContext } from '@context';
import { jsxs } from './jsx-runtime.js';
import type { BaseElement, ElementProps, ObjectProps } from './types.js';

const EL = Symbol();

export type Fn<T> = Omit<
	{
		// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
		[K in keyof T as NonNullable<T[K]> extends Function ? K : never]: T[K];
	},
	'ref'
>;

// eslint-disable-next-line @typescript-eslint/no-unsafe-function-type
function isFunction(value: unknown): value is Function {
	return typeof value === 'function';
}

/**
 * Base class of custom component
 */
export abstract class Component<
	P extends ObjectProps<C>,
	C extends Component<P> = any,
	E extends BaseElement = BaseElement,
> {
	private [EL]?: E;
	/**
	 * Get the rendered root element. Lazily renders on first access.
	 *
	 * The component is rendered once when `el` is first accessed, and the result is cached.
	 * Subsequent accesses return the cached element.
	 * To re-render, use {@link update}.
	 */
	get el(): E {
		if (!this[EL]) {
			this[EL] = this.render() as E;
		}
		return this[EL];
	}
	/**
	 * Re-render the component and replace the old DOM element entirely.
	 *
	 * **Warning**: This performs a full DOM replacement, not a diff-based update.
	 * All child elements will be recreated, and event listeners will be re-attached.
	 * This is different from React's virtual DOM reconciliation.
	 *
	 * **Recommendations**:
	 * - For simple content updates (text, attributes), this method is acceptable.
	 * - For complex components, **component implementors should provide custom partial update methods**
	 *   instead of calling `update()` to re-render the entire component.
	 * - **Component users should avoid calling this method directly**; prefer using the
	 *   partial update methods exposed by the component.
	 *
	 * @example
	 * ```tsx
	 * // Good: Simple component, full update is fine
	 * class Counter extends Component<CounterProps> {
	 *   count = 0;
	 *   render() { return <div>{this.count}</div>; }
	 *   increment() { this.count++; this.update(); }
	 * }
	 *
	 * // Better: Complex component with partial update
	 * class UserCard extends Component<UserCardProps> {
	 *   nameEl?: HTMLElement;
	 *   render() {
	 *     return (
	 *       <div>
	 *         <span ref={el => this.nameEl = el}>{this.props.name}</span>
	 *         <img src={this.props.avatar} />
	 *       </div>
	 *     );
	 *   }
	 *   // Partial update: only update the name text
	 *   updateName(name: string) {
	 *     if (this.nameEl) this.nameEl.textContent = name;
	 *   }
	 * }
	 * ```
	 */
	protected update() {
		const el = this.render() as E;
		if (this[EL]?.parentElement) {
			this[EL].parentElement.replaceChild(el, this[EL]);
		}
		this[EL] = el;
	}
	constructor(protected readonly props: P) {}
	/**
	 * Render and return root element of the component.
	 */
	protected abstract render(): Node;

	/**
	 * Set property of the component(this.props).
	 * @param key - Property name
	 * @param value - Property value
	 * @returns - This component
	 */
	set<K extends keyof Fn<P>>(key: K, value: P[K]): this {
		this.props[key] = value;
		return this;
	}

	/**
	 * Call a method from props with `this` bound to the component instance.
	 *
	 * Useful for invoking callback props where the callback needs access to component state.
	 * If the prop is not a function, returns `undefined`.
	 *
	 * @example
	 * ```tsx
	 * type MyProps = ObjectProps<MyComponent> & {
	 *   onAction?: (this: MyComponent, value: number) => void;
	 * };
	 *
	 * class MyComponent extends Component<MyProps> {
	 *   triggerAction() {
	 *     // `this` inside onAction will be bound to MyComponent
	 *     this.call('onAction', 42);
	 *   }
	 * }
	 * ```
	 *
	 * @param method - Method name from props
	 * @param argc - Arguments to pass to the method
	 * @returns Return value of the method, or undefined if not a function
	 */
	protected call<K extends keyof Fn<P>>(
		method: K,
		...argc: Parameters<P[K]>
	): ReturnType<P[K]> | undefined {
		const fn = this.props[method] as unknown;
		if (isFunction(fn)) {
			return fn.call(this, ...argc);
		}
		return;
	}
}

type ElementConstructor<T extends HTMLElement> = new () => T;
type Connectable<T> = {
	onConnected?: (this: T) => void;
	onDisconnected?: (this: T) => void;
};

function register<P = object, T extends HTMLElement = HTMLElement>(
	cstor: ElementConstructor<T>,
	name: `${string}-${string}`,
	extend?: string,
): (props: ElementProps<T> & P) => T {
	const tag = name.startsWith('-') ? name.slice(1) : name;
	let options: ElementDefinitionOptions | undefined;
	if (extend) {
		options = { extends: extend };
	}
	getContext()?.customElements.define(tag, cstor, options);
	const createTag = extend ?? tag;
	return (props: ElementProps<T> & P & { is?: string }): T => {
		if (extend) {
			props.is = tag;
		}
		return jsxs(createTag, props) as T;
	};
}

type WebComponents = {
	/**
	 * Register a custom element class and get a JSX wrapper function.
	 *
	 * @example
	 * ```tsx
	 * class MyElement extends HTMLElement { ... }
	 * const MyWC = WebComponents.register(MyElement, 'my-element');
	 * // Usage: <MyWC prop="value">children</MyWC>
	 * ```
	 *
	 * @param cstor - Custom element class (must extend HTMLElement)
	 * @param name - Tag name, must contain a hyphen (e.g., 'my-element')
	 * @param extend - Optional built-in element to extend (e.g., 'div')
	 * @returns JSX wrapper function for creating the element
	 */
	register<P = object, T extends HTMLElement = HTMLElement>(
		cstor: ElementConstructor<T>,
		name: `${string}-${string}`,
		extend?: string,
	): (props: ElementProps<T> & P) => T;

	/**
	 * Register a simple custom element by tag name only.
	 * Automatically generates connected/disconnected lifecycle events.
	 *
	 * @example
	 * ```tsx
	 * const MyWC = WebComponents.register('my-element');
	 * <MyWC onConnected={() => console.log('connected')} />
	 * ```
	 *
	 * @param name - Tag name, must contain a hyphen (e.g., 'my-element')
	 * @param extend - Optional built-in element to extend (e.g., 'div')
	 * @returns JSX wrapper function with onConnected/onDisconnected event support
	 */
	register<T extends HTMLElement = HTMLElement>(
		name: `${string}-${string}`,
		extend?: string,
	): (props: ElementProps<T> & Connectable<T>) => T;

	/**
	 * Wrap a built-in element with connected/disconnected lifecycle events.
	 *
	 * @example
	 * ```tsx
	 * const MyDiv = WebComponents.wrapElementWithLifecycle('div', 'lifecycle-div');
	 * <MyDiv onConnected={() => console.log('connected')} />
	 * ```
	 *
	 * @param extend - Built-in element tag name to extend (e.g., 'div', 'button')
	 * @param name - Optional custom tag name (default: 'knno-{extend}')
	 * @returns JSX wrapper function with onConnected/onDisconnected event support
	 */
	wrapElementWithLifecycle<
		K extends keyof HTMLElementTagNameMap,
		T extends BaseElement = HTMLElementTagNameMap[K],
	>(extend: K, name?: `${string}-${string}`): (props: ElementProps<T> & Connectable<T>) => T;
};

export const WebComponents: WebComponents = {
	register<P = object, T extends HTMLElement = HTMLElement>(
		cstorOrName: ElementConstructor<T> | `${string}-${string}`,
		name?: `${string}-${string}`,
		extend?: string,
	): (props: ElementProps<T> & P) => T {
		let cstor: ElementConstructor<T>;
		if (typeof cstorOrName === 'string') {
			name = cstorOrName;
			class ExtendedElement extends HTMLElement {
				connectedCallback() {
					this.dispatchEvent(new CustomEvent('connected'));
				}
				disconnectedCallback() {
					this.dispatchEvent(new CustomEvent('disconnected'));
				}
			}
			cstor = ExtendedElement as unknown as ElementConstructor<T>;
		} else {
			cstor = cstorOrName;
		}
		return register(cstor, name ?? `knno-${cstor.name}`, extend);
	},

	wrapElementWithLifecycle<
		K extends keyof HTMLElementTagNameMap,
		T extends BaseElement = HTMLElementTagNameMap[K],
	>(extend: K, name?: `${string}-${string}`): (props: ElementProps<T> & Connectable<T>) => T {
		const ctx = getContext();
		const tmpElem = ctx ? ctx.document.createElement(extend) : undefined;
		const cstor = tmpElem?.constructor as (new () => HTMLElement) | undefined;
		if (!cstor) {
			throw new Error(`Can extend ${extend} in current context`);
		}
		class ExtendedElement extends cstor {
			connectedCallback() {
				this.dispatchEvent(new CustomEvent('connected'));
			}
			disconnectedCallback() {
				this.dispatchEvent(new CustomEvent('disconnected'));
			}
		}
		return this.register(ExtendedElement, name ?? `knno-${extend}`, extend) as unknown as (
			props: ElementProps<T>,
		) => T;
	},
};
