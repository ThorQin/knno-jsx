import { signal, derived, effect } from '@knno/jsx';

const [count, setCount] = signal(0);
const doubled = derived(() => count() * 2);

effect(() => {
	console.log(count());
});

export function Good({ getter }: { getter: () => number }) {
	return (
		<div
			class={count}
			style={() => ({ color: count() > 0 ? 'red' : 'black' })}
			prop:value={doubled}
			onClick={() => setCount(count.value + 1)}
		>
			{count}
			{() => count()}
			{() => doubled()}
			{getter}
			{unsafe('<b>ok</b>')}
			{Math.round(1.5)}
			<span>{() => count()}</span>
		</div>
	);
}
