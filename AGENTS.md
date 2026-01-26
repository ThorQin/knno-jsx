# @knno/jsx 项目说明

## 项目概述

`@knno/jsx` 是一个轻量级的 JSX 运行时库，设计用于简化 DOM 操作。与传统的 React 不同，这个库没有虚拟 DOM，直接操作真实的 DOM 元素，提供了一种更轻量、更直接的 UI 构建方式。

### 主要特性

- **无虚拟 DOM**：直接操作 DOM，性能开销更小
- **TypeScript 支持**：完整的类型定义，包括 HTML、SVG 和 MathML 元素
- **多种组件模式**：支持类组件、函数组件和 WebComponent
- **SSR 支持**：可用于服务端渲染（如配合 jsdom）
- **命名空间支持**：处理 SVG 和 MathML 标签冲突
- **事件处理**：完整的事件映射和处理机制

### 技术栈

- **语言**: TypeScript 5.7+
- **构建工具**: TypeScript Compiler (tsc)
- **代码质量**: ESLint + Prettier + Biome
- **包管理**: npm
- **目标环境**: Node.js >= 20.9.0

### 项目结构

```
knno-jsx/
├── src/                    # 源代码目录
│   ├── component.ts        # 组件基类和生命周期
│   ├── context.ts          # 上下文管理
│   ├── eventMap.ts         # 事件类型映射
│   ├── factory.ts          # JSX 工厂函数
│   ├── index.ts            # 主入口文件
│   ├── jsx-runtime.ts      # JSX 运行时
│   ├── namespace.ts        # 命名空间处理
│   ├── types.ts            # TypeScript 类型定义
│   └── utils.ts            # 工具函数
├── demo/                   # 示例项目
│   ├── browser/            # 浏览器端示例
│   └── server/             # 服务端示例
├── dist/                   # 编译输出目录
├── package.json            # 项目配置
├── tsconfig.json           # TypeScript 配置
├── eslint.config.mjs       # ESLint 配置
├── biome.jsonc             # Biome 配置
└── .prettierrc.json        # Prettier 配置
```

## 构建和运行

### 安装依赖

```bash
npm install
```

### 构建项目

```bash
# 清理并构建 ESM 和 CJS 版本
npm run build

# 仅构建 ESM 版本
npm run build:esm

# 仅构建 CJS 版本
npm run build:cjs

# 构建调试版本（包含 sourceMap）
npm run build-debug:esm
npm run build-debug:cjs
```

### 运行示例

```bash
# 构建所有示例
npm run build:demo

# 启动浏览器示例开发服务器
npm run start

# 调试模式（带热重载）
npm run debug

# 监听文件变化
npm run watch
```

### 发布前准备

```bash
npm run prepublishOnly
```

## 开发规范

### 代码风格

项目使用 ESLint、Prettier 和 Biome 进行代码格式化和检查：

- **缩进**: 使用 Tab，宽度为 2
- **行宽**: Biome 配置为 100，Prettier 配置为 120（以 Prettier 为主）
- **引号**: 单引号
- **分号**: 必须使用分号
- **尾随逗号**: ES5 风格
- **换行符**: Unix 风格（LF）

### TypeScript 配置

- **目标版本**: ESNext
- **模块系统**: NodeNext
- **严格模式**: 启用所有严格检查
- **JSX**: 使用 `react-jsx` 模式，导入源为 `.`
- **类型声明**: 自动生成 `.d.ts` 文件
- **源码映射**: 默认关闭，调试模式开启

### 命名约定

- **类组件**: 使用 PascalCase（如 `MyComponent`）
- **函数组件**: 使用 PascalCase（如 `MyFunction`）
- **变量和函数**: 使用 camelCase
- **常量**: 使用 UPPER_SNAKE_CASE
- **接口和类型**: 使用 PascalCase

### 组件开发规范

1. **类组件**: 必须继承 `Component` 类并实现 `render` 方法
2. **函数组件**: 接收 props 参数并返回 JSX 元素
3. **Props 类型**: 使用 `Props<T>` 泛型类型定义组件 props
4. **样式**: 使用 `CSSStyle` 类型（来自 csstype）
5. **事件处理**: 使用事件映射中定义的事件类型

### 测试规范

- TODO: 添加测试框架和测试命令

### Git 提交规范

根据项目历史，提交信息应简洁明了，使用英文：
- `dev`: 日常开发
- `Add comments and optimize...`: 添加注释和优化
- `Modify the ... behavior to align it with React.`: 修改行为以对齐 React

### 忽略文件

- `dist/`: 编译输出目录
- `demo/dist/`: 示例编译输出
- `node_modules/`: 依赖包

## 核心概念

### JSX 工厂函数

项目提供两种 JSX 配置方式：

1. **新方式（推荐）**:
```json
{
  "jsx": "react-jsx",
  "jsxImportSource": "@knno/jsx"
}
```

2. **旧方式**:
```json
{
  "jsx": "react",
  "jsxFactory": "h",
  "jsxFragmentFactory": "fragment"
}
```

### 渲染机制

使用 `render()` 函数将 JSX 渲染到 DOM：

```tsx
import { render } from '@knno/jsx';

// 渲染到 body
render(() => <div>Hello world!</div>);

// 渲染到指定容器
render(() => <div>Hello world!</div>, '#app');
```

### 组件类型

1. **类组件**: 继承 `Component`，支持生命周期和状态管理
2. **函数组件**: 纯函数，接收 props 返回 JSX
3. **WebComponent**: 包装原生 Web Components

### 事件处理

使用 `on` 前缀的事件处理器，支持事件捕获（`on...Capture`）：

```tsx
<button onClick={() => console.log('clicked')}>
  Click me
</button>
```

### 命名空间

处理 SVG 和 MathML 标签冲突：

```tsx
import { NS } from '@knno/jsx';

NS.svg(() => (
  <svg>
    <title>SVG title</title>
  </svg>
))
```

## 常见任务

### 添加新的 HTML 元素类型

在 `src/types.ts` 的 `HTMLIntrinsicElements` 接口中添加新元素定义。

### 添加新的事件类型

在 `src/eventMap.ts` 中添加事件映射。

### 创建新组件

```tsx
import { Component, Props } from '@knno/jsx';

type MyProps = Props<MyComponent> & {
  // 自定义 props
};

class MyComponent extends Component<MyProps> {
  render() {
    return <div>{/* JSX 内容 */}</div>;
  }
}
```

### SSR 集成

使用 `useContext` 配合 jsdom 或其他 DOM 环境：

```tsx
import { useContext, render } from '@knno/jsx';
import { JSDOM } from 'jsdom';

const dom = new JSDOM();
useContext(dom.window, () => {
  render(() => <App />);
});
```

## 注意事项

1. **无虚拟 DOM**: 组件更新会直接操作 DOM，需要注意性能影响
2. **TypeScript 严格模式**: 所有代码必须通过严格类型检查
3. **Node.js 版本**: 需要 Node.js >= 20.9.0
4. **构建前清理**: 每次构建前会自动清理 `dist` 目录
5. **双模块输出**: 同时输出 ESM 和 CJS 格式以支持不同环境

## 相关资源

- **仓库**: https://gitee.com/thor.qin/knno-jsx.git
- **许可证**: MIT
- **作者**: Thor Qin
