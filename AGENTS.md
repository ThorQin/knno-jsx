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

## 响应式系统设计

### 核心架构

`@knno/jsx` 的响应式系统基于 **signal → subscription → DOM** 的单向数据流，无虚拟 DOM，直接操作真实 DOM。

### 关键概念

#### 1. Signal（信号）

响应式状态的基本单元，通过 `signal(initialValue)` 创建 `[getter, setter]` 元组。

```ts
const [count, setCount] = signal(0);
count();      // 读取值，自动追踪依赖
setCount(1);  // 设置值，触发更新
```

**带 EditorFactory 的信号**：支持细粒度更新操作。

```ts
const [getter, setter, editor] = signal(items, {
  push: (arr, item) => [arr.concat(item), { type: 'push', item }],
  remove: (arr, idx) => [arr.toSpliced(idx, 1), { type: 'remove', idx }],
  updateField: (arr, idx, key, value) => {
    const copy = structuredClone(arr);
    copy[idx][key] = value;
    return [copy, { type: 'updateField', idx, key, value, item: copy[idx] }];
  },
});

getter();          // 读取当前值
setter([]);        // 整体替换，触发所有订阅
editor.push(item); // 增量更新，只触发相关订阅
```

EditorFactory 的每个方法接收当前值并返回 `[新值, ChangeDescriptor]`，其中 `ChangeDescriptor` 描述变更类型，用于精确分发。

#### 2. Subscription（订阅）

通过 `track(owner, fn)` 创建订阅，`fn` 执行时访问的信号会自动关联到该订阅。

```ts
const [sub, result] = track(element, () => {
  return <div>{count()}</div>;  // count() 被追踪
});
```

**三种订阅模式**：

| 模式 | API | 触发条件 | 用途 |
|------|-----|----------|------|
| 标准广播 | `getter()` | 信号值变化即触发 | 整体更新 |
| 过滤订阅 | `getter({ filter: fn })` | filter 返回 true 才触发 | 条件更新（如 index 追踪） |
| 字段级订阅 | `getter({ itemRef: obj, key: 'name' })` | 仅该对象该字段变化时触发 | 精准更新 |

**订阅生命周期**：
- 创建：`track()` 或 `effect()`
- 更新：信号变化 → 加入执行队列 → 微任务批量执行
- 销毁：`destroy(container)` 递归清理

#### 3. ChangeDescriptor（变更描述）

信号更新时可携带变更描述，用于细粒度分发：

```ts
setter(newValue, { changed: { type: 'updateField', idx: 0, key: 'name' } });
```

执行队列支持**增量更新**：多个 `changed` 排队，订阅函数依次处理。`changed === undefined` 表示全量替换，清空历史队列。

#### 4. RenderCtx（渲染上下文）

订阅函数接收可选的 `ctx` 参数：

```ts
track(owner, (ctx) => {
  // ctx.changed: 变更描述（undefined 表示全量替换）
  // ctx.owner: 当前 owner 元素
  // ctx.skipUpdateDOM: 设为 true 时跳过框架 DOM 更新，自行管理
});
```

**skipUpdateDOM**：允许订阅函数完全控制 DOM 操作，适用于列表增量更新等场景。

### 数据结构

```ts
// 全局栈
ownerStack: Element[];          // 作用域主体栈（DOM 元素）
executionStack: Subscription[]; // 订阅执行栈

// 全局 Map
scopeMap: WeakMap<Element, Set<SignalGetter>>;          // owner → 关联的信号
subscriptionMap: WeakMap<SignalGetter, Set<Subscription>>; // 信号 → 订阅集合（standard + filter）
itemRefKeyedMap: WeakMap<object, Map<string, Set<Subscription>>>; // 对象引用 → 字段 → 订阅（字段级）
ownerSubscriptionMap: WeakMap<Element, Set<Subscription>>;        // owner → 订阅（字段级独立管理，不绑定父子关系）

// 执行队列
pendingQueue: Map<Subscription, ChangeDescriptor[]>;  // 订阅 → 变更描述列表
```

### 执行流程

```
信号 setter 被调用（或 editor 方法被调用）
    ↓
检查值是否变化（Object.is），editor 方法走 force 跳过
    ↓
更新内部值
    ↓
从 subscriptionMap 获取订阅集合，广播触发（standard + filter）
    ↓
从 itemRefKeyedMap 获取字段级订阅，精准触发（仅 updateField）
    ↓
对每个订阅调用 addToExecutionQueue(sub, changed)
    ↓
过滤检查（filter）→ 防自循环 → 父子去重 → 加入 pendingQueue
    ↓
queueMicrotask(flushExecutionQueue)
    ↓
微任务执行：遍历 pendingQueue，每个订阅按顺序处理其 changes
    ↓
executeSubscription(sub, changed)
    ↓
1. cleanChildren（清理子订阅）
2. 清理旧信号关联（signals、filter、itemRef）
3. 构造 ctx，重新执行 fn
4. 根据 ctx.skipUpdateDOM 决定是否调用 updateDOM
```

