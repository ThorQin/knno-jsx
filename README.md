# 轻量级 JSX 工具库

这是一个小型工具包，用于简化 DOM 操作。

## 安装
```bash
npm install your-library-name # 请替换为实际的库名
```

## 用法

### 引入库
```typescript
import { h, fragment, render, BaseElement, JSXChild, JSXComponent, Props, CSSStyle, WebComponents } from 'your-library-name';
```

### 创建自定义组件
```typescript
type MyProps = Props<MyComponent> & {
  style?: CSSStyle;
};

class MyComponent extends JSXComponent<MyProps> {
  render(attrs?: MyProps | undefined): BaseElement {
    return <div style={attrs?.style}>MyComponent</div>;
  }
}
```

### 创建 Web Component
```typescript
class MyWebComponent extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot?.append(<div>MyWebComponent</div>);
  }
  connectedCallback() {
    this.shadowRoot?.append(
      <>
        <div>connectedCallback</div>
        {this.childNodes}
      </>
    );
  }
}
const WCWrapper = WebComponents.register(MyWebComponent);
```

### 使用组件
```typescript
render(() => {
  return (
    <div style={{ fontSize: '16pt' }} ref={(d) => console.log(d.innerHTML)}>
      {'> - < - & - # - &amp;'}
      <input type="text" value="" />
      <MyFunction test="abc">
        {[1, 2, 3, 4].map((i) => (
          <span sss>span: {i}</span>
        ))}
      </MyFunction>
      <MyFunction2 />
      {[1, 2, 3, 4].map((i) => (
        <span>span: {i}</span>
      ))}
      <my-web-component style={{ color: 'red' }} ref={(m) => console.log('web component:', m)}>
        <div>hahah</div>
      </my-web-component>
      <WCWrapper
        style={{ fontSize: '20pt', color: 'green' }}
        ref={(el) => {
          console.log(el);
        }}
      />
      <MyComponent style={{ fontSize: '20pt' }} ref={(m) => console.log('jsx component:', m)} />
      <chinese-component></chinese-component>
    </div>
  );
}, '#root');
```

## 与 JSDOM 一起使用（SSR）
在服务器端渲染（SSR）场景中，可以使用 JSDOM 来模拟浏览器环境。以下是一个简单的示例：
```typescript
import { JSDOM } from 'jsdom';
import { render } from 'your-library-name';

const dom = new JSDOM('<!DOCTYPE html><html><body><div id="root"></div></body></html>');
global.window = dom.window;
global.document = dom.window.document;

render(() => {
  return <div>Server Side Rendering</div>;
}, '#root');

console.log(dom.serialize());
```
