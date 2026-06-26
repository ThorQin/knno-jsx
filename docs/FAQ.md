# @knno/jsx FAQ

## Signals

### Can I derive a value from multiple signals?

Use a reactive expression in JSX, or `derived()` for non-JSX:

```tsx
const [a, setA] = signal(1);
const [b, setB] = signal(2);

<span>{() => a() + b()}</span>                    // in JSX
const sum = derived(() => a() + b());            // non-JSX reusable getter
```

### Is `getter.value` read-only?

Yes. `count.value = 1` is invalid. Always use the setter: `setCount(1)`.

### Does the framework support batch updates?

Yes. Multiple `setter()` calls within the same microtask are automatically batched:

```tsx
const [count, setCount] = signal(0);
let runs = 0;
effect(() => { count(); runs++; });

setCount(1);
setCount(2);
setCount(3);
// runs === 2 (initial 1 + batched 1, not 4)
```

`arraySignal` editor methods are also batched — multiple `editor.update` calls in the same microtask accumulate into a single `setField` change.

### Debouncing / throttling?

No built-in support. Standard JS patterns work:

```tsx
let timer: ReturnType<typeof setTimeout>;
effect(() => {
  clearTimeout(timer);
  timer = setTimeout(() => console.log('Debounced:', value()), 300);
});
```

## Keyed Subscriptions

```tsx
selected()                    // standard subscription
selected({ key: rowId })      // keyed — only triggers for this key
selected({ key: [a, b] })     // subscribe to multiple keys

setSelected(newId);                          // triggers ALL keyed subs
setSelected(newId, { key: rowId });          // triggers only rowId
setSelected(newId, { key: [oldId, newId] }); // triggers oldId + newId
```

Keys must be `string | number`. No special naming constraints.

## `each()` and `value()`

### What does `value('name', (row) => row.name)` do?

Registers a field-level subscription — only re-executes when `editor.update` mutates that field:

```tsx
each(items, (item, value) => (
  <li>{() => value('name', (row) => row.name)}</li>
))
```

The first argument is a subscription label (any `string | symbol`), not a property path. The label just needs to match between getter and setter.

### Can `value()` be used outside `each()`?

No. It's created per-row by `each()` and only works inside the `renderItem` callback.

### Nested fields

Field keys are arbitrary labels — no dot-path semantics:

```tsx
{() => value('displayName', (row) => row.user.name)}
editor.update(index, (row) => { row.user.name = 'x'; }, ['displayName'])
```

## Subscriptions & Cleanup

### What does `render()` return?

A destroy function:

```tsx
const destroy = render(() => <App />, '#app');
destroy(); // removes all DOM, destroys all subscriptions, calls effect cleanup
```

### Are subscriptions auto-cleaned on DOM removal?

Yes. When an element is removed (via `each()` removal, conditional rendering, or `destroy()`), all subscriptions attached to it are automatically destroyed.

### Effect cleanup timing

The cleanup function runs before the next execution, or when the effect is destroyed:

```tsx
effect(() => {
  const timer = setInterval(() => console.log(count()), 1000);
  return () => clearInterval(timer);
});
```

## Component Props

Props are a plain object snapshot at render time. Pass signal getters for reactivity:

```tsx
function Parent() {
  const [count, setCount] = signal(0);
  return <Child count={count} />;
}

function Child({ count }: { count: SignalGetter<number> }) {
  return <span>{count}</span>; // reactive
}
```

## Event Handling

Event handlers run **outside** the reactive context. Reading a signal inside a handler does NOT create a subscription:

```tsx
// .value is explicit and clear — no subscription created
<button onClick={() => setCount(count.value + 1)}>+1</button>

// count() also creates no subscription (empty execution stack),
// but .value is preferred for clarity
```

## {count} vs {() => count()}

Both are equivalent. Use `{count}` for simple getter reads, `{() => expr()}` for computed expressions:

```tsx
<span>{count}</span>             // getter directly
<span>{() => count()}</span>     // arrow function — same thing
<span>{() => a + b}</span>       // computation
```

## `prop:` prefix

Use `prop:` for DOM properties that need direct assignment instead of `setAttribute`:

```tsx
<input prop:value={text} />          // element.value = text
<input prop:checked={true} />        // element.checked = true
<div prop:innerHTML={html} />        // element.innerHTML = html
```

Common cases: form element values, `innerHTML`, `textContent`.

## Routing

No built-in router. `@knno/jsx` is unopinionated about routing. Use the optional `@knno/jsx-router` package for hash-based routing:

```bash
npm install @knno/jsx-router
```

```tsx
import { Router, Route, Outlet } from '@knno/jsx-router';

render(() => (
  <Router>
    <Route path="/" element={() => <Home />} />
    <Route path="/users" element={() => <UsersLayout />}>
      <Route path="/:id" element={({ id }: RouteParams) => <User id={id} />}>
        <Route path="/posts" element={({ outlet }: Record<string, unknown>) =>
          outlet ? (outlet as () => unknown)() : <PostsList />
        }>
          <Route path="/:slug" element={({ id, slug }: RouteParams) =>
            <Post id={id} slug={slug} />
          } />
        </Route>
      </Route>
    </Route>
  </Router>
), '#app');
```

One application, one router instance. Routes define a hierarchy via `<Route>` nesting; parent routes render children via `<Outlet />`. Hash-based — no server config.

Nested `<Route>` uses children as child routes, not as UI content. To wrap child content, use `<Outlet>` in the parent's component.

Not compatible with React-specific routers (React Router, TanStack Router) — those depend on React internals.

