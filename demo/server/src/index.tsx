import { Fragment, render, Component, type ObjectProps, type CSSStyle, WebComponents, useWindowContext } from '@knno/jsx';
import { parseHTML } from 'linkedom';
import { h } from '@knno/jsx';

const window = parseHTML('<html><body></body></html>');

// 自定义 WebComponent 组件
class MyWebComponent extends window.HTMLElement {
	constructor() {
		super();
		this.attachShadow({ mode: 'open' });
		this.shadowRoot?.append(<h2>MyWebComponent</h2> as Element);
	}
	connectedCallback() {
		console.log('MyWebComponent connectedCallback');
		this.shadowRoot?.append(<div>connectedCallback: {this.childNodes}</div> as Element);
	}
}

type MyProps = ObjectProps<MyComponent> & {
	style?: CSSStyle;
};

class MyComponent extends Component<MyProps> {
	render() {
		return (
			<div style={this.props.style}>
				<h2>MyComponent</h2>
				Text ...
				{this.props.children}
			</div>
		);
	}
}

useWindowContext(window, () => {
	const ComponentWrapper = WebComponents.register(MyWebComponent, 'my-web-component');

	render(() => {
		return (
			<Fragment>
				<div>
					<h2>SSR test</h2>
				</div>
				<MyComponent>Component children part</MyComponent>
				<ComponentWrapper style={{ fontSize: '20pt', color: 'green' }}>
					{[1, 2, 3, 4].map((i) => `text${i}`).join(',')}
				</ComponentWrapper>
				<my-web-component style="font-size: 40pt">{[1, 2, 3, 4].map((i) => `text${i}`).join(',')}</my-web-component>
			</Fragment>
		);
	});
});
console.log(window.document.documentElement.outerHTML);
