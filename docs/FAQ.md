# @knno/jsx FAQ

Common questions about the framework, organized by topic. This file supplements [AGENTS.md](./AGENTS.md) with deeper explanations.

## Signals

### Can I derive a reactive value from multiple signals?

There's no built-in `value()` API. Use a reactive expression directly:

```tsx
const [a, setA] = signal(1);
const [b, setB] = signal(2);

// Derive in JSX — re-evaluates when a or b changes
<span>{() => a() + b()}</span>

// Derive for non-JSX use — use effect + signal
const [sum, setSum] = signal(3);
effect(() => {
  setSum(a() + b());
});
```

### Is `getter.value` read-only?

Yes. `count.value = 1` is a TypeScript error. Always use the setter: `setCount(1)`.

### Does the framework support batch updates?

Not built-in. Each `setter()` call triggers its subscriptions immediately. If you need to batch, use `arraySignal` editor methods which batch field updates:

```tsx
// These trigger once (single setField with multiple changes)
editor.update([0, 1, 2], (row) => { row.label += ' !!!'; }, ['label']);
```

For non-array signals, call `setter()` multiple times — each triggers independently. If you need coordinated updates, combine into a single object signal.

### What about debouncing / throttling?

No built-in support. Use standard JS patterns:

```tsx
const [value, setValue] = signal('');

let timer: ReturnType<typeof setTimeout>;
effect(() => {
  clearTimeout(timer);
  timer = setTimeout(() => {
    console.log('Debounced:', value());
  }, 300);
});
```

## Keyed Subscriptions

### What is `selected({ key: rowId })`?

`selected` is a signal getter. It accepts an optional options object:

```ts
selected()                    // normal read, creates standard subscription
selected({ key: rowId })      // keyed subscription — only triggers for this key
selected({ key: [a, b] })     // subscribe to multiple keys at once
```

The `key` option registers the current subscription in a keyed map. When the setter fires with a matching key, only those subscriptions re-execute.

### How does `setSelected(newId, { key: [oldId, newId] })` work?

The `key` option on the setter specifies which keyed subscriptions to trigger:

```ts
setSelected(newId);                          // triggers ALL keyed subscriptions
setSelected(newId, { key: rowId });          // triggers only rowId's subscription
setSelected(newId, { key: [oldId, newId] }); // triggers oldId + newId subscriptions
```

Without `key` on the setter, all keyed subscriptions fire (because any row might have changed).

### Key type constraints

Keys must be `string | number`. No special naming constraints. Multiple signals can share the same key values — they're independent. Duplicate keys on the same signal+subscription just deduplicate.

## `each()` and `value()`

### What does `value('name', (row) => row.name)` do?

`value` is a per-row accessor created by `each()`. It registers a **field-level subscription**:

```tsx
each(items, (item, value) => (
  <li>
    {/* Subscribe to 'name' field — only re-executes when editor.update mutates 'name' */}
    {() => value('name', (row) => row.name)}
  </li>
))
```

The first argument is any `string | symbol` — it's a subscription label, not a property path. The second is a function that returns the value. The key just needs to match between getter and setter.

### Can `value()` be used outside `each()`?

No. It's created per-row by `each()` and only works inside the `renderItem` callback.

### Field key types

The field key supports `string | symbol`. For multiple fields, pass an array:

```tsx
editor.update(index, (row) => { row.name = 'x'; row.age = 30; }, ['name', 'age']);
```

### Nested fields

Field keys are arbitrary labels — no dot-path semantics. Use whatever key your update logic needs:

```tsx
// Both are valid — key is just a label
{() => value('user', (row) => row.user.name)}
{() => value('displayName', (row) => row.user.name)}
editor.update(index, (row) => { row.user.name = 'x'; }, ['displayName'])
```

## Subscriptions & Cleanup

### What does `render()` return?

A destroy function that cleans up all subscriptions, effects, and DOM created during that render:

```tsx
const destroy = render(() => <App />, '#app');

// Later:
destroy(); // removes all DOM, destroys all subscriptions, calls effect cleanup
```

### Are subscriptions auto-cleaned on DOM removal?

Yes. When a JSX element is removed (via `each()` removal, conditional rendering, or `destroy()`), all subscriptions attached to that element are automatically destroyed.

### Effect cleanup timing

The cleanup function returned by `effect()` runs before the next execution, or when the effect is destroyed:

