import { signal } from '@knno/jsx';
const [count] = signal(0);
const [text] = signal('');
function C() {
  return (
    <>
      <input value={count} />
      <input prop:value={count} />
      <textarea value={() => text()} />
      <input value="static" />
      <input value={text.value} />
    </>
  );
}
