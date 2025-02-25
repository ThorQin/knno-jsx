import { context } from './context';
import { jsxs } from './jsx-runtime';
import { Props, BaseElement, ElementProps } from './types';

const EL = Symbol();
/**
 * Base class of custom component
 */
export abstract class Component<T extends Props<Component<T>>> {
	private [EL]?: BaseElement;
	get el(): BaseElement {
		if (!this[EL]) {
			this[EL] = this.render();
		}
		return this[EL];
	}
	/**
	 * Update element, rerender and replace element.
	 */
	protected update() {
		const el = this.render();
		if (this[EL] && this[EL].parentElement) {
			this[EL].parentElement.replaceChild(el, this[EL]);
		}
		this[EL] = el;
	}
	constructor(protected readonly props: T) {}
	/**
	 * Render and return root element of the component.
	 */
	abstract render(): BaseElement;
}

type ElementConstructor<T extends HTMLElement> = new () => T;

export const WebComponents = {
	register<T extends HTMLElement>(constructor: ElementConstructor<T>, name: `${string}-${string}`) {
		const tag = name.startsWith('-') ? name.slice(1) : name;
		context?.customElements.define(tag, constructor);
		return function (props: ElementProps<T>) {
			return jsxs(tag, props);
		};
	},
};
