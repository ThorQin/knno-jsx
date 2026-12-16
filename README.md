# @knno/jsx

[![npm version](https://img.shields.io/npm/v/@knno/jsx)](https://www.npmjs.com/package/@knno/jsx)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)
[![Bundle Size](https://img.shields.io/bundlephobia/minzip/@knno/jsx)](https://bundlephobia.com/package/@knno/jsx)

A lightweight JSX runtime with fine-grained reactivity — no virtual DOM.

> **FAQ available at [FAQ.md](./docs/FAQ.md)** — batching, event handlers, `{count}` vs `{() => count()}`, derived signals, and more.

## Quick Start

```tsx
import { render, signal } from '@knno/jsx';

function Counter() {
  const [count, setCount] = signal(0);
  return (
    <div>
      <p>Count: {count}</p>
      <button onClick={() => setCount(count.value + 1)}>+1</button>
    </div>
  );
}

render(() => <Counter />, '#app');
```

## Why @knno/jsx?

- **`ref` returns the raw HTMLElement** — no proxy, pass it directly to D3, Monaco, Mapbox, etc.
- **`.value` reads without tracking** — safe in event handlers, `requestAnimationFrame`, timers
- **`skipUpdateDOM`** — subscribe to signals but manage DOM yourself (Canvas, WebGL)
- **No virtual DOM** — your direct DOM manipulations are never overwritten by framework re-renders

## Packages

| Package | Description |
|---------|-------------|
| `@knno/jsx` | Core — signals, JSX runtime, effects, array editor, SSR |
| `@knno/jsx-router` | Hash-based reactive router |
| `@knno/jsx-optimizer` | Compile-time optimizer (Vite, Rollup, esbuild, tsup) |
| `@knno/jsx-biome-plugin` | Biome lint rule for signal subscription scope mistakes |

```bash
npm install @knno/jsx          # core
npm install @knno/jsx-router    # optional, routing
npm install -D @knno/jsx-optimizer  # optional, production optimization
npm install -D @knno/jsx-biome-plugin  # optional, lint checks
```

## Setup

```json
// tsconfig.json
{
  "compilerOptions": {
    "jsx": "react-jsx",
    "jsxImportSource": "@knno/jsx"
  }
}
```

## Signals

```tsx
const [count, setCount] = signal(0);

count()       // read + subscribe (inside JSX, effects, track)
count.value   // read only, no subscription (inside event handlers)
setCount(1)   // update value
```

## Reactive Expressions

Wrap expressions in a function to make them reactive:

```tsx
<span>{() => `Count: ${count()}`}</span>
<input value={() => count()} />
<div class={() => count() > 5 ? 'highlight' : ''} />
```

Pass a getter directly for simple reads:

```tsx
<span>{count}</span>          // same as {() => count()}
<input value={count} />
```

## Events

Use `.value` inside event handlers — it reads without creating a subscription:

```tsx
<button onClick={() => setCount(count.value + 1)}>+1</button>
```

## Effects

```tsx
effect(() => {
  console.log('Count:', count());
  return () => console.log('cleanup');  // runs before next execution or on destroy
});
```

## Array Rendering

```tsx
import { arraySignal, each } from '@knno/jsx';

const [items, setItems, editor] = arraySignal<string>([]);

<ul>
  {each(items, (item, _value, index) => (
    <li>
      {item}
      <button onClick={() => editor.remove(index())}>✕</button>
    </li>
  ))}
</ul>
```

### Reconciliation

Pass a `keyFn` for smart diffing via `setData(newArray)`:

```tsx
const [items, setItems] = arraySignal<User>([], (u) => u.id);

// Items with same keys are moved, not rebuilt
setItems(fetchUsers());
```

Without `keyFn`, `setData` does a full replace (destroy all, create all).

### Editor Methods

> For manual fine-grained array updates, use the array editor.

| Method | Description |
|--------|-------------|
| `push(...items)` / `pop(count?)` | Append / remove from end |
| `insert(index, ...items)` | Insert at position |
| `remove(index, count?)` | Remove |
| `move(from, to, count?)` | Move |
| `update(index, item)` | Replace entire row |
| `update(index, mutator, fields)` | Mutate specific fields in-place |
| `update(index, item, true)` | Replace data, keep DOM (partial) |

### Field-Level Updates

```tsx
type User = { name: string; age: number };
const [users, , editor] = arraySignal<User>([{ name: 'Alice', age: 25 }]);

<li>
  <span>{() => value('name', (r) => r.name)}</span>
  <span>{() => value('age', (r) => r.age)}</span>
</li>

// Triggers only the 'age' subscription — no DOM rebuild
editor.update(0, (u) => { u.age++ }, ['age']);
```

## ref Cleanup

Return a cleanup function from `ref` — it runs automatically when the element is removed:

```tsx
<div ref={el => {
  const id = requestAnimationFrame(draw);
  return () => cancelAnimationFrame(id);
}} />
```

> ⚠️ Only a **function** return value is treated as the cleanup. An expression-body
> ref like `ref={el => (this.textEl = el)}` returns the element itself — it is
> safely ignored at destroy time (guarded since 2.6.11), but if you intend no
> cleanup, prefer a block body: `ref={el => { this.textEl = el; }}`.

## Context

```tsx
const Theme = createContext('light');

// Provider (function form or JSX component form)
function App() {
  const [theme, setTheme] = signal('dark');
  // Function form — recommended for reactive values with nesting
  return Theme.provide(theme, () => <Sidebar />);
  // JSX form — children must be a render function
  // return <Theme.Provider value={theme}>{() => <Sidebar />}</Theme.Provider>;
}

// Consumer
function Sidebar() {
  const theme = Theme.use();   // returns a signal getter
  return <div style={() => ({ bg: theme() === 'dark' ? '#222' : '#eee' })} />;
}
```

## Server-Side Rendering

```tsx
import { JSDOM } from 'jsdom';
import { render, useWindowContext } from '@knno/jsx';

const dom = new JSDOM('<!DOCTYPE html><html><body></body></html>');
useWindowContext(dom.window, () => {
  render(() => <h1>Hello SSR!</h1>);
});
```

## Namespaces

```tsx
import { NS } from '@knno/jsx';

NS.svg(() => (
  <svg><circle cx="50" cy="50" r="40" fill="red" /></svg>
));
```

## Compile-Time Optimizer

```bash
npm install -D @knno/jsx-optimizer
```

```ts
// vite.config.ts
import { optimizer } from '@knno/jsx-optimizer/vite';
export default { plugins: [optimizer()] };
```

Replaces runtime JSX dispatch with template cloning. ~15% perf boost. Supports Vite, Rollup, esbuild, tsup.

## Biome Lint Plugin

```bash
npm install -D @knno/jsx-biome-plugin
```

```json
// biome.json
{ "plugins": ["@knno/jsx-biome-plugin/presets/recommended"] }
```

Seven rules catch common @knno/jsx mistakes: eager getter calls in JSX (`{count()}`), empty setter calls, dynamic `unsafe()` HTML, missing `prop:value` on inputs, cleanup returned from `derived()`, bare array getters and `.map()` instead of `each()`. Requires Biome >= 2.6. See the [plugin README](./biome-plugin/README.md) for details.

## Utility Functions

```tsx
import { cls, unsafe } from '@knno/jsx';

cls('btn', isActive && 'active')                    // 'btn active'
cls('btn', { active: isActive, disabled: isErr })    // 'btn active'
styles({ color: 'red' }, { background: 'green' })    // { color: 'red', background: 'green' }
styles(() => ({ color: theme() }), { bg: 'green' })  // reactive function (updates on signal change)
unsafe('<strong>bold</strong>')                      // DocumentFragment
<input prop:value={val} />                           // element.value = val (bypasses setAttribute)
```

## API Reference

| Function | Signature | Notes |
|----------|-----------|-------|
| `signal(v)` | `<T, C>(v: T) => [SignalGetter<T>, SignalSetter<T, C>]` | `C` is the change descriptor type for typed editors |
| `effect(fn)` | `(fn: () => T \| (() => void)) => void` | Cleanup returned from `fn` runs before re-execute or on destroy |
| `derived(fn)` | `<T>(fn: () => T) => SignalGetter<T>` | Purely computational — no cleanup support. Use for computed values from multiple signals. |
| `track(owner, fn)` | `(owner: Element, fn: (ctx?: RenderCtx) => unknown) => [Subscription, unknown, boolean]` | Returns `[sub, firstResult, skipUpdateDOM]`. Unlike `effect()`, `track()` runs synchronously and returns the result. |
| `keepAlive(key, render)` | `<T>(key: string, render: (ctx: RenderCtx) => T) => () => unknown` | Creates a subscription that survives parent re-renders. See FAQ.md for details and best practices. |
| `onError(handler)` | `(handler: ((error: unknown, info: { owner: Element \| null; sub: Subscription }) => void) \| null) => void` | Global error handler for subscription execution errors. |
| `render(fn, target?)` | `(fn, target?: string \| HTMLElement) => () => void` | Returns a destroy function that removes all DOM and subscriptions. |
| `arraySignal(v, keyFn?)` | `<T>(v: T[], keyFn?: (item: T) => string \| number) => [SignalGetter<T[]>, setter, ArrayEditor<T>]` | `keyFn` enables reconciliation on `setData(newArray)` |
| `each(getter, renderFn)` | `<T>(getter: SignalGetter<T[]>, renderItem: (item: T, value: ValueAccessor<T>, index: IndexAccessor) => Node) => (ctx: RenderCtx) => Node[]` | `index()` is reactive — updates on insert/remove/move |
| `createContext(v)` | `<T>(v: T) => Context<T>` | Returns `{ id, defaultValue, Provider, provide, use }` |
| `useWindowContext(ctx, fn)` | `<R>(ctx: WindowContext, fn: () => R) => R` | Restores previous context on return (try/finally). Nested calls work. |
| `cls(...args)` | `(...args: (string \| number \| boolean \| null \| undefined \| string[] \| Record<string, boolean \| null \| undefined>)[]) => string` | Does NOT support nested arrays. `cls(['a', ['b']])` flattens one level only. |
| `styles(...args)` | `(...args: StyleArg[]) => CSSStyle \| (() => CSSStyle)` | Merges CSS style objects. Returns a function if any arg is a function (reactive). Supports property-level functions. |

## License

MIT © Thor Qin
