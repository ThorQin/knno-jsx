import { Route, requiresAuth } from '@knno/jsx-router';
import type { RouteParams } from '@knno/jsx-router';
import {
	Home, BasicModes,
	NestedLayout, NestedPageA, NestedPageB,
	UrlParamsDemo, WildcardDemo, SearchParamsDemo, NavigateDemo,
	GuardBasic, GuardEnter, GuardAuth,
	KeepAliveLayout, KeepAlivePageA, KeepAlivePageB,
	TransitionsDemo,
	LoaderDemo, fakeLoader, LoadingPlaceholder, LoaderError, LoadingBarDemo,
	ScrollDemo, TitleDemo, LazyDemo, LazyPage,
	NavCompDemo, RedirectDemo,
	AdminPage, LoginFake, BlockedPage, isLoggedIn,
} from './demos';

export function createRoutes() {
	// Lazy loading demo — element returns Promise (dynamic import)
	const lazyPageLoader = () => import('./demos/LazyDemo').then(m => m.LazyPage);

	return [
		<Route path="/" element={() => <Home />} />,
		<Route path="/basic" element={() => <BasicModes />} />,
		<Route path="/nested" element={() => <NestedLayout />}>
			<Route path="/page-a" element={() => <NestedPageA />} />
			<Route path="/page-b" element={() => <NestedPageB />} />
		</Route>,
		<Route path="/params/:id" element={({ id }: RouteParams) => <UrlParamsDemo id={id} />} />,
		<Route path="/wildcard/*" element={({ '*': rest }: RouteParams) => <WildcardDemo rest={rest} />} />,
		<Route path="/search" element={() => <SearchParamsDemo />} />,
		<Route path="/navigate" element={() => <NavigateDemo />} />,

		// Guards
		<Route path="/guards/basic" element={() => <GuardBasic />} />,
		<Route path="/guards/enter" element={() => <GuardEnter />} />,
		<Route path="/guards/blocked" element={() => <BlockedPage />}
			beforeEnter={() => '/guards/enter'} />,
		<Route path="/guards/auth" element={() => <GuardAuth />} />,
		<Route path="/guards/admin" element={() => <AdminPage />}
			beforeEnter={requiresAuth(() => isLoggedIn())} />,
		<Route path="/login" element={() => <LoginFake />} />,

		// KeepAlive
		<Route path="/keep-alive" element={() => <KeepAliveLayout />}>
			<Route path="/a" element={() => <KeepAlivePageA />} keepAlive />
			<Route path="/b" element={() => <KeepAlivePageB />} keepAlive />
		</Route>,

		// Transitions
		<Route path="/transitions" element={() => <TransitionsDemo />}
			enterClass="fade-in" leaveClass="fade-out" />,

		// Data Loader
		<Route path="/loader" element={(p: Record<string, unknown>) => <LoaderDemo {...p} />}
			loader={(p: Record<string, string>) => fakeLoader(p)}
			loading={() => <LoadingPlaceholder />}
			errorElement={() => <LoaderError />} />,

		// Loading Bar
		<Route path="/loading" element={() => <LoadingBarDemo />} />,

		// Scroll
		<Route path="/scroll" element={() => <ScrollDemo />} />,

		// Title
		<Route path="/title" element={() => <TitleDemo />} title="Router Demo - Page Title" />,

		// Lazy
		<Route path="/lazy" element={() => <LazyDemo />}>
			<Route path="/hello" element={lazyPageLoader} />
		</Route>,

		// Navigate Component
		<Route path="/navigate-comp" element={() => <NavCompDemo />}>
			<Route path="/redirect" element={() => <RedirectDemo />} />
		</Route>,
	];
}
