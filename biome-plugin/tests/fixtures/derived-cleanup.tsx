import { derived, signal } from '@knno/jsx';
const [tick] = signal(0);
const bad = derived(() => {
  const id = setInterval(() => {}, 100);
  return () => clearInterval(id);
});
const bad2 = derived(() => () => cleanup());
const good = derived(() => tick() * 2);
