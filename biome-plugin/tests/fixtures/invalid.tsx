import { signal, derived, arraySignal, type SignalGetter } from '@knno/jsx';

const [count, setCount] = signal(0);
const doubled = derived(() => count() * 2);
const alias = count;
const [items, setItems] = arraySignal<string>([]);

function WithGetterProp({ value }: { value: SignalGetter<number> }) {
	return <span>{value()}</span>;
}

export function Bad() {
	return (
		<div
			class={count()}
			style={{ color: count() > 0 ? 'red' : 'black' }}
			prop:value={doubled()}
			onClick={() => setCount(count.value + 1)}
		>
			{count()}
			{() => count()}
			{Math.round(count())}
			{alias()}
			{items()}
			{items({ key: 'x' })}
			<WithGetterProp value={count} />
		</div>
	);
}

const outside = count();
