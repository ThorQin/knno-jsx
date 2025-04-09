/* eslint-disable @typescript-eslint/no-explicit-any */
import { context } from './context';
import { jsxs } from './jsx-runtime';
import { ObjectProps, BaseElement, ElementProps } from './types';

const EL = Symbol();
/**
 * Base class of custom component
 */
export abstract class Component<
	P extends ObjectProps<C>,
	C extends Component<P> = any,
	E extends BaseElement = BaseElement,
> {
	private [EL]?: E;
	get el(): E {
		if (!this[EL]) {
			this[EL] = this.render() as E;
		}
		return this[EL];
	}
	/**
	 * Update element, rerender and replace element.
	 */
	protected update() {
		const el = this.render() as E;
		if (this[EL] && this[EL].parentElement) {
			this[EL].parentElement.replaceChild(el, this[EL]);
		}
		this[EL] = el;
	}
	constructor(protected readonly props: P) {}
	/**
	 * Render and return root element of the component.
	 */
	protected abstract render(): Node;
}

type ElementConstructor<T extends HTMLElement> = new () => T;

export const WebComponents = {
	register<P = Record<string, any>, T extends HTMLElement = HTMLElement>(
		constructor: ElementConstructor<T>,
		name: `${string}-${string}`
	) {
		const tag = name.startsWith('-') ? name.slice(1) : name;
		context?.customElements.define(tag, constructor);
		return function (props: ElementProps<T> & P) {
			return jsxs(tag, props);
		};
	},
};
