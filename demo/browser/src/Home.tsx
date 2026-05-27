import { signal, effect, render, BaseProps } from '@knno/jsx';
import * as Demos from './demos/index';
import * as Tests from './tests/index';

interface NavItem {
	key: string;
	title: string;
	desc: string;
	component: (props: BaseProps) => Node;
}

const navItems: NavItem[] = [
	{ key: 'basic', title: 'Basic JSX', desc: 'Elements, text, fragments, nesting', component: Demos.Basic },
	{ key: 'signal-text', title: 'Signal Text Binding', desc: 'Fine-grained text node updates', component: Demos.SignalText },
	{ key: 'signal-attr', title: 'Signal Attribute Binding', desc: 'Fine-grained attribute updates', component: Demos.SignalAttribute },
	{ key: 'signal-style', title: 'Signal Style Binding', desc: 'Fine-grained style updates', component: Demos.SignalStyle },
	{ key: 'fine-grained-effect', title: 'Fine-Grained Dynamic', desc: 'Dynamic function on each attribute/class/child', component: Demos.FineGrainedEffect },
	{ key: 'reactive-conditional', title: 'Reactive Conditional', desc: 'Dynamic conditional rendering', component: Demos.ReactiveConditional },
	{ key: 'reactive-list', title: 'Reactive List', desc: 'Dynamic list with add/remove', component: Demos.ReactiveList },
	{ key: 'reactive-fragment', title: 'Reactive Fragment', desc: 'Fragment conditional branches', component: Demos.ReactiveFragment },
	{ key: 'class-component', title: 'Class Component', desc: 'Class component with dynamic', component: Demos.ClassComponent },
	{ key: 'web-component', title: 'WebComponent', desc: 'Custom elements and lifecycle', component: Demos.WebComponent },
	{ key: 'namespace', title: 'Namespace (SVG)', desc: 'SVG and MathML namespace handling', component: Demos.Namespace },
	{ key: 'events', title: 'Event Handling', desc: 'Click, input, and capture events', component: Demos.Events },
	{ key: 'ref', title: 'Ref Callback', desc: 'Element and component refs', component: Demos.Ref },
	{ key: 'unsafe-html', title: 'Unsafe HTML', desc: 'innerHTML via unsafe() helper', component: Demos.UnsafeHtml },
	{ key: 'cls', title: 'cls Utility', desc: 'Conditional class name joining', component: Demos.Cls },
];

const testItems: NavItem[] = [
	{ key: 'test-leak', title: 'Subscription Leak', desc: 'SignalGetter/Dynamic 属性订阅泄露', component: Tests.SubscriptionLeak },
	{ key: 'test-tracking', title: 'Tracking Bug', desc: 'reactiveTrackingDisabled 状态问题', component: Tests.TrackingBug },
	{ key: 'test-nested', title: 'Nested Dynamic Leak', desc: '嵌套 Dynamic 不取消订阅', component: Tests.NestedBindLeak },
	{ key: 'test-batch', title: 'Batch Updates', desc: '无节流机制，多次触发 run', component: Tests.BatchUpdates },
];

type HomeProps = BaseProps;

export function Home(_props: HomeProps) {
	const [currentKey, setCurrentKey] = signal<string | null>(null);

	effect(() => console.log(currentKey()))

	return (
		<div style={{ fontFamily: 'system-ui, -apple-system, sans-serif', maxWidth: '900px', margin: '0 auto', padding: '20px' }}>
			<div style={{ borderBottom: '2px solid #333', paddingBottom: '12px', marginBottom: '20px' }}>
				<h1 style={{ fontSize: '24px', margin: '0 0 4px 0' }}>@knno/jsx Demo</h1>
				<p style={{ fontSize: '14px', color: '#666', margin: 0 }}>Lightweight JSX runtime — no virtual DOM, direct DOM manipulation</p>
			</div>

			{() => {
				const key = currentKey();
				const allItems = [...navItems, ...testItems];
				const demo = allItems.find((item) => item.key === key);
				if (!key || !demo) {
					return (
					<>
						<ul style={{
							listStyle: 'none',
							padding: 0,
							margin: 0,
							display: 'grid',
							gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
							gap: '8px',
						}}>
							{navItems.map((item) => (
								<li
									style={{ padding: '12px 16px', border: '1px solid #ddd', borderRadius: '6px', cursor: 'pointer', background: '#fafafa', display: 'flex', flexDirection: 'column', gap: '4px' }}
									onClick={() => {
										setCurrentKey(item.key);
									}}
								>
									<span style={{ fontWeight: 600, fontSize: '15px' }}>{item.title}</span>
									<span style={{ fontSize: '12px', color: '#888' }}>{item.desc}</span>
								</li>
							))}
						</ul>
						<h3 style={{ marginTop: '24px', marginBottom: '12px', color: '#c00' }}>Bug Tests</h3>
						<ul style={{
							listStyle: 'none',
							padding: 0,
							margin: 0,
							display: 'grid',
							gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
							gap: '8px',
						}}>
							{testItems.map((item) => (
								<li
									style={{ padding: '12px 16px', border: '1px solid #c00', borderRadius: '6px', cursor: 'pointer', background: '#fff5f5', display: 'flex', flexDirection: 'column', gap: '4px' }}
									onClick={() => {
										setCurrentKey(item.key);
									}}
								>
									<span style={{ fontWeight: 600, fontSize: '15px' }}>Test: {item.title}</span>
									<span style={{ fontSize: '12px', color: '#888' }}>{item.desc}</span>
								</li>
							))}
						</ul>
					</>);
				}

				return (<div style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '20px', background: '#fff' }}>
						<button
							style={{ display: 'inline-block', padding: '6px 12px', marginBottom: '16px', border: '1px solid #ccc', borderRadius: '4px', cursor: 'pointer', background: '#f5f5f5', fontSize: '14px' }}
							onClick={() => setCurrentKey(null)}
						>
							← Back to Home
						</button>
						<h2 style={{ fontSize: '18px', fontWeight: 600, margin: '0 0 16px 0', paddingBottom: '8px', borderBottom: '1px solid #eee' }}>{demo.title}</h2>
						<div>{demo.component({})}</div>
					</div>);
			}}
		</div>
	);
}