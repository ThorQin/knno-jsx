# @knno/jsx

## 简介
`@knno/jsx` 是一个用于简化 DOM 操作的小型工具包，提供了自定义组件、函数组件和 WebComponent 组件的创建和使用方法，同时支持 SSR。没有虚拟 DOM，完全依赖原生 DOM 操作，体积很小。

## 安装
```bash
npm install @knno/jsx
```

## 自定义组件
### 创建
自定义组件需要继承 `Component` 类，并实现 `render` 方法。以下是一个示例：
```typescript
import { h, Component, Props, CSSStyle } from '@knno/jsx';

type MyProps = Props<MyComponent> & {
  style?: CSSStyle;
};

class MyComponent extends Component<MyProps> {
  render() {
    return (
      <div style={this.props.style}>
        <h2>MyComponent</h2>
        Text...
      </div>
    );
  }
}
```

### 使用
在 JSX 中使用自定义组件：
```typescript
<MyComponent style={{ fontSize: '20pt', color: 'red' }} ref={(m) => console.log('jsx component:', m)} />
```

## 函数组件
### 创建
函数组件是一个普通的 JavaScript 函数，接受 `props` 和 `children` 作为参数，并返回一个 JSX 元素。以下是一个示例：
```typescript
import { h, Child } from '@knno/jsx';

type Prop = {
  name?: string;
  style?: string | CSSStyle;
};

function MyFunction(props: Prop, children: Child[]) {
  return (
    <div name={props.name} style={props.style}>
      <h2>MyFunction</h2>
      Children: {children}
    </div>
  );
}
```

### 使用
在 JSX 中使用函数组件：
```typescript
<MyFunction style={{ fontSize: '18pt' }}>
  {[1, 2, 3, 4].map((i) => (
    <button>button{i}</button>
  ))}
</MyFunction>
```

## WebComponent 组件
### 创建
WebComponent 组件是一个继承自 `HTMLElement` 的类，可以在构造函数中初始化 Shadow DOM，并在 `connectedCallback` 方法中处理组件连接到 DOM 的逻辑。以下是一个示例：
```typescript
import { WebComponents } from '@knno/jsx';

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

// 注册并获得 WebComponent 组件的包装器类型
const MyComponentWrapper = WebComponents.register(MyWebComponent, 'my-component');
```

### 使用
在 JSX 中使用 WebComponent 组件：
```typescript
<MyComponentWrapper
  style={{ fontSize: '20pt', color: 'green' }}
  ref={(el) => {
    // 这里 el 是 MyWebComponent 组件的实例
    console.log(el);
  }}
>
  {[1, 2, 3, 4].map((i) => `text${i}`).join(',')}
</MyComponentWrapper>
```
或使用 webcomponent 标签：
```typescript
<webcomponent style={{ fontSize: '20pt', color: 'green' }}>
  {[1, 2, 3, 4].map((i) => `text${i}`).join(',')}
</webcomponent>
```

## SSR 支持(用 jsdom 举例)
在服务器端渲染中，可以使用 `jsdom` 来模拟浏览器环境。以下是一个简单的示例：
```typescript
import { JSDOM } from 'jsdom';
import { render, h } from '@knno/jsx';

// 创建一个 jsdom 实例
const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>');

// 定义一个组件
function App() {
  return (
    <div>
      <h1>Hello, SSR!</h1>
    </div>
  );
}

// 渲染组件
useContext(dom.window, () => {
  render(() => <App />, '#root');
});


// 获取渲染后的 HTML
const html = dom.serialize();
console.log(html);
```

以上示例展示了如何使用 `@knno/jsx` 进行服务器端渲染。通过使用 `jsdom` 模拟浏览器环境，可以在服务器端渲染 JSX 组件，并将渲染后的 HTML 发送到客户端。
