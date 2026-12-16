import { type SignalGetter } from '@knno/jsx';

type Props = { count: SignalGetter<number>; label: string };
interface Props2 {
  value: SignalGetter<number>;
}

function TypeAlias({ count }: Props) {
  return <span>{count()}</span>;
}
function Interface({ value }: Props2) {
  return <span>{value()}</span>;
}
function Inline({ get }: { get: SignalGetter<number> }) {
  return <span>{get()}</span>;
}
function NotGetter({ label }: Props) {
  return <span>{label}</span>;
}
