import { WebComponents, BaseProps, Fragment } from '@knno/jsx';

class HelloElement extends HTMLElement {
	constructor() {
		super();
		this.attachShadow({ mode: 'open' });
	}
	connectedCallback() {
		this.shadowRoot!.innerHTML = `<p style="color: blue;">Hello from WebComponent!</p>`;
	}
}

const HelloWC = WebComponents.register(HelloElement, 'hello-wc');

const SimpleWC = WebComponents.register('simple-wc');

const LifecycleDiv = WebComponents.wrapElementWithLifecycle('div', 'lifecycle-div');

export function WebComponent(_props: BaseProps) {
	return (
		<>
			<h3>Custom Element with Shadow DOM</h3>
			<HelloWC />

			<h3>Simple WebComponent (auto lifecycle)</h3>
			<SimpleWC
				onConnected={() => console.log('simple-wc connected!')}
				onDisconnected={() => console.log('simple-wc disconnected!')}
				style={{ padding: '8px', background: '#e8f5e9', borderRadius: '4px' }}
			>
				Simple WC content
			</SimpleWC>

			<h3>Wrapped Built-in Element with Lifecycle</h3>
			<LifecycleDiv
				onConnected={() => console.log('lifecycle-div connected!')}
				onDisconnected={() => console.log('lifecycle-div disconnected!')}
				style={{ padding: '8px', background: '#e3f2fd', borderRadius: '4px' }}
			>
				Wrapped div with lifecycle events
			</LifecycleDiv>
		</>
	);
}
