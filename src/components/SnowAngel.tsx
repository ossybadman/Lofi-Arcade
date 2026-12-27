import { ANGEL, GRAIN, PRINT, shore } from './snow-angel';

/** While the game waits, Lofi makes a snow angel. */
export function SnowAngel() {
	return (
		<div className="hero angel" aria-hidden="true">
			<svg viewBox="-108 -98 208 212">
				<path d={shore(8)} fill="rgba(10,24,56,.28)" />
				<path d={shore(3.4)} fill="#a9c3ea" stroke="#4c6da6" strokeWidth=".9" />
				<path d={shore()} fill="#f4f9ff" stroke="#c4d8f3" strokeWidth=".7" />
				<path d={GRAIN} fill="rgba(112,140,186,.3)" />
				<g transform="scale(.05)">
					{PRINT.map(([color, line]) => (
						<path key={color} d={line} fill={color} fillRule="evenodd" />
					))}
					{ANGEL.map(([color, line], i) => (
						<path key={i} d={line} fill={color} />
					))}
				</g>
			</svg>
		</div>
	);
}
