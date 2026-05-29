# Signal Options 扩展设计

## 背景

当前的响应式系统通过 `signal()` 创建信号，返回 `[getter, setter]` 元组：
- `getter()` 读取值并追踪依赖
- `setter(value)` 设置值并触发更新

这种设计对于简单值和对象的**整体更新**很有效，但对于**细粒度更新**（如数组元素的增删改、对象字段的单独更新）存在局限：

1. **数组更新问题**：整个数组作为一个信号，插入/删除/修改一行会导致整个列表重渲染
2. **字段级更新问题**：修改对象某个字段，会导致整个对象的重渲染

## 设计目标

1. 支持任意对象的细粒度更新（不局限于数组）
2. 用户可自定义增量更新逻辑
3. 保持 API 简洁，与现有 signal 设计风格一致
4. 订阅者可选择订阅特定类型的变更

## 核心设计

### Signal Options

`signal()` 函数接受可选的 `options` 参数，用户可以在其中定义任意方法：

```ts
const [getter, setter] = signal(initialValue, {
  // 用户自定义方法
  methodName: (dom: Element, ...args: any[]) => void,
  // 任意数量、任意名字的方法
});
```

### 自动方法绑定

`options` 中定义的方法会自动出现在 `getter` 和 `setter` 上：

```ts
getter.methodName(dom, ...args);  // 可调用
setter.methodName(dom, ...args);  // 可调用
```

### 方法订阅机制

订阅者可以注册对特定方法的关注：

```ts
getter.on('methodName', dom);  // 订阅 'methodName' 类型的变更
```

当 `methodName` 被调用时，只会触发订阅了该方法的订阅者，执行对应的增量更新逻辑。

## API 设计

### 信号创建

```ts
function signal<T, O extends Record<string, (dom: Element, ...args: any[]) => void>>(
  initialValue: T,
  options?: O
): SignalGetter<T> & SignalSetter<T> & O & {
  on(method: keyof O, dom: Element): void;
};

// 返回类型包含：
// - getter(): T              整体读取，追踪依赖
// - setter(value: T): void   整体设置，触发更新
// - options 里的所有方法     自定义增量更新
// - on(method, dom): void    注册方法订阅
```

### 使用示例

#### 数组场景

```tsx
const list = signal([{ name: 'A', age: 10 }], {
  push: (dom, item) => {
    dom.appendChild(renderRow(item));
  },
  pop: (dom) => {
    dom.lastChild?.remove();
  },
  insert: (dom, idx, item) => {
    const row = renderRow(item);
    if (idx === 0) dom.prepend(row);
    else dom.children[idx - 1]?.after(row);
  },
  remove: (dom, idx) => {
    dom.children[idx]?.remove();
  },
  updateField: (dom, idx, key, value) => {
    const row = dom.children[idx];
    if (row) updateCell(row, key, value);
  },
});

// 渲染
<ul ref={(ul) => list.on('push', ul) }>
  {() => list().map(item => <li>{item.name}</li>)}
</ul>

// 操作：增量更新，只触发相关订阅者
list.push(ul, { name: 'B', age: 20 });      // 只执行 push 方法
list.remove(ul, 0);                         // 只执行 remove 方法
list.updateField(ul, 0, 'name', 'New');     // 只执行 updateField 方法
```

#### 对象场景

```tsx
const user = signal({ name: 'John', age: 20 }, {
  updateName: (dom, name) => {
    dom.querySelector('.name').textContent = name;
  },
  updateAge: (dom, age) => {
    dom.querySelector('.age').textContent = age;
  },
});

// 渲染
<div ref={(d) => user.on('updateName', d) }>
  <span class="name">{() => user().name}</span>
  <span class="age">{() => user().age}</span>
</div>

// 操作
user.updateName(div, 'Jane');  // 只更新 name 字段
user.updateAge(div, 25);       // 只更新 age 字段
```

## 内部实现思路

### 数据结构

