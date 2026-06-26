# @knno/jsx-router

[![CI](https://gitee.com/thor.qin/knno-jsx/badge.svg)](https://gitee.com/thor.qin/knno-jsx/actions)

Hash-based reactive router for `@knno/jsx`. Single-router-per-app, no virtual DOM, fine-grained reactive updates.

```tsx
import { Router, Route, Outlet } from '@knno/jsx-router';

render(() => (
	<Router>
		<Route path="/" element={() => <Home />} />
		<Route path="/users" element={() => <UsersLayout />}>
			<Route path="/:id" element={({ id }) => <UserProfile id={id} />} />
		</Route>
	</Router>
), '#app');
```

## Install

```bash
npm install @knno/jsx-router
```

Requires `@knno/jsx` as a peer dependency.

## API

### `<Router>`

Root router component. Must be a single instance per app.

```tsx
<Router>
	<Route path="/" element={() => <Home />} />
	<Route path="/about" element={() => <About />} />
</Router>
```

Optional `layout` prop wraps every matched route:

```tsx
<Router layout={(child) => <AppShell>{child}</AppShell>}>
	<Route path="/" element={() => <Home />} />
</Router>
```

### `<Route>`

Defines a route. Used only inside `<Router>` or nested in another `<Route>`.

```tsx
<Route path="/users/:id" element={({ id }: RouteParams) => <User id={id} />} />
```

| Prop | Type | Description |
|------|------|-------------|
| `path` | `string` | URL pattern. Supports `:param` segments and `*` wildcard |
| `element` | `unknown` \| `(params: RouteParams) => unknown` | Static JSX or function called on match with merged params |
| `children` | `RouteConfig[]` (via JSX nesting) | Nested child routes |

**`element` 必须是函数**（不是 `<Component />` 直接写），因为 knno 的 JSX 会立即创建 DOM。函数形式延迟到匹配时才创建：

```tsx
// ✅ 正确
<Route path="/:id" element={({ id }: RouteParams) => <User id={id} />} />

// ❌ 错误 —— 路由还没匹配就创建了 DOM
<Route path="/:id" element={<User id="??" />} />
```

无参数的静态路由也可以用函数：

```tsx
<Route path="/" element={() => <Home />} />
```

### `<Outlet>`

Renders the matched child route. Use inside a route component that has children.

```tsx
function UsersLayout() {
	return (
		<div>
			<nav>...</nav>
			<section><Outlet /></section>
		</div>
	);
}
```

Optional fallback when no child matches:

```tsx
<Outlet><p>Select an item</p></Outlet>
```

### `navigate()`, `params()`, `path()`

Module-level helpers for the active router instance.

```tsx
import { navigate, params, path } from '@knno/jsx-router';

// Navigate programmatically
<button onClick={() => navigate('/about')}>Go</button>

// Read current params/path reactively in JSX
<span>Current: {path}</span>
<span>ID: {params}</span>
```

`params` and `path` are reactive `SignalGetter`s — pass them directly in JSX for fine-grained updates.

### `createRouter()`

Low-level API. Use `<Router>` instead unless you need programmatic control.

```tsx
import { createRouter } from '@knno/jsx-router';

const router = createRouter({
	routes: [
		{ path: '/', element: () => <Home /> },
		{ path: '/users/:id', element: ({ id }) => <User id={id} /> },
	],
	layout: (child) => <AppShell>{child}</AppShell>,
});

// In your component:
<div>{router.outlet}</div>
```

Returns `{ outlet, path, params, navigate }`.

## Route Patterns

### URL params

```tsx
<Route path="/users/:id/posts/:slug" element={({ id, slug }: RouteParams) => (
	<Post id={id} slug={slug} />
)} />
```

### Wildcard

```tsx
<Route path="/files/*" element={({ '*': rest }: RouteParams) => (
	<FileBrowser path={rest} />
)} />
```

### Nested routes with layout

```tsx
<Route path="/dashboard" element={() => <DashboardLayout />}>
	<Route path="/" element={() => <Overview />} />
	<Route path="/settings" element={() => <Settings />} />
	<Route path="/users" element={() => <UsersLayout />}>
		<Route path="/:id" element={({ id }: RouteParams) => <UserProfile id={id} />}>
			<Route path="/posts" element={({ outlet }: Record<string, unknown>) =>
				outlet ? (outlet as () => unknown)() : <PostsList />
			}>
				<Route path="/:slug" element={({ id, slug }: RouteParams) => (
					<Post id={id} slug={slug} />
				)} />
			</Route>
		</Route>
	</Route>
</Route>
```

Each parent renders its child via `<Outlet />`. The chain resolves bottom-up — leaf renders first, then wraps in each parent.

### Splitting route config across files

```tsx
// routes/users.tsx
import { Route } from '@knno/jsx-router';

export const userRoutes = [
	<Route path="/users" element={() => <UsersLayout />}>
		<Route path="/:id" element={({ id }: RouteParams) => <User id={id} />} />
	</Route>,
];
```

```tsx
// Router.tsx
import { Route, Router } from '@knno/jsx-router';
import { userRoutes } from './routes/users';
import { postRoutes } from './routes/posts';

export function AppRouter() {
	return (
		<Router>
			<Route path="/" element={() => <Home />} />
			{userRoutes}
			{postRoutes}
		</Router>
	);
}
```

### Conditional rendering (switch vs layout)

**Layout pattern** — always show parent, child renders inside `<Outlet />`:

```tsx
function DashboardLayout() {
	return (
		<div>
			<Sidebar />
			<main><Outlet /></main>
		</div>
	);
}
```

**Switch pattern** — child replaces parent content entirely:

```tsx
<Route path="/items" element={({ outlet }: Record<string, unknown>) => {
	if (outlet) return (outlet as () => unknown)();
	return <ItemList />;
}}>
	<Route path="/:id" element={({ id }: RouteParams) => <ItemDetail id={id} />} />
</Route>
```

### Programming navigation

```tsx
import { navigate } from '@knno/jsx-router';

<button onClick={() => navigate('/')}>Logout</button>
```

Also works before Router is created (falls back to setting `location.hash` directly).

## TypeScript

```tsx
import type { RouteParams } from '@knno/jsx-router';

// Element function receives RouteParams
<Route path="/:id" element={({ id }: RouteParams) => <User id={id} />} />

// When also accessing outlet in params
<Route path="/items" element={(p: RouteParams & { outlet?: unknown }) => {
	if (p.outlet) return (p.outlet as () => unknown)();
	return <ItemList />;
}} />
```

## Design Notes

- **One router per app.** Module-level state (`navigate`, `params`, `path`) reads from the single active router instance.
- **Hash-based.** Uses `hashchange` event. No server-side support. URLs look like `#/users/42`.
- **Bottom-up rendering.** Nested route chain renders from leaf to root. Each level stores its output in a signal, parent subscribes via `<Outlet />`.
- **Stable signal references.** Outlet signals are allocated once per depth index and reused across navigation — track subscriptions stay valid.
