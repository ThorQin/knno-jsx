import { signal, Component, ObjectProps, BaseProps, JSXNode } from '@knno/jsx';

type TimerProps = ObjectProps<Timer> & {
	speed?: number;
};

class Timer extends Component<TimerProps> {
	private _seconds = signal(0);
	seconds = this._seconds[0];
	setSeconds = this._seconds[1];
	private _running = signal(false);
	running = this._running[0];
	setRunning = this._running[1];
	private _interval: ReturnType<typeof setInterval> | null = null;

	protected render(): JSXNode {
		return (
			<div>
				<p>Elapsed: {this.seconds} seconds</p>
				{() =>
					this.running()
						? <button onClick={() => this.stop()}>Stop</button>
						: <button onClick={() => this.start()}>Start</button>
				}
				{' '}
				<button onClick={() => this.reset()}>Reset</button>
			</div>
		);
	}

	private start() {
		if (this._interval) return;
		this.setRunning(true);
		const speed = this.props.speed ?? 1000;
		this._interval = setInterval(() => {
			this.setSeconds(this.seconds() + 1);
		}, speed);
	}

	private stop() {
		if (this._interval) {
			clearInterval(this._interval);
			this._interval = null;
		}
		this.setRunning(false);
	}

	private reset() {
		this.stop();
		this.setSeconds(0);
	}
}

type StatusCardProps = ObjectProps<StatusCard> & {
	label: string;
};

class StatusCard extends Component<StatusCardProps> {
	private _active = signal(false);
	active = this._active[0];
	setActive = this._active[1];

	protected render() {
		return () => <>
		  hello
			<div style={{
				padding: '8px 16px',
				border: '1px solid #ddd',
				borderRadius: '4px',
				margin: '4px 0',
			}} title={Math.random() + '-'}>
				<span>{this.props.label}</span>
				{' '}
				{() => (
					<span style={() => ({ color: this.active() ? 'green' : 'red' })}>
						{this.active() ? 'ON' : 'OFF'}
					</span>
				)}
				{' '}
				<button onClick={() => this.setActive(!this.active())}>Toggle</button>
			</div>
			</>
		;
	}
}

export function ClassComponent(_props: BaseProps) {
	const [v, setV] = signal(0);
	return (
		<>
			<h3>Timer Component (class)</h3>
			<Timer ref={(t) => console.log('Timer instance:', t)} />

			<h3>Status Cards (class with dynamic)</h3>
			{() => v() % 2 === 0 ?
			<div>
				{() => v()}
				<StatusCard label="Server" />
				<StatusCard label="Database" />
				<StatusCard label="Cache" />
			</div> : <div>Empty</div>}
			<button onClick={() => setV(v() + 1)}>{() => v()}</button>
		</>
	);
}
