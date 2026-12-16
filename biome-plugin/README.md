# @knno/jsx-biome-plugin

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

Biome lint rules for [@knno/jsx](https://www.npmjs.com/package/@knno/jsx). Catches the most common fine-grained-reactivity mistake: calling a signal getter **synchronously in JSX**, which attaches the subscription to the nearest ancestor's tracking scope instead of the element's own expression scope.

Requires **Biome 2.6.x** (JavaScript plugin API / manifest support). The plugin API is still a developer preview and may change even in patch releases, so pin your Biome version.

## Installation

```bash
npm install -D @knno/jsx-biome-plugin
# or
pnpm add -D @knno/jsx-biome-plugin
```

## Usage

Add the rule (or the preset) to `biome.json` / `biome.jsonc`:

```json
{
  "plugins": ["@knno/jsx-biome-plugin/noEagerSignalCall"]
}
```

Or enable all rules at once:

```json
{
  "plugins": ["@knno/jsx-biome-plugin/presets/recommended"]
}
```

Then run `biome lint` / `biome check` as usual. Use `biome inspect plugins` to confirm the rule is loaded.

## Rules

The `recommended` preset enables all seven rules; you can also enable them individually:

| Rule | Severity | What it catches |
|------|----------|-----------------|
| `noEagerSignalCall` | error | Getter called synchronously in JSX (`{count()}`) |
| `noEmptySetterCall` | error | `setCount()` with no value — sets the signal to `undefined` |
| `noUnsafeDynamicHtml` | warning | `unsafe()` with a dynamic argument (XSS risk) |
| `usePropValueForInputs` | warning | Reactive `value={...}` on `<input>` / `<textarea>` instead of `prop:value` |
| `noDerivedCleanup` | error | Cleanup function returned from `derived(fn)` |
| `noBareArrayGetter` | error | Rendering an array-signal getter directly (`{items}`) |
| `useEachForArrays` | warning | `.map()` on an array signal instead of `each()` |

## What `noEagerSignalCall` catches

```tsx
const [count, setCount] = signal(0);

// ✗ reported — subscription attaches to an ancestor's scope
<div>{count()}</div>
<input value={count()} />
<div style={{ color: count() > 0 ? 'red' : 'black' }} />
<div>{Math.round(count())}</div>
```

```tsx
// ✓ accepted — getter passed directly, or called inside a deferred function
<div>{count}</div>
<div>{() => count()}</div>
<div style={() => ({ color: count() > 0 ? 'red' : 'black' })} />
<button onClick={() => setCount(count.value + 1)}>+1</button>
```

The same check applies to children, ordinary attributes, `prop:` attributes and nested expressions. Calls inside arrow/function bodies are ignored because they execute later in the framework's own subscription scope.

### `noDerivedCleanup` — why returning a function from `derived()` is wrong

`derived(fn)` is implemented as `signal(fn())` plus `effect(() => set(fn()))`. The effect sees the return value of `set(...)`, which is `undefined`, so **whatever `fn` returns becomes the signal's value** — not a cleanup callback. This leaks the resource and can even invoke the cleanup as a reactive expression:

```tsx
// ✗ `id` leaks; the getter's value is the cleanup function
const tick = derived(() => {
  const id = setInterval(advance, 1000);
  return () => clearInterval(id);
});

// ✓ cleanup belongs in effect()
effect(() => {
  const id = setInterval(advance, 1000);
  return () => clearInterval(id);
});
```

### `noBareArrayGetter` / `useEachForArrays` — array signals in JSX

```tsx
// ✗ error: renders the getter function itself, not the items
<div>{items}</div>

// ! warning: rebuilds the whole list on every update
<div>{items().map(item => <span>{item}</span>)}</div>
<div>{() => items().map(item => <span>{item}</span>)}</div>

// ✓ keyed DOM diffing via the array editor
<div>{each(items, (item, value, index) => <span>{value('name', r => r.name)}</span>)}</div>
```

## How getters are recognized

The rule uses Biome's semantic model to resolve each callee to its binding, then recognizes these declaration forms:

- `const [getter, setter] = signal(...)`
- `const [items, setItems, editor] = arraySignal(...)`
- `const sum = derived(...)`
- aliases: `const alias = getter`
- parameters/destructured props annotated with `SignalGetter<...>`, inline or via a locally declared `type Props = ...` / `interface Props { ... }`

Plain function calls (`unsafe(...)`, `cls(...)`, callbacks typed `() => T`, etc.) are deliberately not reported.

### Known limitations

Biome JS plugins do not expose TypeScript's type checker or the module graph, so getters imported from another module (e.g. `import { count } from './store'`), props types imported from another file, and members such as `props.count()` are **not** detected without a local declaration or `SignalGetter` annotation. Keep signal getters local or declare the props type with `SignalGetter<T>` in the same file to get full coverage.

## Errors vs. intentional code

The rule cannot tell a mistake from a deliberate one-time read — that intent has to be stated in the code. It reports by default, and a suppression comment is the explicit marker that someone checked the behavior and wants the eager read:

```tsx
// biome-ignore lint/plugin: read once on purpose; parent tree updates handle the rest
<div>{count()}</div>
```

The reason after the colon is required by Biome — write what was verified, not just `ignore`. The generic `lint/plugin` form works with any plugin configuration. To silence only this rule, use the fully qualified name (Biome generates it via `biome lint --suppress`, and `biome inspect plugins` shows it):

```tsx
// biome-ignore lint/plugin/@knno/jsx-biome-plugin/noEagerSignalCall: reason
<div>{count()}</div>
```

Suppression comments go on the line before the diagnostic; a JSX `{/* biome-ignore ... */}` comment also works for children:

```tsx
<div>
  {/* biome-ignore lint/plugin: one-time read */}
  {count()}
</div>
```

If the suppression later stops matching anything, Biome reports it as unused — another signal that the code changed and the decision should be revisited.

## License

MIT © Thor Qin
