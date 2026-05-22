import { signal, bind, cls, BaseProps } from '@knno/jsx';

export function Cls(_props: BaseProps) {
	const [isActive, setIsActive] = signal(false);
	const [isDisabled, setIsDisabled] = signal(false);

	return (
		<>
			<h3>Basic cls Usage</h3>
			<div
				class={cls('base', 'extra')}
				style={{ padding: '8px', background: '#e8f5e9', borderRadius: '4px', marginBottom: '8px' }}
			>
				Result: <code>{cls('base', 'extra')}</code> → "base extra"
			</div>

			<h3>Conditional Classes</h3>
			<div
				class={bind(() => cls('base', isActive() ? 'active' : undefined, isDisabled() ? 'disabled' : undefined))}
				style={bind(() => ({
					padding: '8px',
					borderRadius: '4px',
					marginBottom: '8px',
					background: isActive() ? '#e3f2fd' : isDisabled() ? '#ffebee' : '#f5f5f5',
					color: isActive() ? '#1565c0' : isDisabled() ? '#c62828' : '#333',
				}))}
			>
				Result: <code>{bind(() => cls('base', isActive() ? 'active' : undefined, isDisabled() ? 'disabled' : undefined))}</code>
			</div>
			<button onClick={() => setIsActive(!isActive())}>
				Toggle Active ({bind(() => isActive() ? 'ON' : 'OFF')})
			</button>
			<button onClick={() => setIsDisabled(!isDisabled())}>
				Toggle Disabled ({bind(() => isDisabled() ? 'ON' : 'OFF')})
			</button>

			<h3>Array of Classes</h3>
			<div
				class={cls(['btn', 'btn-primary'], 'extra-class')}
				style={{ padding: '8px', background: '#fff3e0', borderRadius: '4px', marginBottom: '8px' }}
			>
				Result: <code>{cls(['btn', 'btn-primary'], 'extra-class')}</code> → "btn btn-primary extra-class"
			</div>

			<h3>Space-separated Classes</h3>
			<div
				class={cls('class-a class-b', 'class-c')}
				style={{ padding: '8px', background: '#f3e5f5', borderRadius: '4px', marginBottom: '8px' }}
			>
				Result: <code>{cls('class-a class-b', 'class-c')}</code> → "class-a class-b class-c"
			</div>

			<h3>Empty/undefined Handling</h3>
			<div
				class={cls(undefined, 'valid')}
				style={{ padding: '8px', background: '#e0f2f1', borderRadius: '4px', marginBottom: '8px' }}
			>
				Result: <code>{cls(undefined, 'valid')}</code> → Only "valid" appears
			</div>
		</>
	);
}