### 数组细粒度更新（array-signal.ts）

`arraySignal` 基于 EditorFactory 和 `each` 函数实现数组的增量更新。

#### arraySignal

```ts
const list = arraySignal([{ name: 'A', age: 10 }]);
// 等价于 signal(items, arrayEditor())

// 编辑操作
list[2].push({ name: 'B', age: 20 });    // 增量插入
list[2].pop(1);                           // 增量删除
list[2].insert(0, { name: 'C', age: 30 }); // 增量插入
list[2].remove(0);                         // 增量删除
list[2].update(0, { name: 'D', age: 40 }); // 替换整行
list[2].setField(0, 'name', (item) => { item.name = 'E' }); // 字段级更新
```

每个 editor 方法返回 `[新值, 变更描述]`，变更描述包含 `type`、`index`、`items`、`key` 等字段。

#### each（增量 DOM 渲染）

`each(getter, renderItem)` 是数组增量渲染的核心函数。它基于 `ctx.changed` 的 `type` 字段，分派到不同的增量逻辑：

```ts
const list = arraySignal([{ name: 'A', age: 10 }]);

<ul>
  {each(list[0], (item, field, index) => (
    <li>
      <span>{field('name', () => item.name)}</span>
      <span>{field('age', () => item.age)}</span>
      <span>{index()}</span>
    </li>
  ))}
</ul>

// 增量操作：只插入 DOM，不重渲染其他行
list[2].push({ name: 'B', age: 20 });
```

**each 的增量操作表**：

| 变更类型 | DOM 操作 | 其他行影响 |
|----------|----------|-----------|
| `push` | appendChild | 无 |
| `pop` | remove | 无 |
| `insert` | splice + before/appendChild | 无 |
| `remove` | splice + remove | 无 |
| `update` | replaceWith | 无 |
| `updateField` | 由 field 内部处理 | 无 |
| `replace`（默认） | 全量替换 | 全部 |

**核心设计**：
- `skipUpdateDOM = true`：each 自己管理 DOM，不让框架的 updateDOM 干扰
- `nodes[]` 数组：维护每个 item 对应的 DOM 节点，用于增量操作
- `each` 返回的函数就是 track 的 fn，接收 ctx 后根据 `ctx.changed` 分派

#### field（字段级订阅）

`field(key, innerGetter)` 是 `each` 提供的辅助函数，用于创建字段级精准订阅：

```ts
field('name', () => item.name)
// 返回一个函数，该函数：
// 1. 调用 getter({ itemRef: item, key: 'name' }) 注册字段级订阅
// 2. 返回 innerGetter() 的值
```

当 `editor.setField(0, 'name', (item) => { item.name = 'E' })` 被调用时：
1. setter 更新值，携带 `{ type: 'updateField', item, key: 'name' }`
2. setter 从 `itemRefKeyedMap` 找到该 item 的 name 字段订阅
3. 只触发该字段的订阅，其他单元格不受影响

#### index（索引追踪）

`index()` 用于追踪当前行在数组中的位置。它使用 `filter` 订阅：

```ts
const indexFn = () => {
  getter({
    filter: (changed) => {
      // 当插入/删除操作影响该行位置时，filter 返回 true
      const idx = nodes.indexOf(nodeRef.current!);
      if (c.type === 'insert' && c.index <= idx) return true;
      if (c.type === 'remove' && c.index < idx) return true;
      return false;
    },
  });
  return nodes.indexOf(nodeRef.current!);
};
```

这保证了当数组发生插入/删除时，受影响行的 index 自动更新。

### 销毁机制

```ts
destroy(container);  // 销毁容器下所有订阅
```

流程：
1. 遍历容器及子孙元素，从 `scopeMap` 收集信号
2. 从 `subscriptionMap` 和 `ownerSubscriptionMap` 找到订阅
3. 验证 owner 属于容器
4. 调用 `destroySubscription`：清理子订阅、断开信号、清理 filter/itemRef、执行 cleanup、从队列移除
5. 调用 `removeScopeElements`：清理 scopeMap 和 ownerSubscriptionMap
6. 清空容器 DOM

### 设计原则

1. **直接 DOM 操作**：无虚拟 DOM，性能开销更小
2. **三级粒度**：标准广播（整体）、过滤订阅（条件）、字段级（精准）
3. **增量更新**：EditorFactory + each 实现数组增删改的精准 DOM 操作
4. **批量执行**：微任务队列，去重（父子、自循环），避免重复渲染
5. **自动 GC**：WeakMap 存储，owner/信号/对象引用被 GC 后自动清理
6. **扩展性**：EditorFactory 支持自定义更新操作，适配任意数据结构
7. **自行管理 DOM**：`skipUpdateDOM` 模式让订阅函数完全控制 DOM 操作
