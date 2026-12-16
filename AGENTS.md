# @knno/jsx — AI Agent Guide

This file is for AI coding assistants. It covers the patterns and pitfalls most important for writing correct code with @knno/jsx.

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

## Common Mistakes (Read First)

### ❌ Never evaluate a signal getter while building the element tree

```tsx
function Comp() {
  const [count, setCount] = signal(0);
  const [list, , editor] = arraySignal<Item[]>([]);
  return (
    <div>
      <p>{count()}</p>                          {/* WRONG */}
      <div class={count()} />                   {/* WRONG */}
      <ul>{list().map(x => <li>{x}</li>)}</ul>   {/* WRONG — wrap the whole expression */}

      <p>{count}</p>                            {/* OK — getter passed directly */}
      <p>{() => count()}</p>                    {/* OK */}
      <div class={count} />                     {/* OK */}
      <ul>{each(list, x => <li>{x}</li>)}</ul>   {/* OK — preferred for arrays */}
      <input prop:value={count} />              {/* OK — `prop:` for form values */}
    </div>
  );
}
```

**Rule:** every signal read must happen inside a function that `track()` invokes — never in
the expressions evaluated while the element tree is built. Imperative positions (event handlers, timers, `requestAnimationFrame`) read with `.value` and create no subscription. Pass the getter itself (`{count}`)
or wrap the whole expression (`{() => expr}`); for arrays use `each()`.

**Two failure modes, not one:**
- empty stack (e.g. top-level `render()`) → no subscription is created at all, the value
  silently freezes and later updates look like "reactivity randomly stopped working";
- an ancestor `track()`/`effect()` is on the stack (component nested in any reactive
  expression, an `each` row, ...) → the subscription attaches to *that* ancestor, so changing
  this signal rebuilds the ancestor's subtree and recreates the local state inside it.

Signals declared in a component body and consumed only there are fine — the prohibition is on
the bare read, not on where `signal()` lives.

### ❌ Don't call the setter incorrectly

```tsx
const [count, setCount] = signal(0);

// WRONG — this sets count to undefined (no argument)
setCount();

// CORRECT — pass the new value
setCount(0);
setCount(count.value + 1);  // read old value with .value, no subscription created
```

### ✅ Event handlers don't create subscriptions

```tsx
const [count, setCount] = signal(0);

// Both are fine — event handlers run outside reactive tracking scope,
// so count() / count.value both just read the value without subscribing.
<button onClick={() => setCount(count() + 1)}>+1</button>
<button onClick={() => setCount(count.value + 1)}>+1</button>
```

**Note:** `.value` is preferred for clarity — it signals "this is a plain read, not a subscription." But `count()` works identically in imperative contexts (event handlers, timers, `requestAnimationFrame`). Subscriptions are only created when a signal getter is called inside `track()`, `effect()`, or a reactive JSX expression.

### ❌ Don't use effect for manual DOM updates

An `effect()` subscription has no DOM owner (`owner = null`), so its lifecycle must be managed manually. If your side effect touches the DOM, use a reactive JSX expression with `ctx.skipUpdateDOM` instead.

```tsx
// WRONG — effect has no DOM owner, must manually clean up lifecycle
effect(() => {
  document.getElementById('output').textContent = String(count());
});

// CORRECT — reactive JSX expression, framework manages lifecycle
<span>{count}</span>

// If you MUST manually control DOM but want lifecycle tracking:
// Use ctx.skipUpdateDOM in a reactive expression
<div>{ctx => {
  ctx.skipUpdateDOM = true;
  // ctx.owner is the parent <div>; this subscription auto-destroys with it
  ctx.owner.textContent = String(count());
  // Optional: return a cleanup function (called before re-run or on destroy)
  return () => { /* cleanup */ };
}}</div>
```

**Why:** An `effect` subscription has `owner = null`, so it's not tied to any DOM element's lifecycle. A JSX reactive expression uses `track()` which binds the subscription to its parent element — when the parent is removed from DOM, the subscription is automatically cleaned up.

## Core Patterns

### Signals

```tsx
const [count, setCount] = signal(0);          // number
const [name, setName] = signal('World');       // string
const [items, setItems] = signal<string[]>([]); // array
```

| API | Description |
|-----|-------------|
| `getter()` | Read value and create subscription (use in reactive context) |
| `getter.value` | Read value without subscription (use in event handlers). **Read-only** — `count.value = 1` is invalid, use `setCount(1)` |
| `setter(newValue)` | Set new value, triggers all subscriptions |
| `setter(newValue, { key })` | Set and trigger only matching keyed subscriptions |
| `setter(newValue, { key: [a, b] })` | Set and trigger multiple specific keys |

### Reactive JSX

```tsx
// Simple getter — pass directly (cleaner, preferred)
<span>{count}</span>
<input prop:value={count} />
<div class={activeClass} />

// Complex expression — wrap in arrow function
<span>{() => `Count: ${count()}`}</span>
<div class={() => count() > 5 ? 'highlight' : ''} />
<div style={() => ({ color: count() > 5 ? 'red' : 'black' })} />

// Static value — no wrapping needed
<span>static text</span>
<div class="always-this" />
```

