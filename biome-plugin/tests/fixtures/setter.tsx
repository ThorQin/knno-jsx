import { signal, arraySignal } from '@knno/jsx';
const [count, setCount] = signal(0);
const [items, setItems, editor] = arraySignal<string>([]);

setCount();
setCount(1);
setItems();
editor.update(0, 'x');
function C() {
  return <button onClick={() => setCount()}>x</button>;
}
