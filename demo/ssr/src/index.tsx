import { h, fragment, render, Component, Props, CSSStyle, WebComponents, useContext } from '../../..';
import jsdom from 'jsdom';

type MyProps = Props<MyComponent> & {
	style?: CSSStyle;
};

class MyComponent extends Component<MyProps> {
	render() {
		return (
			<div style={this.props?.style}>
				<h2>MyComponent</h2>
				Text ...
				{this.children}
			</div>
		);
	}
}

function main() {
	const dom = new jsdom.JSDOM();

	// 自定义 WebComponent 组件
	class MyWebComponent extends dom.window.HTMLElement {
		constructor() {
			super();
			this.attachShadow({ mode: 'open' });
			this.shadowRoot?.append(<h2>MyWebComponent</h2>);
		}
		connectedCallback() {
			this.shadowRoot?.append(<div>connectedCallback: {this.childNodes}</div>);
		}
	}
	// 注册并获得 WebComponent 组件的包装器类型，
	// register 方法会根据类名自动生成组件的标签名（my-web-component）
	// 既可以使用标签名，也可以使用包装器类型来使用组件
	const ComponentWrapper = WebComponents.register(MyWebComponent);

	useContext(dom.window, () => {
		render(() => {
			return (
				<>
					<div>
						<h2>SSR test</h2>
					</div>
					<MyComponent>Component children part</MyComponent>
					<ComponentWrapper style={{ fontSize: '20pt', color: 'green' }}>
						{[1, 2, 3, 4].map((i) => `text${i}`).join(',')}
					</ComponentWrapper>
					<my-web-component>{[1, 2, 3, 4].map((i) => `text${i}`).join(',')}</my-web-component>
				</>
			);
		});
	});
	console.log(dom.serialize());
}

main();
