import { signal, Component, type ObjectProps, type BaseProps, type JSXNode } from '@knno/jsx';

type GreetingProps = ObjectProps<GreetingComp> & {
	name: string;
};

class GreetingComp extends Component<GreetingProps> {
	protected render(): JSXNode {
		return <span>Hello, {this.props.name}!</span>;
	}
	sayHello() {
		alert(`Hello from ${this.props.name}!`);
	}
}

export function Ref(_props: BaseProps) {
	let greetingInstance: GreetingComp | null = null;

	return (
		<>
			<h3>Element Ref</h3>
			<div
				ref={(el) => {
					console.log('div ref:', el);
				}}
				style={{ padding: '8px', background: '#f5f5f5', border: '1px solid #ddd' }}
			>
				Ref callback was called on mount.
			</div>

			<h3>Component Ref</h3>
			<GreetingComp
				name="Ref Demo"
				ref={(comp) => {
					console.log('component ref:', comp);
					greetingInstance = comp;
				}}
			/>
			<button onClick={() => greetingInstance?.sayHello()}>
				Call component method
			</button>

			<h3>Multiple Refs</h3>
			<input id="ref-input" type="text" placeholder="Click button to focus" />
			<button onClick={() => {
				const input = document.getElementById('ref-input') as HTMLInputElement;
				if (input) input.focus();
			}}>
				Focus Input
			</button>
		</>
	);
}