**`{count}` vs `{() => count()}`** — both are equivalent in behavior and performance. Use `{count}` for simple reads (cleaner). Use `{() => expr()}` when you need computation.

**Nested rules:**
- Event handler → `getter.value` (no subscription, imperative context)
- `effect()` body → `getter()` (reactive context, subscription required)
- Event handler inside effect → still `getter.value` (the handler itself runs later, outside reactive context)

### Keyed Subscriptions (for list item selection)

```tsx
const [selected, setSelected] = signal<number | null>(null);

// Subscribe to a specific key — only triggers when this key changes
<tr class={() => selected({ key: rowId }) === rowId ? 'danger' : ''} />

// Update and trigger only affected keys
setSelected(newId, { key: [oldId, newId] }); // triggers 2 keys, not all
```

**Key rules:**
- Keys are `string | number` — no special naming constraints
- `{ key: rowId }` subscribes to one key; `{ key: [a, b] }` subscribes to multiple
- Setter without `key` triggers ALL keyed subscriptions (because any row might have changed)
- Multiple signals with the same key values are independent — no collision

### Event Handling

```tsx
// Static handler — no wrapping
<button onClick={handler}>Click</button>

// Dynamic handler — wrap in arrow function
<button onClick={() => doSomething(count.value)}>Click</button>

// Event handler reads signal — use .value
<button onClick={() => setCount(count.value + 1)}>+1</button>
```

### Form Properties (`prop:` prefix)

```tsx
// DOM properties that aren't HTML attributes need prop: prefix
<input prop:value={text} />           // sets element.value directly
<input prop:checked={isChecked} />    // sets element.checked directly
<div prop:innerHTML={html} />         // sets element.innerHTML directly
```

