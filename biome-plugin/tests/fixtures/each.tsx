import { arraySignal, each } from '@knno/jsx';
const [items] = arraySignal<string>([]);
function C() {
  return (
    <>
      <div>{items}</div>
      <div>{items().map(x => <span>{x}</span>)}</div>
      <div>{() => items().map(x => <span>{x}</span>)}</div>
      <ul>{each(items, (item) => <li>{item}</li>)}</ul>
    </>
  );
}
const outside = items().map(x => x);
