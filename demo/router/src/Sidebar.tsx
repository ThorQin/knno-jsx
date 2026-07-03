import { navigate, path } from '@knno/jsx-router';

type NavItem = { label: string; href?: string; children?: NavItem[] };

const nav: NavItem[] = [
	{ label: 'Home', href: '/' },
	{ label: 'Basic Modes', href: '/basic' },
	{ label: 'Nested Routes', href: '/nested' },
	{
		label: 'Path & Params', children: [
			{ label: 'URL Params', href: '/params/hello' },
			{ label: 'Wildcard', href: '/wildcard/foo/bar/baz' },
			{ label: 'Search Params', href: '/search?page=2&sort=name' },
		],
	},
	{ label: 'Programmatic Navigate', href: '/navigate' },
	{
		label: 'Guards', children: [
			{ label: 'beforeEach / afterEach', href: '/guards/basic' },
			{ label: 'beforeEnter', href: '/guards/enter' },
			{ label: 'Requires Auth', href: '/guards/auth' },
		],
	},
	{ label: 'KeepAlive', href: '/keep-alive' },
	{ label: 'Transitions', href: '/transitions' },
	{ label: 'Data Loader', href: '/loader' },
	{ label: 'Loading Bar', href: '/loading' },
	{ label: 'Scroll Restoration', href: '/scroll' },
	{ label: 'Page Title', href: '/title' },
	{ label: 'Lazy Loading', href: '/lazy' },
	{ label: 'Navigate Component', href: '/navigate-comp' },
];

function isActive(href: string): boolean {
	const p = path();
	const hrefPath = href.split('?')[0];
	return hrefPath === '/' ? p === '/' : p === hrefPath || p.startsWith(hrefPath + '/');
}

function go(href: string, e: Event): void {
	e.preventDefault();
	navigate(href);
}

export function Sidebar() {
	return (
		<nav>
			<h1>@knno/jsx-router</h1>
			{nav.map(item => {
				const href = item.href;
				return (
				<>
					{href ? (
						<a href="#" onClick={(e: Event) => go(href, e)}
							class={() => isActive(href) ? 'active' : ''}
						>{item.label}</a>
					) : (
						<><div style="margin-top:8px;font-size:12px;color:#888;padding-left:10px;">{item.label}</div></>
					)}
					{item.children?.map(ch => {
						const chHref = ch.href;
						return (
						<div class="group">
							{chHref ? (
								<a href="#" onClick={(e: Event) => go(chHref, e)}
									class={() => isActive(chHref) ? 'active' : ''}
								>{ch.label}</a>
							) : (
								<><div style="margin-top:8px;font-size:12px;color:#888;padding-left:10px;">{ch.label}</div></>
							)}
						</div>
						)
					})}
				</>
			)
			})}
		</nav>
	);
}
