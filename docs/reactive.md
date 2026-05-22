# Reactive System

## Overview

`@knno/jsx` provides a fine-grained reactive system without a virtual DOM. It uses two primitives:

- **`Signal<T>`** — holds a value; subscribers are notified on change
- **`reactive(() => ...)`** — a reactive block that re-renders DOM when any accessed signal changes

Signals update text nodes, attributes, and styles in-place. Reactives replace DOM subtrees by inserting/removing nodes around a comment anchor.

## Architecture

```mermaid
graph TB
    subgraph Primitives
        S[Signal<T>]
        R[ReactiveNode]
    end

    subgraph "DOM Operations"
        TN[TextNode]
        AT[Attribute]
        ST[Style]
        DOM[DOM Subtree]
    end

    subgraph "Tracking System"
        CR[currentReactor]
        RT[reactiveTrackingDisabled]
    end

    S -->|fine-grained| TN
    S -->|fine-grained| AT
    S -->|fine-grained| ST
    R -->|coarse-grained| DOM
    CR -.->|collects deps| S
    RT -.->|gates tracking| S
```

## Signal

A `Signal` is a reactive container. Reading `.value` inside a reactive context automatically tracks the dependency.

```ts
const count = signal(0);

// Read — tracks if inside a reactive
console.log(count.value); // 0

// Write — notifies all subscribers
count.value = 1;
```

### Signal.get() Flow

```mermaid
sequenceDiagram
    participant User
    participant Signal
    participant Tracker as currentReactor
    participant Flag as trackingDisabled

    User->>Signal: signal.value (getter)
    Signal->>Flag: Check reactiveTrackingDisabled
    alt trackingDisabled == false AND currentReactor exists
        Signal->>Tracker: _track(this signal)
        Tracker-->>Signal: Add to signals Set
    end
    Signal-->>User: Return current value
```

### Signal.set() Flow

```mermaid
sequenceDiagram
    participant User
    participant Signal
    participant Subs as Subscribers

    User->>Signal: signal.value = newValue
    Signal->>Signal: Object.is check — skip if same
    Signal->>Signal: Update internal value
    Signal->>Subs: Snapshot to Array
    loop For each subscriber
        Signal->>Subs: fn() — trigger re-run
    end
```

## Reactive

A `reactive` block creates a `ReactiveNode` with a `mount(parent)` method. When mounted, it:

1. Creates a comment anchor (`<!--knno-reactive-->`)
2. Enables tracking and runs the render function
3. Collects all signals accessed during render
4. Subscribes to those signals for future re-runs
5. Inserts the rendered DOM before the anchor

```ts
const count = signal(0);

reactive(() => (
    <div>Count: {count}</div>
)).mount(container);
```

### Reactive Lifecycle

```mermaid
flowchart TD
    A["reactive(fn) called"] --> B[Returns ReactiveNode]
    B --> C["mount(parent) called"]
    C --> D[Create comment anchor]
    D --> E[Append anchor to parent]
    E --> F[enableReactiveTracking]
    F --> G[run]

    subgraph run [run — Re-render]
        G --> H[Unsubscribe old signals]
        H --> I[Clear signals Set]
        I --> J[Set currentReactor]
        J --> K[Execute render fn]
        K --> L[Restore currentReactor]
        L --> M[Subscribe to new signals]
        M --> N{parent && anchor?}
        N -->|No| O[Return — not yet mounted]
        N -->|Yes| P[Remove old children from DOM]
        P --> Q{"result type?"}
        Q -->|null/undefined| R[children = null, done]
        Q -->|DocumentFragment| S[Extract childNodes, insertBefore anchor]
        Q -->|Node| T[Insert node before anchor]
    end

    M -.->|signal changes| G
```

## Tracking Isolation

`appendAll` and `jsxGen` wrap their child-processing logic with `disableReactiveTracking()`. This prevents fine-grained signal bindings (text nodes, attributes) from being collected as dependencies of the outer reactive.

```mermaid
flowchart LR
    subgraph "Outer Reactive run()"
        A[render fn executes] --> B[JSX: <div>]
        B --> C["jsxGen — tracking DISABLED"]
        C --> D["Signal in text: {count}"]
        D --> E["appendAll — tracking DISABLED"]
        E --> F["Signal in children: {name}"]
    end

    C -.->|fine-grained| G[Direct subscribe to text node]
    E -.->|fine-grained| H[Direct subscribe to children]

    style C fill:#ff9999
    style E fill:#ff9999
```

### Why This Matters

Without tracking isolation, the outer reactive would re-run the **entire** JSX tree on every signal change, defeating the purpose of fine-grained updates. By disabling tracking during `appendAll`/`jsxGen`, only the specific text node or attribute re-renders.

```mermaid
sequenceDiagram
    participant Outer as Outer Reactive
    participant jsxGen
    participant appendAll
    participant Signal

    Outer->>jsxGen: Create <div>
    Note over jsxGen: tracking DISABLED
    jsxGen->>appendAll: Process children
    Note over appendAll: tracking DISABLED
    appendAll->>Signal: Read .value (text binding)
    Signal-->>appendAll: Return value
    appendAll->>Signal: Subscribe directly (fine-grained)
    Note over appendAll: tracking ENABLED again
    Note over jsxGen: tracking ENABLED again
    jsxGen-->>Outer: Return <div>
```

