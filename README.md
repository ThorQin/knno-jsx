# @knno/jsx

[![npm version](https://img.shields.io/npm/v/@knno/jsx)](https://www.npmjs.com/package/@knno/jsx)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Node.js Version](https://img.shields.io/node/v/@knno/jsx)](https://nodejs.org)
[![Bundle Size](https://img.shields.io/bundlephobia/minzip/@knno/jsx)](https://bundlephobia.com/package/@knno/jsx)

**A lightweight JSX runtime with fine-grained reactivity — no virtual DOM, high performance.**

`@knno/jsx` compiles JSX to direct DOM operations and provides a signal-based reactive system for surgical UI updates. With the optional compile-time optimizer, it achieves near-native rendering speed while keeping JSX syntax natural and intuitive.

## Why @knno/jsx?

Most UI frameworks are either fully declarative (virtual DOM reconciliation) or fully imperative (raw DOM manipulation). `@knno/jsx` supports both paradigms simultaneously — reactive rendering and direct DOM manipulation coexist without conflict.

- **`ref` gives you the raw `HTMLElement`** — no proxy, no wrapper, pass it directly to D3/Monaco/Mapbox or any DOM library
- **`getter.value` reads without tracking** — safe in event handlers, `requestAnimationFrame`, and other imperative contexts
- **`skipUpdateDOM` opts out of framework DOM management** — subscribe to signal changes but control the DOM yourself (ideal for Canvas/WebGL)
- **No virtual DOM** — the framework never re-renders a subtree, so your direct DOM changes are never overwritten

Use reactive rendering for the easy parts (forms, lists, navigation), direct DOM for the hard parts (Canvas charts, drag animations, large table cell editing), and mix freely:

```tsx
const [data, setData] = signal(chartData);

render(() => {
  const canvas = <canvas width={800} height={600} />;

  // Reactive subscription, but DOM managed manually
  track(canvas as HTMLCanvasElement, ctx => {
    ctx.skipUpdateDOM = true;
    drawChart(canvas as HTMLCanvasElement, data());
    return [canvas];
  });

  return canvas;
});
```

## Features

- **No Virtual DOM** — JSX compiles directly to `document.createElement` calls
- **Fine-Grained Reactivity** — Signal-based system updates only what changes
- **Hybrid-Friendly** — Reactive rendering and direct DOM manipulation coexist without conflict
- **Array Optimization** — Incremental list updates without re-rendering unchanged items
- **Multiple Component Models** — Class components, function components, and WebComponents
- **SSR Support** — Works with jsdom and linkedom for server-side rendering
- **Full TypeScript** — Complete type definitions for HTML, SVG, and MathML elements
- **Tiny Bundle** — ~5.7 KB minify & gzipped

## 🚀 Compile-Time Optimizer (Optional)

For production builds, use `@knno/jsx-optimizer` to get a **~15% performance boost**.

```bash
npm install -D @knno/jsx-optimizer
```

```ts
// vite.config.ts
import { optimizer } from '@knno/jsx-optimizer/vite';

export default { plugins: [optimizer()] };
```

The optimizer replaces runtime `createElement` + `jsxGen` prop dispatch with compile-time template cloning and precise DOM bindings. See [@knno/jsx-optimizer](https://www.npmjs.com/package/@knno/jsx-optimizer) for Rollup/esbuild/tsup plugins.

## Installation

```bash
npm install @knno/jsx
# or
pnpm add @knno/jsx
# or
yarn add @knno/jsx
```

## Setup

### tsconfig.json

Using the modern `react-jsx` transform (recommended):

```json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "@knno/jsx"
  }
}
```

Or using the classic JSX factory:

```json
{
  "compilerOptions": {
    "jsx": "react",
    "jsxFactory": "h",
    "jsxFragmentFactory": "fragment"
  }
}
```

## Quick Start

```tsx
import { render, signal } from '@knno/jsx';

function Counter() {
  const [count, setCount] = signal(0);

  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count() + 1)}>Increment</button>
    </div>
  );
}

const destroy = render(() => <Counter />);
// Call destroy() to clean up all subscriptions and DOM
```

## Core Concepts

### Signals

Signals are reactive state primitives. Calling the getter inside a reactive context automatically tracks the dependency.

```tsx
import { signal } from '@knno/jsx';

const [name, setName] = signal('World');

// Read value
console.log(name()); // "World"

// Update value
setName('TypeScript');
```

### Reactive Expressions

Wrap expressions in a function to make them reactive:

```tsx
const [count, setCount] = signal(0);

// Text content
<span>{() => `Count: ${count()}`}</span>

// Attributes
<input value={() => count()} />

// Styles
<div style={() => ({ color: count() > 5 ? 'red' : 'black' })} />

// CSS classes
<div class={() => count() > 5 ? 'highlight' : ''} />
```

For simple cases where you just read a signal, you can pass the getter directly — `count` is already a function:

```tsx
<span>{count}</span>          // equivalent to {() => count()}
<input value={count} />      // same
```

### Keyed Subscriptions

Use keyed subscriptions for O(1) targeted updates — ideal for list item selection:

```tsx
const [selected, setSelected] = signal<number | null>(null);

// Subscribe to a specific key (only triggers when this key changes)
<div class={() => selected({ key: rowId }) === rowId ? 'active' : ''} />

// Update and trigger only affected keys
setSelected(newId, { key: [oldId, newId] }); // triggers 2 keys, not all subscribers
```

### Side-Effect-Free Reads

Use `.value` to read the current signal value without creating a subscription:

```tsx
const [count, setCount] = signal(0);

console.log(count.value); // Read without tracking — safe in event handlers

// Useful for reading old value before setting
setCount(count.value + 1);
```

### Effects

Run side effects when signals change:

```tsx
import { signal, effect } from '@knno/jsx';

function Logger() {
  const [count, setCount] = signal(0);

  effect(() => {
    console.log('Count changed:', count());
    return () => console.log('Cleanup previous effect');
  });

  return <button onClick={() => setCount(count() + 1)}>+1</button>;
}
```

## Components

### Function Components

```tsx
import { render, BaseProps, CSSStyle } from '@knno/jsx';

type GreetingProps = BaseProps & {
  name: string;
  style?: CSSStyle;
};

function Greeting(props: GreetingProps) {
  return (
    <div style={props.style}>
      <h2>Hello, {props.name}!</h2>
      <p>{props.children}</p>
    </div>
  );
}

render(() => (
  <Greeting name="World" style={{ color: 'blue' }}>
    Welcome to @knno/jsx
  </Greeting>
));
```

### Class Components

```tsx
import { render, Component, ObjectProps } from '@knno/jsx';

type ButtonProps = ObjectProps<Button> & {
  variant?: 'primary' | 'secondary';
  onAction?: (this: Button) => void;
};

class Button extends Component<ButtonProps> {
  render() {
    return (
      <button
        class={`btn btn-${this.props.variant ?? 'primary'}`}
        onClick={() => this.call('onAction')}
      >
        {this.props.children}
      </button>
    );
  }
}

render(() => (
  <Button variant="primary" onAction={() => console.log('clicked')}>
    Click me
  </Button>
));
```

### WebComponents

Three ways to create WebComponents:

**1. Register a custom element class:**

```tsx
import { WebComponents } from '@knno/jsx';

class MyElement extends HTMLElement {
  constructor() {
    super();
    this.attachShadow({ mode: 'open' });
    this.shadowRoot!.innerHTML = '<slot></slot>';
  }
}

const MyComponent = WebComponents.register(MyElement, 'my-element');

render(() => <MyComponent>Content</MyComponent>);
```

**2. Simple tag registration (auto lifecycle events):**

```tsx
const LifecycleDiv = WebComponents.register('my-container');

render(() => (
  <LifecycleDiv
    onConnected={() => console.log('mounted')}
    onDisconnected={() => console.log('unmounted')}
  >
    Content
  </LifecycleDiv>
));
```

**3. Wrap built-in elements with lifecycle:**

```tsx
const LifecycleButton = WebComponents.wrapElementWithLifecycle('button', 'my-button');

render(() => (
  <LifecycleButton
    onConnected={() => console.log('button mounted')}
    onClick={() => console.log('clicked')}
  >
    Click me
  </LifecycleButton>
));
```

## Array Rendering

Use `arraySignal` and `each` for efficient list updates:

```tsx
import { render, arraySignal, each, signal } from '@knno/jsx';

function TodoList() {
  const [items, setItems, editor] = arraySignal<string>([]);
  const [text, setText] = signal('');

  const addItem = () => {
    const value = text().trim();
    if (value) {
      editor.push(value);
      setText('');
    }
  };

  const removeItem = (index: number) => {
    editor.remove(index);
  };

  return (
    <div>
      <input
        value={() => text()}
        onInput={(e) => setText((e.target as HTMLInputElement).value)}
        onKeyDown={(e) => e.key === 'Enter' && addItem()}
      />
      <button onClick={addItem}>Add</button>

      <ul>
        {each(items, (item, _value, index) => (
          <li>
            {item}
            <button onClick={() => removeItem(index())}>✕</button>
          </li>
        ))}
      </ul>
    </div>
  );
}
```

### Array Editor Methods

| Method | Description | DOM Operation |
|--------|-------------|---------------|
| `editor.push(...items)` | Append item(s) to end | `appendChild` |
| `editor.pop(count)` | Remove from end | `remove` |
| `editor.insert(index, ...items)` | Insert at position(s) | `insertBefore` |
| `editor.remove(index, count)` | Remove at position | `remove` |
| `editor.update(index, item)` | Replace item at index | `replaceWith` |
| `editor.update(index, mutator, fields)` | Mutate fields in place | Targeted update |
| `editor.update(index, item, true)` | Replace item but keep DOM, skip rebuild (`partial: true`) | Targeted refresh |

### Direct Array Replacement & Reconciliation

`arraySignal` returns a `[getter, setter, editor]` tuple. The setter (`setData`) accepts a new array and efficiently reconciles it with the current state:

```tsx
const [items, setItems, editor] = arraySignal<T>(initialData, keyFn);
//            ^setter                                         ^optional key function

// Replace entire array — framework figures out what changed
setItems(newArray);
```

When a `keyFn` is provided, the setter uses **reconciliation** behind the scenes — it diffs the old and new arrays, identifies inserts/deletions/moves using a Longest Increasing Subsequence (LIS) algorithm, and applies minimal DOM operations:

```tsx
// Without keyFn: full replace (destroy all, create all)
const [items, setItems] = arraySignal<User>([]);

// With keyFn: smart reconciliation (diff + minimal moves)
const [items, setItems] = arraySignal<User>([], (user) => user.id);

setItems([item3, item1, item2]);
// → reconciliation detects only item3 moved, rest stays
// → no unnecessary DOM operations
```

```tsx
// Example: full data reload
const [users, setUsers, editor] = arraySignal<User>([], (u) => u.id);

function UserTable() {
  return (
    <table>
      <tbody>
        {each(users, (user, value, index) => (
          <tr>
            <td>{() => value('name', (r) => r.name)}</td>
            <td>{() => value('age', (r) => r.age)}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

// Editor: fine-grained updates
editor.update(0, (u) => { u.name = 'Alice (edited)' }, 'name');

// Setter: full reconciliation (e.g., after API response)
setUsers(fetchUsers());
```

**When to use which:**

| | `editor.*` | `setData(newArray)` |
|---|---|---|
| Add/remove a few items | ✅ `push`/`remove` | |
| Swap rows | ✅ `move` | |
| Edit specific fields | ✅ `update` | |
| Full data reload from API | | ✅ reconciliation |
| Undo/redo (snapshot restore) | | ✅ reconciliation |
| No key function (simple arrays) | ✅ any | ✅ full replace |

### Field-Level Updates

For granular updates within list items:

```tsx
import { arraySignal, each } from '@knno/jsx';

type User = { name: string; age: number };

function UserList() {
  const [users, setUsers, editor] = arraySignal<User>([
    { name: 'Alice', age: 25 },
    { name: 'Bob', age: 30 },
  ]);

  const updateAge = (index: number) => {
    editor.update(index, (user) => {
      user.age++;
    }, ['age']);
  };

  return (
    <ul>
      {each(users, (user, value, index) => (
        <li>
          <span>{() => value('name', (row) => row.name)}</span>
          <span>{() => value('age', (row) => row.age)}</span>
          <button onClick={() => updateAge(index())}>Birthday +1</button>
        </li>
      ))}
    </ul>
  );
}
```

## Server-Side Rendering

### With linkedom

```tsx
import { parseHTML } from 'linkedom';
import { render, useContext } from '@knno/jsx';

const window = parseHTML('<html><body></body></html>');

function App() {
  return <h1>Hello from SSR!</h1>;
}

useContext(window, () => {
  render(() => <App />);
});

const html = window.document.documentElement.outerHTML;
```

### With jsdom

```tsx
import { JSDOM } from 'jsdom';
import { render, useContext } from '@knno/jsx';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');

function App() {
  return <h1>Hello from SSR!</h1>;
}

useContext(dom.window, () => {
  render(() => <App />);
});

const html = dom.serialize();
```

## Namespaces

Handle SVG and MathML tag conflicts using namespace prefixes or the `NS` helper:

```tsx
import { render, NS } from '@knno/jsx';

// Namespace prefix
render(() => (
  <svg>
    <svg:title>My SVG</svg:title>
    <circle cx="50" cy="50" r="40" fill="red" />
  </svg>
));

// NS helper — NS.svg(), NS.math(), NS.html()
render(() =>
  NS.svg(() => (
    <svg>
      <title>My SVG</title>
      <circle cx="50" cy="50" r="40" fill="red" />
    </svg>
  )),
);
```

## Event Handling

Full event support including capture phase:

```tsx
render(() => (
  <div>
    {/* Basic events */}
    <button onClick={() => console.log('clicked')}>Click</button>
    <input onInput={(e) => console.log(e.target.value)} />

    {/* Event capture (fires during capture phase) */}
    <div onClickCapture={() => console.log('capture')}>
      <button onClick={() => console.log('bubble')}>Click</button>
    </div>
  </div>
));
```

## Utility Functions

### `cls()` — CSS Class Helper

```tsx
import { cls } from '@knno/jsx';

const isActive = true;
const isError = false;

<div class={cls('btn', isActive && 'active', isError ? 'error' : 'normal')} />
// Result: class="btn active normal"

// Object syntax (keys with truthy values are included)
<div class={cls('btn', { active: isActive, disabled: isError })} />
// Result: class="btn active"

// Arrays
<div class={cls(['btn', 'btn-primary'], 'extra')} />
// Result: class="btn btn-primary extra"
```

### `unsafe()` — Raw HTML Injection

```tsx
import { unsafe } from '@knno/jsx';

const html = '<strong>Bold text</strong>';

<div>{unsafe(html)}</div>
// or
<div prop:innerHTML={html} />
```

> ⚠️ **Warning**: Using `unsafe` with user input can lead to XSS vulnerabilities.

### `prop:` prefix

The `prop:` prefix sets a DOM property directly on the element, bypassing `setAttribute`. This is needed for properties that aren't HTML attributes:

```tsx
<input prop:value={val} />           // sets element.value directly
<input prop:checked={isChecked} />   // sets element.checked directly
<div prop:innerHTML={html} />        // sets element.innerHTML directly
```

## Rendering

```tsx
import { render } from '@knno/jsx';

// Render to body — returns a destroy function
const destroy = render(() => <App />);

// Render to selector
const destroy = render(() => <App />, '#app');

// Render to element
const destroy = render(() => <App />, document.getElementById('app')!);

// Call destroy() to clean up all subscriptions and remove DOM
// destroy();
```

## Complete Example

```tsx
import { render, signal, effect, arraySignal, each, cls } from '@knno/jsx';

function App() {
  const [todos, setTodos, editor] = arraySignal<string>([]);
  const [input, setInput] = signal('');
  const [filter, setFilter] = signal<'all' | 'active'>('all');

  const addTodo = () => {
    const text = input().trim();
    if (text) {
      editor.push(text);
      setInput('');
    }
  };

  effect(() => {
    console.log(`Total todos: ${todos().length}`);
  });

  return (
    <div style={{ maxWidth: '400px', margin: '0 auto' }}>
      <h1>Todo App</h1>

      <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
        <input
          prop:value={input}
          onInput={function (e) { setInput(this.value) }}
          onKeyDown={(e) => e.key === 'Enter' && addTodo()}
          placeholder="Add a todo..."
          style={{ flex: 1 }}
        />
        <button onClick={addTodo}>Add</button>
      </div>

      <div style={{ marginBottom: '16px' }}>
        <button
          class={() => cls('filter-btn', filter() === 'all' && 'active')}
          onClick={() => setFilter('all')}
        >
          All
        </button>
        <button
          class={() => cls('filter-btn', filter() === 'active' && 'active')}
          onClick={() => setFilter('active')}
        >
          Active
        </button>
      </div>

      <ul>
        {each(todos, (item, _value, index) => (
          <li style={{ display: 'flex', justifyContent: 'space-between', padding: '8px 0' }}>
            <span>{item}</span>
            <button onClick={() => editor.remove(index())}>✕</button>
          </li>
        ))}
      </ul>

      <p style={{ color: '#666', fontSize: '14px' }}>
        {() => `${todos().length} item(s)`}
      </p>
    </div>
  );
}

render(() => <App />, '#app');
```

## API Reference

### Core

| Function | Description |
|----------|-------------|
| `signal(initial)` | Create a reactive `[getter, setter]` tuple |
| `effect(fn)` | Run side effects when dependencies change |
| `track(owner, fn)` | Create a manual subscription |
| `render(fn, target?)` | Render JSX to the DOM, returns destroy function |
| `renderAsync(fn, target?)` | Async version of render |

### Arrays

| Function | Description |
|----------|-------------|
| `arraySignal(initial)` | Create an array signal, returns `[getter, setter, editor]` |
| `each(getter, renderFn)` | Render array items with incremental updates |

### Components

| Class/Function | Description |
|----------------|-------------|
| `Component<P>` | Base class for class components |
| `WebComponents.register(...)` | Register custom elements |
| `WebComponents.wrapElementWithLifecycle(...)` | Add lifecycle to built-in elements |

### SSR

| Function | Description |
|----------|-------------|
| `useContext(window, fn)` | Run code with a specific window context |
| `useContextAsync(window, fn)` | Async version for Node.js |

### Utilities

| Function | Description |
|----------|-------------|
| `cls(...args)` | Merge CSS class names (supports strings, arrays, objects, conditionals) |
| `unsafe(html)` | Create a DocumentFragment from raw HTML |
| `NS.svg(fn)` | Render JSX in SVG namespace (equivalent: `NS.math`, `NS.html`) |
| `NS.HTML` | HTML namespace URI constant |
| `NS.SVG` | SVG namespace URI constant |
| `NS.MATH` | MathML namespace URI constant |

## TypeScript Support

Full type definitions included. Key types:

```tsx
import type {
  BaseProps,           // { children?: ChildType }
  ObjectProps<T>,      // BaseProps & { key?, ref? }
  CSSStyle,            // CSS properties object
  ComponentProps<T>,   // Props for class components
  Signal<T>,           // [SignalGetter<T>, SignalSetter<T>]
  SignalGetter<T>,     // () => T
  SignalSetter<T>,     // (value: T) => void
} from '@knno/jsx';
```

## Requirements

- **Node.js**: >= 20.9.0
- **TypeScript**: >= 5.7

## Development

```bash
# Install dependencies
pnpm install

# Build
pnpm run build

# Run tests
pnpm run test

# Build demos
pnpm run build:demo

# Development mode (watch + dev server)
pnpm run dev
```

## License

MIT © Thor Qin
