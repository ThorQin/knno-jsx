import { h, fragment, render, JSXChild, JSXComponent, Props, CSSStyle, WebComponents } from '../..';

// 自定义组件
type MyProps = Props<MyComponent> & {
	style?: CSSStyle;
};

class MyComponent extends JSXComponent<MyProps> {
	render(attrs?: MyProps | undefined) {
		return (
			<div style={attrs?.style}>
				<h2>MyComponent</h2>
				Text ...
			</div>
		);
	}
}

// 自定义 WebComponent 组件
class MyWebComponent extends HTMLElement {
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

// 如果 WebComponent 组件的类名不符合命名规则，需要传递给 register 方法自定义的标签名
class 中文的组件 extends HTMLElement {
	constructor() {
		super();
		this.attachShadow({ mode: 'open' });
		this.shadowRoot?.append(
			<div>
				<h2>中文的组件</h2>
				文字内容...
			</div>
		);
	}
	connectedCallback() {
		this.shadowRoot?.append(<div>connectedCallback: {this.childNodes}</div>);
	}
}
WebComponents.register(中文的组件, 'chinese-component');

// 自定义函数组件，可以没有参数
function SimpleFunction() {
	return (
		<div>
			<h2>SimpleFunction</h2>
			<p>p1</p>
			<p>p2</p>
		</div>
	);
}

// 自定义函数组件
type Prop = {
	test?: string;
	style?: string | CSSStyle;
};
function FurtherFunction(props: Prop, children: JSXChild[]) {
	return (
		<div name={props.test} style={props.style}>
			<h2>FurtherFunction</h2>
			Children: {children}
			<hr />
		</div>
	);
}

render(() => {
	return (
		<div style={{ fontSize: '16pt' }} ref={(d) => console.log(d.innerHTML)}>
			普通文字
			<br />
			{'特殊符号的文字： > - < - &'}
			<ComponentWrapper
				style={{ fontSize: '20pt', color: 'green' }}
				ref={(el) => {
					console.log(el);
				}}
			>
				{[1, 2, 3, 4].map((i) => `text${i}`).join(',')}
			</ComponentWrapper>
			<chinese-component style={{ fontSize: '30pt' }}>
				{[1, 2, 3, 4].map((i) => (
					<span style="padding: 0.5em; font-size: 12pt">span{i}</span>
				))}
			</chinese-component>
			<SimpleFunction />
			<FurtherFunction style={{ fontSize: '18pt' }}>
				{[1, 2, 3, 4].map((i) => (
					<button>button{i}</button>
				))}
			</FurtherFunction>
			<MyComponent style={{ fontSize: '20pt', color: 'red' }} ref={(m) => console.log('jsx component:', m)} />
		</div>
	);
}, '#root');
