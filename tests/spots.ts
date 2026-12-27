/** Reading a traced drawing the way a canvas paints it. The lines are in twentieths of a unit. */
export type Lines = Partial<Record<string, string>>;

/** The corners of every closed line in one drawing. */
export const corners = (d: string) =>
	d.split('z').filter(Boolean).map((line) => {
		const [x0, y0, ...steps] = (line.match(/-?\d+/g) ?? []).map(Number);
		const points = [[x0, y0]];
		for (let i = 0; i < steps.length; i += 2) points.push([points.at(-1)![0] + steps[i], points.at(-1)![1] + steps[i + 1]]);
		return points.map(([x, y]) => [x / 20, y / 20]);
	});

/** Whether a spot is inside, by the rule a canvas fills with. */
export const inside = (d: string, x: number, y: number) => {
	let turns = 0;
	for (const line of corners(d))
		line.forEach(([ax, ay], i) => {
			const [bx, by] = line[(i + 1) % line.length];
			const side = (bx - ax) * (y - ay) - (x - ax) * (by - ay);
			if (ay <= y && by > y && side > 0) turns++;
			if (ay > y && by <= y && side < 0) turns--;
		});
	return turns !== 0;
};

/** What shows at a spot once every layer is painted, the last one on top. */
export const seen = (layers: [color: string, d: string][], x: number, y: number) => {
	let top = 'nothing';
	for (const [color, d] of layers) if (color !== 'drop' && inside(d, x, y)) top = color;
	return top;
};