```ts
// 信号管理器（存储方法的订阅者）
type SignalManager<T, O> = {
  value: T;
  methodSubscribers: Map<keyof O, Set<Element>>;
  options: O;
};

// 使用 WeakMap 存储，信号 getter 作为 key
const signalManagers = new WeakMap<SignalGetter, SignalManager>();
```

### signal 函数实现

```ts
function signal<T, O extends Record<string, Function>>(initial: T, options?: O) {
  let value = initial;
  
  // 每个方法的订阅者集合
  const methodSubscribers = new Map<keyof O, Set<Element>>();
  
  // getter：整体读取 + 依赖追踪
  const getter = () => {
    // 现有的依赖追踪逻辑
    trackCurrentSubscription(getter);
    return value;
  };
  
  // setter：整体设置 + 触发更新
  const setter = (v: T) => {
    value = v;
    triggerUpdate(getter);
  };
  
  // on：注册方法订阅
  getter.on = (method: keyof O, dom: Element) => {
    if (!methodSubscribers.has(method)) {
      methodSubscribers.set(method, new Set());
    }
    methodSubscribers.get(method)!.add(dom);
  };
  
  // 绑定 options 方法到 getter 和 setter
  if (options) {
    for (const [name, fn] of Object.entries(options)) {
      const methodFn = (...args: any[]) => {
        // 获取订阅了该方法的 dom 集合
        const subscribers = methodSubscribers.get(name as keyof O);
        if (subscribers) {
          for (const dom of subscribers) {
            // 执行用户定义的方法，第一个参数是 dom
            (fn as any)(dom, ...args);
          }
        }
      };
      
      // 方法同时绑定到 getter 和 setter
      (getter as any)[name] = methodFn;
      (setter as any)[name] = methodFn;
    }
  }
  
  return getter as any;
}
```

### 方法调用流程

```
用户调用 getter.methodName(dom, args)
    ↓
查找 methodSubscribers.get('methodName')
    ↓
遍历订阅了 'methodName' 的 dom 集合
    ↓
对每个 dom 执行 options.methodName(dom, args)
    ↓
用户自定义的增量更新逻辑被执行
```

## 与现有系统的关系

### 整体更新 vs 细粒度更新

| 方式 | API | 效果 |
|------|-----|------|
| 整体更新 | `getter()` / `setter(value)` | 追踪整个值，变化时整体重渲染 |
| 细粒度更新 | `getter.on(method, dom)` + `getter.methodName(...)` | 只执行特定方法的增量更新 |

两种方式可以共存：
- 普通订阅通过 `getter()` 追踪整体变化
- 细粒度订阅通过 `getter.on()` 注册特定方法

### Subscription 类型扩展

可能需要扩展 Subscription 类型以支持方法订阅：

```ts
type Subscription = {
  // ...现有字段
  
  // 方法订阅（可选）
  _methodSub?: {
    signal: SignalGetter;
    method: string;
    dom: Element;
  };
};
```

## 设计优势

1. **完全灵活**：方法名、数量、逻辑完全由用户定义
2. **自动绑定**：无需手动注册，options 方法自动出现在 getter/setter
3. **细粒度订阅**：订阅者可选择关注特定方法，避免无关更新
4. **统一机制**：数组、对象、任意复杂结构都用同一套机制
5. **扩展性强**：未来可添加更多内置方法或约定

## 待讨论的问题

1. **方法参数设计**：第一个参数是否固定为 `dom`？还是让用户自由定义？
2. **DOM 引用传递**：`ref` 回调中传递 DOM，是否需要特殊处理？
3. **方法触发时机**：是否同时触发整体信号更新？
4. **取消订阅**：如何取消方法订阅？destroy 时自动取消？
5. **方法与信号值的同步**：方法执行后是否需要更新 signal 的值？
6. **嵌套结构**：数组元素本身是 signal 时如何处理？

## 实现优先级

1. Phase 1：基础 signal options 支持，方法自动绑定
2. Phase 2：`on()` 订阅机制，细粒度触发
3. Phase 3：与现有响应式系统的集成（Subscription 扩展）
4. Phase 4：数组专用封装（基于 signal options）