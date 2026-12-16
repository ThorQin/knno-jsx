import { signal } from '@knno/jsx';
const [count] = signal(0);

export function Intentional() {
  return (
    <div>
      {/* biome-ignore lint/plugin: one-time read, parent tree drives updates */}
      {count()}
      {count()}
    </div>
  );
}

export function IntentionalAttribute() {
  const [n] = signal(1);
  return (
    // biome-ignore lint/plugin: verified intentional
    <div class={n()} />
  );
}