```tsx
effect(() => {
  const timer = setInterval(() => console.log(count()), 1000);
  return () => clearInterval(timer); // runs on re-execute or destroy
});
```

### Can I destroy an effect manually?

Effects created during `render()` are cleaned up by `destroy()`. There's no individual effect destroy API — use `render()` scope to manage lifecycles.

## Conditional Rendering

```tsx
// Logical AND
{show && <div>visible</div>}

// Ternary
{show ? <A /> : <B />}

// Both work correctly — subscriptions are managed per-element
```

When the condition becomes false, the element is removed and its subscriptions are auto-cleaned. When it becomes true again, fresh subscriptions are created.

## Fragment

`<>...</>` returns a `DocumentFragment`. Use it for multiple root elements:

```tsx
return (
  <>
    <header>Top</header>
    <main>Content</main>
  </>
);
```

## Boolean Attributes

```tsx
// Static — inlined in template
<input type="checkbox" checked disabled />

// Dynamic — reactive expression
<input type="checkbox" checked={() => isChecked()} disabled={() => isDisabled()} />
// Or use getter directly:
<input type="checkbox" checked={isChecked} disabled={isDisabled} />
```

Same rules as other reactive attributes: pass getter directly or wrap in arrow function.

## `prop:` prefix

Regular attributes use `setAttribute` (converts to string). For DOM properties that need direct assignment, use `prop:` prefix:

```tsx
<input prop:value={text} />          // element.value = text
<input prop:checked={true} />        // element.checked = true
<div prop:innerHTML={html} />        // element.innerHTML = html
```

When to use `prop:`:
- Form element values (`value`, `checked`, `selected`)
- `innerHTML` / `textContent`
- Any DOM property that doesn't work correctly as an HTML attribute

## Component Props

### Are function component props reactive?

No. Props are a plain object snapshot at render time. To make child components reactive, pass signal getters:

```tsx
// Parent passes getter — child uses it reactively
function Parent() {
  const [count, setCount] = signal(0);
  return <Child count={count} />;
}

function Child({ count }: { count: SignalGetter<number> }) {
  return <span>{count}</span>; // reactive!
}
```

### Class component lifecycle

The `Component` base class is minimal — no built-in lifecycle hooks. Use `ref` for mount/unmount:

```tsx
render(() => (
  <div
    ref={el => {
      // mounted
      return () => { /* unmounted — not currently supported as return value */ };
    }}
  />
));
```

For lifecycle needs, prefer function components with `effect()`.

## Event Handling Details

### onInput vs onChange

Standard DOM events — `onInput` fires on every keystroke, `onChange` fires on blur (for text inputs):

```tsx
<input onInput={(e) => setValue((e.target as HTMLInputElement).value)} />
```

### Event handler + reactive context

Event handlers run outside reactive context. `count()` inside a handler does NOT create a subscription (there's no active subscription on the execution stack):

```tsx
// Both are safe — no subscription created
<button onClick={() => setCount(count.value + 1)}>+1</button>
<button onClick={() => setCount(count() + 1)}>+1</button>
```

Use `.value` by convention for clarity, but `count()` in handlers is not a bug.

## {count} vs {() => count()}

Both are equivalent in behavior and performance. The framework treats both as reactive functions:

```tsx
<span>{count}</span>           // passes getter directly
<span>{() => count()}</span>   // wraps in arrow function
```

Use `{count}` for simple getter reads (cleaner). Use `{() => expr()}` when you need to compute something (template literals, comparisons, etc.).

## Optimizer Compatibility

### What gets optimized?

- Static HTML elements → template cloning
- Static attributes → inlined in template
- Dynamic attributes (class, style, events) → precise DOM bindings
- Static text children → inlined in template
- Dynamic children → `appendAll()` fallback

### What falls back to runtime?

- Components (uppercase tag names)
- Spread attributes (`{...props}`)
- Dynamic children containing JSX (ternary/map with JSX inside)
- Dynamic tag names

### Does `track()`, `NS`, `each()` get optimized?

- `track()` — not affected by optimizer (it's a runtime API call, not JSX)
- `NS.svg()` — the `<svg>` inside the callback IS optimized
- `each()` — the callback's JSX IS optimized (inner elements processed individually)

### Can I disable the optimizer?

Just don't add the plugin. The runtime works identically without it — the optimizer only changes performance characteristics, not behavior.

### Should I use the optimizer in development?

Not necessary. The optimizer adds build time. Use it for production builds only.