## Nested Reactives

When a `reactive` is passed as a child to JSX, `appendAll` detects it and calls `mount()`:

```ts
reactive(() => (
    <div>
        {reactive(() => <span>{count}</span>)}
    </div>
))
```

```mermaid
flowchart TD
    A["Outer reactive run"] --> B["JSX generates <div>"]
    B --> C["appendAll processes children"]
    C --> D["Child is ReactiveNode?"]
    D -->|Yes| E["child.mount(div)"]
    E --> F[Inner reactive creates anchor in div]
    F --> G[Inner reactive run — tracking ENABLED]
    G --> H[Inner reads count, subscribes]
    H --> I[Inner inserts <span> before anchor]
    D -->|No| J[Normal append]

    style E fill:#99ff99
    style G fill:#99ff99
```

### Nested Reactive Update Flow

```mermaid
sequenceDiagram
    participant Outer as Outer Reactive
    participant Inner as Inner Reactive
    participant Signal as count Signal

    Note over Outer,Signal: Initial render — both subscribe to count

    Signal->>Outer: count changed — outer re-runs
    Outer->>Outer: Unsubscribe old signals
    Outer->>Outer: Re-render JSX, creates NEW inner reactive
    Outer->>Inner(old): Old DOM removed from parent
    Outer->>Inner(new): mount(new div)
    Inner(new)->>Signal: Subscribe to count

    Note over Inner(old): ⚠ Old inner still subscribed to count
    Signal->>Inner(old): count changed — old inner re-runs
    Note over Inner(old): anchor.parentNode !== parent — no-op

    Signal->>Inner(new): count changed — new inner re-runs
    Inner(new)->>Inner(new): Update <span> text
```

### Known Limitation: Subscription Leak

When an outer reactive re-renders and replaces its children, **nested reactives from the previous render are not unsubscribed**. Their subscriptions remain attached to the signals they tracked.

This is currently **harmless** because:
- The old reactive's anchor comment has been removed from the DOM
- The `anchor.parentNode === parent` guard prevents any DOM mutation

However, in long-running apps with frequent toggle cycles, stale subscriptions accumulate in memory. This will be addressed in Phase 2.

## Signal in JSX Children

When a `Signal` appears directly as a JSX child, `appendAll` creates a text node and subscribes to the signal:

```tsx
<div>{count}</div>
```

```mermaid
flowchart TD
    A[appendAll sees Signal child] --> B[Create TextNode with current value]
    B --> C[Append TextNode to parent]
    C --> D[Subscribe: on change, update TextNode.data]
```

## Signal in JSX Attributes

When a `Signal` is used as an attribute value, `jsxGen` sets the attribute and subscribes:

```tsx
<div title={label} class={className}></div>
```

```mermaid
flowchart TD
    A[jsxGen sees Signal attribute] --> B[Set attribute with current value]
    B --> C[Subscribe: on change, call setAttr again]
```

## Fragment Handling

The `Fragment` function stores children on a `_knnoChildren` property instead of immediately appending them. This ensures nested reactives are mounted to the **real DOM container**, not to the temporary `DocumentFragment`.

```mermaid
flowchart TD
    A["Fragment(children) called"] --> B[Create DocumentFragment]
    B --> C[Store children on _knnoChildren]
    C --> D[Return fragment — no mounting yet]

    D --> E[_appendAllInternal receives fragment]
    E --> F{Has _knnoChildren?}
    F -->|Yes| G[Iterate stored children]
    G --> H[_appendAllInternal each child]
    H --> I[Signals → text binding, Reactives → mount]
    F -->|No| J[Fallback: iterate childNodes]
```

## Render Entry Point

`render()` clears the target container and calls `appendAll` with the result of the render function:

```mermaid
flowchart TD
    A["render(fn, target)"] --> B[Resolve target element]
    B --> C[target.replaceChildren — clear]
    C --> D[Execute fn]
    D --> E[appendAll target, result]
    E --> F{Result type?}
    F -->|Signal| G[Text binding]
    F -->|Reactive| H[Mount reactive]
    F -->|Fragment| I[Process stored children]
    F -->|Node| J[Append directly]
```

## Summary Table

| Primitive | Granularity | DOM Strategy | Use Case |
|-----------|-------------|--------------|----------|
| `Signal` in text | Fine-grained | Update `TextNode.data` | `{count}` |
| `Signal` in attribute | Fine-grained | `setAttribute` | `class={cls}` |
| `Signal` in style | Fine-grained | `style.setProperty` | `style={s}` |
| `reactive()` | Coarse-grained | Replace DOM subtree | Conditional rendering, lists |

## Phase 2 Planned

- **Cleanup on unmount**: Track nested `ReactiveNode` instances mounted during a reactive's `run()`, and unsubscribe them when the parent reactive re-renders.
- **WeakRef or lifecycle hooks**: Prevent memory leaks from stale subscriptions in deeply nested or frequently-toggled reactive trees.
