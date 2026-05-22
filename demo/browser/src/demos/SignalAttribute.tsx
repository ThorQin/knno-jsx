import { signal, bind, BaseProps } from '@knno/jsx';

export function SignalAttribute(_props: BaseProps) {
	const [href, setHref] = signal('https://example.com');
	const [title, setTitle] = signal('Hover me');
	const [disabled, setDisabled] = signal(false);
	const [hidden, setHidden] = signal(false);

	return (
		<>
			<h3>Link href</h3>
			<a href={href} target="_blank" rel="noopener">
				{href}
			</a>
			<br />
			<input
				type="text"
				value={href}
				onInput={(e) => setHref((e.target as HTMLInputElement).value)}
			/>

			<h3>Title attribute (hover the button)</h3>
			<button title={title}>{title}</button>
			<br />
			<input
				type="text"
				value={title}
				onInput={(e) => setTitle((e.target as HTMLInputElement).value)}
			/>

			<h3>Disabled state</h3>
			<button disabled={disabled}>
				{bind(() => disabled() ? 'Disabled' : 'Enabled')}
			</button>
			<button onClick={() => setDisabled(!disabled())}>
				Toggle Disabled
			</button>

			<h3>Hidden state</h3>
			<div hidden={hidden}>
				This text can be hidden/shown via hidden attribute.
			</div>
			<button onClick={() => setHidden(!hidden())}>
				Toggle Hidden
			</button>
		</>
	);
}