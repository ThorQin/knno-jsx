import { JSXNode } from '@knno/jsx';
import * as Demos from './demos';

export interface NavItem {
	key: string;
	title: string;
	desc: string;
	component: (props: Record<string, never>) => JSXNode;
}

export const navItems: NavItem[] = [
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
	{ key: 'value-field', title: 'value() Field', desc: 'Field-level subscriptions', component: Demos.ValueField },
	{ key: 'editor-insert', title: 'editor.insert()', desc: 'Insert operations', component: Demos.EditorInsert },
	{ key: 'keyed-sub', title: 'Keyed Subscription', desc: 'O(1) keyed subscription lookup', component: Demos.KeyedSubscription },
	{ key: 'getter-value', title: 'getter.value', desc: 'Side-effect-free reads', component: Demos.GetterValue },
	{ key: 'render-destroy', title: 'render() Destroy', desc: 'Cleanup function from render()', component: Demos.RenderDestroy },
	{ key: 'reactive-context', title: 'Reactive Context', desc: 'createContext, provide, use — subscription tree context', component: Demos.ReactiveContext },
	{ key: 'router', title: 'Router Demo', desc: 'Nested routes with params and wildcard', component: Demos.RouterDemo },
	{ key: 'history', title: 'History Mode Demo', desc: 'HTML5 History API routing with pushState', component: Demos.HistoryModeDemo },
];

export function DemoPage({ demoKey }: { demoKey: string }) {
	const item = navItems.find((n) => n.key === demoKey);
	if (!item) return null as unknown as Node;
	return (
		<div style={{ border: '1px solid #ddd', borderRadius: '8px', padding: '20px', background: '#fff' }}>
			<a href="#/" style={{ display: 'inline-block', padding: '6px 12px', marginBottom: '16px', border: '1px solid #ccc', borderRadius: '4px', cursor: 'pointer', background: '#f5f5f5', fontSize: '14px', textDecoration: 'none', color: '#333' }}>← Back to Home</a>
			<h2 style={{ fontSize: '18px', fontWeight: 600, margin: '0 0 16px 0', paddingBottom: '8px', borderBottom: '1px solid #eee' }}>{item.title}</h2>
			<div>{item.component({})}</div>
		</div>
	);
}
