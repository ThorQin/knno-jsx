# @knno/jsx 项目说明

## 项目概述

`@knno/jsx` 是一个轻量级的 JSX 运行时库，设计用于简化 DOM 操作。与 React 不同，这个库没有虚拟 DOM，直接操作真实的 DOM 元素，提供了一种更轻量、更直接的 UI 构建方式。

### 主要特性

- **无虚拟 DOM**：直接操作 DOM，性能开销更小
- **TypeScript 支持**：完整的类型定义，包括 HTML、SVG 和 MathML 元素
- **多种组件模式**：支持类组件、函数组件和 WebComponent
- **SSR 支持**：可用于服务端渲染（如配合 jsdom）
- **命名空间支持**：处理 SVG 和 MathML 标签冲突
- **事件处理**：完整的事件映射和处理机制
- **响应式状态管理**：使用 signal 函数管理响应式状态

### 技术栈

- **语言**: TypeScript 6.0+
- **构建工具**: TypeScript Compiler (tsc)
- **代码质量**: Biome
- **包管理**: pnpm
- **目标环境**: Node.js >= 22.0.0


## 构建和运行

### 安装依赖

```bash
pnpm install
```

### 构建项目

```bash
# 清理并构建所有版本
pnpm run build
```

### 运行示例

```bash
# 构建所有示例
pnpm run build:demo

# 开发模式：监听框架源码变化 + 启动 demo 开发服务器
pnpm run dev
```

### 发布前准备

```bash
pnpm run prepublishOnly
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

### Git 提交规范

根据项目历史，提交信息应简洁明了，使用英文：
- `dev`: 日常开发
- `Add comments and optimize...`: 添加注释和优化
- `Modify the ... behavior to align it with React.`: 修改行为以对齐 React


### 行为规范

- **禁止未经明确许可就修改代码**：用户提问时只回答和分析，不要自作主张开始改代码
- **禁止未经明确许可就运行性能测试**：benchmark 测试每次需要较长时间（数十分钟），必须由用户决定是否执行
- **禁止未经明确许可就部署到 benchmark 项目**：不要自行修改 `frameworks/keyed/knno-jsx/` 下的 benchmark 配置或重新安装依赖
