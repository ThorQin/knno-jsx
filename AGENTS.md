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

### ❌ Don't wrap the getter call in JSX without a function

```tsx
const [count, setCount] = signal(0);

// WRONG — not reactive, evaluates once at render time
<p>{count()}</p>
<input value={count()} />

// CORRECT — reactive, re-evaluates when signal changes
<p>{count}</p>              // getter is already a function, pass directly
<p>{() => count()}</p>      // also correct, equivalent
<input value={count} />     // works for attributes too
<input value={() => count()} />  // also correct
```

**Rule:** Signal getters (`count`, `name`, etc.) are functions. In JSX children/attributes that accept reactive expressions, pass the getter directly (`{count}`) or wrap in arrow function (`{() => count()}`). Never just call `count()` bare — it reads the value once and won't update.

### ❌ Don't call the setter incorrectly

```tsx
const [count, setCount] = signal(0);

// WRONG — this sets count to undefined (no argument)
setCount();

// CORRECT — pass the new value
setCount(0);
setCount(count.value + 1);  // read old value with .value, no subscription created
```

### ❌ Don't create subscriptions in event handlers

```tsx
const [count, setCount] = signal(0);

// WRONG — count() creates a subscription here (wasteful, event handlers are imperative)
<button onClick={() => setCount(count() + 1)}>+1</button>

// CORRECT — use .value for side-effect-free reads
<button onClick={() => setCount(count.value + 1)}>+1</button>
```

**Rule:** In event handlers, callbacks, `requestAnimationFrame`, timers — use `getter.value` (no subscription). Only use `getter()` inside reactive expressions (JSX children/attributes, `track()`, `effect()`).

### ❌ Don't use effect for DOM updates

```tsx
// WRONG — effect runs asynchronously, may cause flicker
effect(() => {
  document.getElementById('output').textContent = String(count());
});

// CORRECT — use a reactive JSX expression
<span>{count}</span>
```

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
<input value={count} />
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
      {/* value('field', () => expr) subscribes to field-level changes */}
      {/* First arg is field key (string/symbol), second is value getter */}
      {/* Only works inside each() callback — not available outside */}
      {value('name', () => item.name)}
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
editor.update([{ index, mutator, key }]);     // batch update (different mutators)
```

**`value` field keys**: Any `string | symbol` — it's a subscription label, not a property path. Use whatever key makes sense for your update logic, as long as `editor.update` uses the same key:

```tsx
// Key matches field name — common but not required
value('name', () => item.name)
editor.update(index, (row) => { row.name = 'x'; }, ['name'])

// Key is arbitrary — also valid
value('displayName', () => item.user.name)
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
{show && <div>visible</div>}
{show ? <A /> : <B />}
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
| `each(getter, renderItem)` | Reactive list rendering |
| `effect(fn)` | Side effect with auto-cleanup |
| `track(element, fn)` | Manual reactive subscription |
| `render(fn, target?)` | Render to DOM, returns destroy function |
| `cls(...args)` | CSS class helper (strings, arrays, objects, conditionals) |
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

// unsafe — raw HTML injection
<div>{unsafe('<strong>bold</strong>')}</div>
```

## FAQ

For deeper questions (derived signals, batch updates, component props reactivity, subscription cleanup details, optimizer compatibility), see [FAQ.md](./docs/FAQ.md).