> ⚠️ `value={text}` uses `setAttribute` (won't update input display). Use `prop:value={text}` for reactive input binding.

### Ref (direct DOM access)

```tsx
let canvas: HTMLCanvasElement;

render(() => (
  <canvas ref={el => { canvas = el; }} width={800} height={600} />
));

// canvas is the raw HTMLElement — pass to D3, Chart.js, etc.
```

### List Rendering

```tsx
import { arraySignal, each } from '@knno/jsx';

const [items, setItems, editor] = arraySignal<{ id: number; name: string }>([]);

// Render list — each() handles DOM diffing automatically
<ul>
  {each(items, (item, value, index) => (
    <li>
      {/* value() 无参：订阅整行，返回当前行数据（从数据数组实时读取） */}
      {() => value()}
      {/* value('name', row => row.name)：订阅特定字段，返回字段值 */}
      {() => value('name', (row) => row.name)}
      <button onClick={() => editor.remove(index())}>✕</button>
    </li>
  ))}
</ul>

// Editor methods
editor.push(...newItems);                    // append
editor.insert(index, ...items);              // insert at position
editor.remove(index, count);                 // remove (count defaults to 1)
editor.update(index, newItem);               // replace whole item
editor.update(index, (row) => { row.name = 'x'; }, ['name']); // mutate specific fields
editor.update(indices, mutator, ['field']);   // batch update (same mutator)
editor.update([{ index, mutator, field }]);   // batch update (different mutators, each carries its own field)
```

**`value` field keys**: Any `string | symbol` — it's a subscription label, not a property path. Use whatever key makes sense for your update logic, as long as `editor.update` uses the same key:

```tsx
// Key matches field name — common but not required
{() => value('name', (row) => row.name)}
editor.update(index, (row) => { row.name = 'x'; }, ['name'])

// Key is arbitrary — also valid
{() => value('displayName', (row) => row.user.name)}
editor.update(index, (row) => { row.user.name = 'x'; }, ['displayName'])
```

### Effects

```tsx
import { effect } from '@knno/jsx';

// Side effect runs when dependencies change
effect(() => {
  console.log('Count:', count());
  return () => console.log('Cleanup previous effect'); // optional cleanup
});

// effect returns a dispose function for manual cleanup
const dispose = effect(() => {
  console.log('Count:', count());
  return () => console.log('Cleanup'); // cleanup runs before re-execute or on dispose
});
dispose(); // manually destroy the effect and all its nested effects
```

### Components

```tsx
// Function component — receives props as plain object
function Greeting({ name }: { name: string }) {
  return <h1>Hello, {name}!</h1>;
}

// Class component — extends Component
import { Component, ObjectProps } from '@knno/jsx';

type MyProps = ObjectProps<MyComp> & { label: string };

class MyComp extends Component<MyProps> {
  render() {
    return <span>{this.props.label}</span>;
  }
}

// Props are a snapshot — pass the getter through to keep it reactive
function Parent() {
  const [count] = signal(0);
  return <Child count={count} />;
}
function Child({ count }: { count: SignalGetter<number> }) {
  return <span>{count}</span>;   // getter — reactive; `{count()}` freezes it
}

```

## Hybrid DOM + Reactive Pattern

Use `track()` with `skipUpdateDOM` for imperative DOM control within reactive context:

```tsx
import { track } from '@knno/jsx';

const [data, setData] = signal(chartData);

render(() => {
  const canvas = <canvas width={800} height={600} /> as HTMLCanvasElement;
  const ctx = canvas.getContext('2d')!;

  track(canvas, (renderCtx) => {
    renderCtx.skipUpdateDOM = true;  // opt out of framework DOM management
    drawChart(ctx, data());           // your own DOM/Canvas logic
    return [canvas];                  // tell framework which nodes you "own"
  });

  return canvas;
});
```

## Namespaces (SVG/MathML)

```tsx
import { NS } from '@knno/jsx';

// Namespace prefix
<svg:svg><svg:circle cx="50" cy="50" r="40" /></svg:svg>

// NS helper
{NS.svg(() => (
  <svg><circle cx="50" cy="50" r="40" /></svg>
))}
{NS.math(() => (
  <math><mrow><mi>x</mi></mrow></math>
))}
```

## Rendering

```tsx
import { render } from '@knno/jsx';

const destroy = render(() => <App />, '#app');  // returns destroy function
// destroy(); // removes all DOM, destroys all subscriptions, calls effect cleanup
```

**Subscription lifecycle:**
- Subscriptions are auto-cleaned when their DOM element is removed
- `effect()` cleanup function runs before re-execute or on destroy
- `render()` destroy cleans everything created in that render scope

## Conditional Rendering

```tsx
// `show` must be a plain boolean here. If it is a signal getter, the function object is
// always truthy — the branch can never turn off.
{show && <div>visible</div>}
{show ? <A /> : <B />}

// Reactive condition — wrap the whole expression
{() => show() && <div>visible</div>}
{() => show() ? <A /> : <B />}

```

When condition becomes false, element is removed and subscriptions are auto-cleaned. When true again, fresh subscriptions are created.

## Fragment

`<>...</>` returns a `DocumentFragment`. Use for multiple root elements:

```tsx
return (
  <>
    <header>Top</header>
    <main>Content</main>
  </>
);
```

## Optimizer (optional, for production)

```bash
npm install -D @knno/jsx-optimizer
```

```ts
// vite.config.ts
import { optimizer } from '@knno/jsx-optimizer/vite';
export default { plugins: [optimizer()] };

// rollup.config.js
import { optimizer } from '@knno/jsx-optimizer/rollup';
export default { plugins: [optimizer()] };
```

The optimizer replaces runtime JSX dispatch with template cloning and precise DOM bindings. No code changes needed — just add the plugin.

## Quick Reference

| Import | Purpose |
|--------|---------|
| `signal(initial)` | Create `[getter, setter]` |
| `arraySignal(initial)` | Create `[getter, setter, editor]` for arrays |
| `derived(fn)` | Reusable reactive getter computed from signals (for non-JSX use) |
| `each(getter, renderItem)` | Reactive list rendering |
| `effect(fn)` | Side effect with auto-cleanup, returns `dispose()` function |
| `keepAlive(key, fn)` | Render function surviving parent re-renders via keyed subscription cache |
| `onError(handler)` | Global handler for subscription errors (else logged via `console.error`) |
| `track(element, fn)` | Manual reactive subscription |
| `render(fn, target?)` | Render to DOM, returns destroy function |
| `cls(...args)` | CSS class helper (strings, arrays, objects, conditionals) |
| `styles(...args)` | CSS style helper (objects, reactive functions, merges styles) |
| `unsafe(html)` | Raw HTML → DocumentFragment (⚠️ XSS risk with user input) |
| `NS.svg(fn)` | Render in SVG namespace |
| `Component` | Base class for class components |

## Utility Functions

```tsx
import { cls, unsafe } from '@knno/jsx';

// cls — merge CSS classes
cls('btn', isActive && 'active')                    // 'btn active'
cls('btn', { active: isActive, disabled: isErr })    // 'btn active'
cls(['btn', 'btn-primary'], 'extra')                 // 'btn btn-primary extra'

// styles — merge CSS styles
styles({ color: 'red' }, { background: 'green' })    // { color: 'red', background: 'green' }
styles({ color: 'red' }, { color: 'blue' })          // { color: 'blue' } (latter overrides)
styles(null, undefined, { color: 'red' })            // { color: 'red' } (skips null/undefined)
styles(() => ({ color: theme() }), { bg: 'green' })  // reactive function (updates on signal change)

// unsafe — raw HTML injection
<div>{unsafe('<strong>bold</strong>')}</div>
```

## FAQ

For deeper questions (derived signals, batch updates, component props reactivity, subscription cleanup details, optimizer compatibility), see [FAQ.md](./docs/FAQ.md).
