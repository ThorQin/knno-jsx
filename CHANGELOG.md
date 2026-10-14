# Changelog

All notable changes to this project will be documented in this file.

The format is based on [Keep a Changelog](https://keepachangelog.com/en/1.1.0/),
and this project adheres to [Semantic Versioning](https://semver.org/spec/v2.0.0.html).

## [2.7.5] - 2026-10-14

### Fixed
- **A subscription that would become its own parent (`parent === sub`) now throws instead of hanging the browser.**
  When a component's element is created in a *parent* scope — most commonly by passing it as a prop value
  (`<Head right={<CopyButton />} />`) or storing it in a variable — and that component reads a signal while
  rendering, the subscription ended up linked to itself. Any later signal write then walked the parent chain
  forever inside `hasAncestorInQueue` (`while (p = p.parent)`), which pinned the browser's main thread at
  ~100% CPU with no logs, no breakpoints and no way to attach a debugger. `linkParent` now throws
  `parent === sub: a component must consume signals in its own scope` at the moment such a link is about to
  be created, so the mistake surfaces as a normal error with a stack instead. Fix the call site by consuming
  the signal inside the component's own scope — e.g. have the component return a render function
  (`return () => <button class={copied() ? 'is-copied' : ''} />`).

## [2.7.4] - 2026-09-30

### Fixed
- **`editor.update(SetFieldUpdate[])` (batch update with a different mutator per row) now works.**
  The overload was declared in the public `ArrayEditor<T>` type and documented, but was unreachable
  at runtime: `update` dispatched on `typeof value !== 'function'` before looking at the first
  argument shape, and the `SetFieldUpdate[]` form never passes a second argument, so it fell into
  the whole-row replacement branch and did `arr[<array>] = undefined` — a silent no-op. The
  dispatch now recognises the shape first. `update([])` is also a proper no-op now instead of
  mutating a stray string key.

## [2.7.3] - 2026-09-23

### Fixed
- **Children that evaluate to a boolean now render nothing** — in the reactive path too.
  Previously `valueToNodes` / `updateDOM` stringified them, so the very common
  `{cond && <X />}` idiom printed a literal `"false"` when `cond` was `false` (and only in
  reactive position, since the static path `appendAll` already skipped booleans).
  Behavior is now uniform and matches React/Preact/Solid. Numbers are unaffected
  (`{0}` still renders `"0"`).

## [2.7.2] - 2026-08-25

### Added
- `styles()` utility function for merging CSS style objects with reactive support

### Changed
- `ChildType` now supports `null` for conditional rendering patterns like `{condition ? <A /> : null}`

## [2.7.1] - 2026-08-24

### Added
- `registerRefCleanup()` for registering ref cleanup callbacks via subscription registry

### Changed
- **BREAKING**: Removed `REF_CLEANUP` symbol export (introduced in 2.7.0)
- Ref cleanup mechanism moved from element properties (`elm[REF_CLEANUP]`) to subscription registry (`subscription.refCleanups`)
- Optimizer updated to use `registerRefCleanup` pattern
- @knno/jsx-optimizer updated to 2.2.7
- @knno/jsx-router updated to 1.2.5

### Fixed
- Nested element ref cleanup not triggering in conditional rendering
- Component instance ref cleanup never triggering
- Reactive row (renderItem returns function) child subscription leak on row disposal

## [2.7.0] - 2026-08-21

### Added
- `effect()` now returns a `dispose()` function for manual cleanup, including nested effects

## [2.6.11] - 2026-08-10

### Added
- `ProxySubscription` — avoid `linkParent` children transfer in `each()`
- `popTracking` and `pushTracking` added to public exports

### Fixed
- Guard `REF_CLEANUP` with `typeof` check to prevent errors on non-function values
- Event listener handling now uses DOM properties instead of `addEventListener`
- Optimizer: use `addEventListener` for custom events; `KNOWN_EVENTS` whitelist for DOM property assignment
- Only treat returned function as cleanup when `skipUpdateDOM` is true

## [2.6.2] - 2026-07-09

### Fixed
- Prevent ref callbacks from creating unintended signal subscriptions

## [2.6.1] - 2026-07-06

### Fixed
- Minor bug fixes and improvements

## [2.6.0] - 2026-07-03

### Changed
- Improved DOM update logic with new `syncReplace` function for better node management
- Refactored array-signal cleanup and row replacement logic

### Fixed
- DOM node replacement now correctly syncs parent subscription chains

## [2.5.1] - 2026-06-28

### Fixed
- `setCSS` transition break
- Reconciliation O(n²) performance issue
- Style optimizer bug and split handling

## [2.5.0] - 2026-06-27

### Added
- `createContext` for reactive context management
- `prop:` prefix for direct DOM property binding (`prop:value`, `prop:checked`, `prop:innerHTML`)
- Array signal editor `move()` functionality
- Vite plugin for JSX optimization (`@knno/jsx-optimizer`)

### Changed
- Renamed `useContext` to `useWindowContext` for clarity
- Improved array reconciliation logic

## [2.1.0] - 2026-06-05

### Changed
- Refactored signal system and editor API
- Updated array signal implementation

## [2.0.1] - 2026-06-03

### Fixed
- Minor bug fixes

## [2.0.0] - 2026-06-03

### Added
- Reactive signal system with fine-grained updates
- Keyed subscriptions for O(1) list item selection
- `arraySignal` with field-level subscriptions via `value(key, getter)`
- `each()` for reactive list rendering with automatic DOM diffing
- `effect()` for side effects with auto-cleanup
- `track()` for manual reactive subscriptions bound to DOM elements
- `derived()` for computed signal values
- `keepAlive()` for subscriptions surviving parent re-renders
- `render()` function returning destroy callback
- Class components via `Component` base class
- `cls()` utility for CSS class merging
- `unsafe()` for raw HTML injection
- SVG and MathML namespace support via `NS.svg()` and `NS.math()`
- `onError()` global error handler for subscription errors
- SSR support with `useWindowContext` and `useWindowContextAsync`
- WebComponents lifecycle management

### Changed
- Migrated from DocumentFragment to children arrays for DOM operations
- Refactored subscription management with lazy children initialization
- Replaced `ListEditor` with `arrayEditor` API
- Renamed `FieldHelper` to `FieldAccessor`

---

For versions prior to 2.0.0, see the git history.
