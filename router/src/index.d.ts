import type { SignalGetter } from '@knno/jsx';
/** Route params are URL segment values — always strings. */
export type RouteParams = Record<string, string>;
export type RouteConfig = {
    path: string;
    /** The UI for this route. Can be:
     * - A static JSX value (for routes without dynamic params)
     * - A function called on match with merged params.
     *   Type params with `RouteParams` for destructuring:
     *
     * ```tsx
     * <Route path="/" element={<Home />} />
     * <Route path="/:id" element={({ id }: RouteParams) => <UserProfile id={id} />} />
     * ``` */
    element: unknown | ((params: RouteParams) => unknown);
    children?: RouteConfig[];
};
export type Router = {
    outlet: SignalGetter<unknown>;
    path: SignalGetter<string>;
    params: SignalGetter<Record<string, string>>;
    navigate: (path: string) => void;
};
export type RouterOptions = {
    routes: RouteConfig[];
    layout?: (child: unknown) => unknown;
};
/**
 * Renders the matched child route. Use inside a route component that has children.
 *
 * ```tsx
 * function UsersLayout() {
 *   return (
 *     <div>
 *       <nav>...</nav>
 *       <section><Outlet /></section>
 *     </div>
 *   );
 * }
 * ```
 * Optional fallback when no child matches:
 * ```tsx
 * <Outlet><p>Select a user</p></Outlet>
 * ```
 */
export declare function Outlet(props?: {
    children?: unknown;
}): Node;
/**
 * Creates a route config object. Use in JSX to define route configs:
 *
 * ```tsx
 * const routes = [
 *   <Route path="/" element={<Home />} />,
 *   <Route path="/users" element={<UsersLayout />}>
 *     <Route path="/:id" element={<UserProfile />} />
 *   </Route>,
 * ];
 * ```
 */
export declare function Route(props: {
    path: string;
    element: unknown;
    children?: unknown;
}): Node;
/**
 * Programmatic navigation. Works after `<Router>` has been created.
 * Falls back to setting `location.hash` directly.
 *
 * ```tsx
 * import { navigate } from '@knno/jsx-router';
 * <button onClick={() => navigate('/about')}>Go</button>
 * ```
 */
export declare function navigate(to: string): void;
/** Current route params (reactive signal, read-only in JSX). */
export declare function params(): SignalGetter<Record<string, string>>;
/** Current path (reactive signal, read-only in JSX). */
export declare function path(): SignalGetter<string>;
/**
 * Root router component.
 *
 * ```tsx
 * import { Router, Route } from '@knno/jsx-router';
 *
 * render(() => (
 *   <Router>
 *     <Route path="/" element={() => <Home />} />
 *     <Route path="/users" element={() => <UsersLayout />}>
 *       <Route path="/:id" element={({ id }) => <UserProfile id={id} />} />
 *     </Route>
 *   </Router>
 * ), '#app');
 * ```
 */
export declare function Router(props: {
    children?: unknown;
    layout?: (child: unknown) => unknown;
}): Node;
export declare function createRouter(options: RouterOptions): Router;
