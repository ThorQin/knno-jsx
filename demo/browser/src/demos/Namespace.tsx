import { NS, BaseProps, Fragment } from '@knno/jsx';

export function Namespace(_props: BaseProps) {
	return (
		<>
			<h3>Inline SVG (no namespace conflict)</h3>
			<svg width="100" height="100">
				<circle cx="50" cy="50" r="40" stroke="black" stroke-width="2" fill="red" />
				<text x="50" y="55" text-anchor="middle" fill="white" font-size="16">
					OK
				</text>
			</svg>

			<h3>SVG via NS.svg() (namespace wrapper)</h3>
			{NS.svg(() => (
				<svg width="100" height="100">
					<rect x="10" y="10" width="80" height="80" fill="green" rx="10" />
					<title>SVG Title</title>
				</svg>
			))}

			<h3>SVG with title conflict</h3>
			<div>
				HTML title text: <title>HTML title</title>
			</div>
			{NS.svg(() => (
				<svg width="100" height="100">
					<title>SVG title (different from HTML title)</title>
					<polygon points="50,10 90,90 10,90" fill="orange" />
				</svg>
			))}

			<h3>MathML</h3>
			<math:math>
				<math:mi>x</math:mi>
				<math:mo>=</math:mo>
				<math:mfrac>
					<math:mrow>
						<math:mo>-</math:mo>
						<math:mi>b</math:mi>
						<math:mo>±</math:mo>
						<math:msqrt>
							<math:msup>
								<math:mi>b</math:mi>
								<math:mn>2</math:mn>
							</math:msup>
							<math:mo>-</math:mo>
							<math:mn>4</math:mn>
							<math:mi>a</math:mi>
							<math:mi>c</math:mi>
						</math:msqrt>
					</math:mrow>
					<math:mrow>
						<math:mn>2</math:mn>
						<math:mi>a</math:mi>
					</math:mrow>
				</math:mfrac>
			</math:math>
		</>
	);
}
