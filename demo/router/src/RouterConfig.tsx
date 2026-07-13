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
		<Route path="/" element={() => <Home />} breadcrumb="Home" />,
		<Route path="/basic" element={() => <BasicModes />} breadcrumb="Basic" />,
		<Route path="/nested" element={() => <NestedLayout />} breadcrumb="Nested">
			<Route path="/page-a" element={() => <NestedPageA />} breadcrumb="Page A" />
			<Route path="/page-b" element={() => <NestedPageB />} breadcrumb="Page B" />
		</Route>,
		<Route path="/params/:id" element={({ id }: RouteParams) => <UrlParamsDemo id={id} />}
			breadcrumb={({ id }: Record<string, string>) => `Param: ${id}`} />,
		<Route path="/wildcard/*" element={({ '*': rest }: RouteParams) => <WildcardDemo rest={rest} />}
			breadcrumb="Wildcard" />,
		<Route path="/search" element={() => <SearchParamsDemo />} breadcrumb="Search" />,
		<Route path="/navigate" element={() => <NavigateDemo />} breadcrumb="Navigate" />,

		// Guards
		<Route path="/guards/basic" element={() => <GuardBasic />} breadcrumb="Basic" />,
		<Route path="/guards/enter" element={() => <GuardEnter />} breadcrumb="Enter" />,
		<Route path="/guards/blocked" element={() => <BlockedPage />}
			beforeEnter={() => '/guards/enter'} breadcrumb="Blocked" />,
		<Route path="/guards/auth" element={() => <GuardAuth />} breadcrumb="Auth" />,
		<Route path="/guards/admin" element={() => <AdminPage />}
			beforeEnter={requiresAuth(() => isLoggedIn())} breadcrumb="Admin" />,
		<Route path="/login" element={() => <LoginFake />} breadcrumb="Login" />,

		// KeepAlive
		<Route path="/keep-alive" element={() => <KeepAliveLayout />} breadcrumb="KeepAlive">
			<Route path="/a" element={() => <KeepAlivePageA />} keepAlive breadcrumb="Page A" />
			<Route path="/b" element={() => <KeepAlivePageB />} keepAlive breadcrumb="Page B" />
		</Route>,

		// Transitions
		<Route path="/transitions" element={() => <TransitionsDemo />}
			enterClass="fade-in" leaveClass="fade-out" breadcrumb="Transitions" />,

		// Data Loader
		<Route path="/loader" element={(p: Record<string, unknown>) => <LoaderDemo {...p} />}
			loader={(p: Record<string, string>) => fakeLoader(p)}
			loading={() => <LoadingPlaceholder />}
			errorElement={() => <LoaderError />}
			breadcrumb="Loader" />,

		// Loading Bar
		<Route path="/loading" element={() => <LoadingBarDemo />} breadcrumb="Loading" />,

		// Scroll
		<Route path="/scroll" element={() => <ScrollDemo />} breadcrumb="Scroll" />,

		// Title
		<Route path="/title" element={() => <TitleDemo />} title="Router Demo - Page Title" breadcrumb="Title" />,

		// Lazy
		<Route path="/lazy" element={() => <LazyDemo />} breadcrumb="Lazy">
			<Route path="/hello" element={lazyPageLoader} breadcrumb="Hello" />
		</Route>,

		// Navigate Component
		<Route path="/navigate-comp" element={() => <NavCompDemo />} breadcrumb="Navigate Comp">
			<Route path="/redirect" element={() => <RedirectDemo />} breadcrumb="Redirect" />
		</Route>,
	];
}