## Deep Object Reactivity

`signal({ a: { b: 1 } })` does NOT deeply proxy nested objects. Mutating `state.value.a.b = 2` will NOT trigger updates. Use immutable replacement:

```tsx
const [state, setState] = signal({ a: { b: 1 } });

// Replace the whole object
setState({ a: { b: 2 } });

// Or structuredClone + mutate
const next = structuredClone(state.value);
next.a.b = 2;
setState(next);
```

For convenience, wrap this pattern into a reusable helper:

```tsx
function store<T extends object>(initial: T) {
  const [get, set] = signal(structuredClone(initial));
  return {
    get,
    set,
    update(mutator: (draft: T) => void) {
      const draft = structuredClone(get.value);
      mutator(draft);
      set(draft);
    },
  };
}

const state = store({ a: { b: 1 }, items: [1, 2, 3] });
state.get().a.b;        // read
state.update((d) => { d.a.b = 2; d.items.push(4); });  // mutate & trigger
```

This follows the Immer pattern — explicit cloning, no Proxy magic. No built-in `store` is provided; copy this helper when needed.

### Going further: custom editor with granular updates

For fine-grained control (like `arraySignal`'s field-level updates), you can build your own editor using `signal<T, C>` with a custom change descriptor type. The key idea: the setter accepts typed change descriptors, you decide how to handle them in your subscription logic. This is the same pattern `arraySignal` uses for field-level updates — and it's available to you for any data structure.

```tsx
import { signal } from '@knno/jsx';
import type { SignalGetter, ChangeDescriptor } from '@knno/jsx';

// 1. Define your custom change types
type TodoChanges =
  | { type: 'toggle'; id: number }
  | { type: 'updateText'; id: number; text: string }
  | { type: 'reorder'; from: number; to: number };

// 2. Create a signal typed with your changes
const [todos, setTodos] = signal<Todo[], TodoChanges>([]);

// 3. Use typed setter
setTodos(current, { changed: { type: 'toggle', id: 5 } });
//                             ^ type-safe: only TodoChanges members allowed
```

For field-level updates on arrays, `editor.update` handles this pattern internally — pass field keys to trigger only the matching subscriptions.

## TypeScript Types

All major types are exported:

```tsx
import type {
  Signal,           // [SignalGetter<T>, SignalSetter<T>]
  SignalGetter<T>,  // () => T
  SignalSetter<T>,  // (value: T, options?) => void
  Subscription,     // raw subscription object
  ChangeDescriptor, // change descriptor union
  RenderCtx,        // render context
  ArrayEditor<T>,   // editor returned by arraySignal
  Context<T>,       // context handle
} from '@knno/jsx';
```

## Error Boundary

No built-in component-level Error Boundary needed. Function components are plain function calls — just use `try/catch`:

```tsx
function MySection() {
  try {
    return <RiskyWidget />;
  } catch (e) {
    return <p>This section failed, but the rest of the page is fine.</p>;
  }
}
```

For subscription errors (microtask execution), use the global `onError()` handler:

```tsx
import { onError } from '@knno/jsx';

onError((error, { owner, sub }) => {
  console.error('Subscription error:', error, 'Owner:', owner?.tagName);
  // Log to your error reporting service
});
```

Without `onError`, subscription errors are logged via `console.error`. The failing subscription stops, but the rest continues.

## Spread Attributes

Spread attributes (`{...props}`) work at runtime — they iterate and set each key individually. Only the compile-time optimizer doesn't optimize them (they fall back to runtime prop dispatch).

```tsx
const props = { class: 'btn', disabled: true };
<button {...props}>Click</button>  // works
```

## `prop:` Prefix

Any DOM property works — no whitelist. If a property exists on the DOM element, `prop:` sets it directly via `element[key] = value` instead of `setAttribute`.

## arraySignal Duplicate Keys

When `keyFn` returns duplicate values, behavior is undefined — reconciliation assumes unique keys. Avoid duplicates.

## Nested Context

Inner Provider overrides the outer one for its subtree. This matches standard Provider semantics:

```tsx
const Theme = createContext('light');

Theme.provide('dark', () => (
  <div>
    {() => Theme.use()()}  // 'dark'
    {Theme.provide('blue', () => (
      <div>{() => Theme.use()()}</div>  // 'blue' — inner overrides
    ))}
  </div>
));
```

## SSR Hydration

`useWindowContext` renders static HTML only. There is no hydration mechanism — the client-side `render()` call creates fresh DOM. For interactive pages, render on the client or use a hybrid approach (SSR for static content, client render for interactive parts).

## Async / Loading States

No built-in Suspense mechanism. Async data loading is handled manually with signals:

```tsx
const [data, setData] = signal(null);
const [loading, setLoading] = signal(true);

async function fetchData() {
  setLoading(true);
  try {
    const res = await fetch('/api/data');
    setData(await res.json());
  } finally {
    setLoading(false);
  }
}

function App() {
  return (
    <div>
      {() => loading() ? <p>Loading...</p> : <DataView data={data()!} />}
    </div>
  );
}
```

## Optimizer Compatibility

### What gets optimized?

Static HTML elements, static attributes, static text → template cloning.  
Dynamic attributes → precise DOM bindings.

### What falls back to runtime?

Components (uppercase tags), spread attributes, dynamic children with JSX inside, dynamic tag names.

### Does `each()` get optimized?

The callback's inner JSX is optimized. The `each()` call itself is a runtime API.

### Should I use the optimizer in development?

Not necessary. It adds build time. Use it for production builds only.
