/**
 * What is on the board of Slippery Slope: one thing for every scene that stops Lofi, the coins, and the door he has to reach.
 * Everything has its foot at (x, y), is drawn in the ink lines and flat fills of the Lofi art, and stays on its tile.
 * `look` is a number from the tile, so the same thing does not look the same everywhere.
 */
import { ell, label } from './draw';
import { PAINT } from './lofi';
import { fill, INK, inside, layerPath, lyingPath, outline, poly, soft, type Layer, type XY } from './lofi-art';
import { drawDrop } from './sui-coin';

type C = CanvasRenderingContext2D;
export type Block = (c: C, x: number, y: number, look: number) => void;

/** How thick the line around a thing on the board is. */
const LINE = 1.9;

/** Draw with the foot at (0, 0), and every other one the other way round. */
function standing(c: C, x: number, y: number, look: number, paint: () => void) {
	c.save();
	c.translate(x, y);
	if (look % 2) c.scale(-1, 1);
	paint();
	c.restore();
}
/** The shade it throws on its tile. */
function shade(c: C, color: string, rx = 17, ry = 4) {
	c.fillStyle = color;
	ell(c, 1.5, 0.8, rx, ry);
}
function round(c: C, x: number, y: number, rx: number, ry = rx) {
	c.beginPath();
	c.ellipse(x, y, rx, ry, 0, 0, Math.PI * 2);
}

/** The coin Lofi holds over his head in the official art, painted whole: its edge, its rim, a thin line, and its face with a soft shade at the right. */
function coin(c: C, x: number, y: number, r: number) {
	const disc = (color: string, size: number, dx = 0, dy = 0) => {
		round(c, x + dx, y + dy, size);
		fill(c, color);
	};
	disc(PAINT.ink, r);
	disc(PAINT.rim, r - 1.4);
	const line = r * 0.94 - 1.4;
	disc(PAINT.ink, line);
	const face = line - 0.75;
	disc(PAINT.dim, face);
	inside(c, () => round(c, x, y, face), () => disc(PAINT.coin, face, r * -0.12, r * 0.05));
}
/** A coin on the board, its middle at (x, y). */
export function drawCoin(c: C, x: number, y: number) {
	coin(c, x, y, 12);
	drawDrop(c, x, y - 0.6, 13.4);
}

/** A ball of snow, its shade at the lower right. */
function snowball(c: C, x: number, y: number, r: number, light: string, dark: string) {
	const ball = () => round(c, x, y, r);
	ball();
	fill(c, dark);
	inside(c, ball, () => {
		c.beginPath();
		c.arc(x - r * 0.3, y - r * 0.32, r * 0.93, 0, Math.PI * 2);
		fill(c, light);
	});
	ball();
	outline(c, LINE);
}

/** Sunrise: three big snowballs, piled up, with the pink light of the morning on them. */
export const drawSnowballs: Block = (c, x, y, look) =>
	standing(c, x, y, look, () => {
		shade(c, 'rgba(150,80,120,.24)', 18, 4.4);
		snowball(c, 8.8, -8.4, 8.8, '#fff4f1', '#e7b4c8');
		snowball(c, -8.6, -8, 9.4, '#fffaf8', '#ecc0d0');
		snowball(c, look > 1 ? 1.6 : -0.6, -23, 9.2, '#ffffff', '#ecc0d0');
	});

const LITTLE_PINE: readonly Layer[] = [
	{
		top: [0, -20],
		edge: [[-17.4, -4.4], [-12, -6.4], [-8.8, -1.8], [-3.6, -5.4], [0.4, -1.2], [4.6, -5.4], [9, -1.8], [12.2, -6.4], [17.4, -4.2]],
		snow: [[-13.6, -8], [-10.4, -5.6], [-6.4, -10.2], [-2, -7], [2.6, -11.6], [6.4, -8.6], [10, -12]],
	},
	{
		top: [0, -28.4],
		edge: [[-13.8, -13.4], [-8.8, -15.4], [-5, -10.6], [0, -14.4], [5, -10.4], [9, -15.2], [13.8, -13]],
		snow: [[-10.4, -17], [-7, -14.6], [-3, -19], [1.6, -15.6], [6.4, -20.6]],
	},
	{
		top: [0, -35.6],
		edge: [[-9.8, -22.4], [-5.2, -24.2], [-0.6, -19.8], [4.8, -24], [9.8, -22]],
		snow: [[-7, -26], [-2.6, -22.8], [3.4, -28]],
	},
];
/** Morning: a little pine with snow on every layer. */
export const drawLittlePine: Block = (c, x, y, look) =>
	standing(c, x, y, look, () => {
		shade(c, 'rgba(40,90,80,.24)', 16, 4);
		poly(c, [[-3.4, -5], [3.4, -5], [4, 2.6], [-4, 2.6]]);
		fill(c, '#7a5236');
		outline(c, 1.6);
		for (const layer of LITTLE_PINE) {
			const path = () => layerPath(c, layer);
			const [low, high] = [layer.edge[0][1], layer.top[1]];
			path();
			fill(c, '#4f9150');
			inside(c, path, () => {
				poly(c, [[1, high], [4, low + 6], [24, low + 6], [24, high]]);
				fill(c, '#35703f');
			});
			path();
			outline(c, 1.8);
			const cap = () => lyingPath(c, layer);
			cap();
			fill(c, '#ffffff');
			inside(c, cap, () => {
				poly(c, [[0.8, high], [4.4, low], [24, low], [24, high]]);
				fill(c, '#cfe6e4');
			});
			cap();
			outline(c, 1.4);
		}
	});

const STONE: readonly XY[] = [[-17, -6], [-15, -20], [-6, -28], [9, -27], [17, -17], [15, -3], [-10, 1]];
/** Winter day: an angular chunk of snowy ice with a light top and its right face in the shade. */
export const drawSnowStone: Block = (c, x, y, look) =>
	standing(c, x, y, look, () => {
		shade(c, 'rgba(40,70,110,.28)');
		const path = () => poly(c, STONE);
		path();
		fill(c, '#e6f0fb');
		inside(c, path, () => {
			poly(c, [[3, -29], [20, -29], [20, 3], [-2, 3]]);
			fill(c, '#a9c2de');
			poly(c, [[-18, -11], [20, -7], [20, 3], [-18, 3]]);
			fill(c, '#c9dbf0');
		});
		path();
		outline(c, 2);
		// a glint along the top left edge
		c.strokeStyle = 'rgba(255,255,255,.8)';
		c.beginPath();
		c.moveTo(-11, -19);
		c.lineTo(-4, -24);
		c.stroke();
	});

/** Glacier: a block cut out of blue ice. */
export const drawIceBlock: Block = (c, x, y, look) =>
	standing(c, x, y, look, () => {
		shade(c, 'rgba(10,60,120,.3)', 18, 4.4);
		const top: readonly XY[] = [[-16, -20.6], [-7, -29.6], [17.4, -28], [8.6, -18.6]];
		const front: readonly XY[] = [[-16, -20.6], [8.6, -18.6], [8.4, 3], [-15, 1.4]];
		const side: readonly XY[] = [[8.6, -18.6], [17.4, -28], [17, -6.4], [8.4, 3]];
		poly(c, front);
		fill(c, '#58b2ec');
		inside(c, () => poly(c, front), () => {
			// light falls through it
			poly(c, [[-18, 4], [-18, -8], [-5, -21], [2, -21]]);
			fill(c, '#93d6fa');
			poly(c, [[-13, 4], [6, -21], [9, -21], [-8, 4]]);
			fill(c, 'rgba(255,255,255,.55)');
		});
		poly(c, side);
		fill(c, '#2778c2');
		inside(c, () => poly(c, side), () => {
			poly(c, [[8, -4], [18, -14], [18, 4], [8, 4]]);
			fill(c, '#1d62a8');
		});
		poly(c, top);
		fill(c, '#dcf6ff');
		for (const face of [front, side, top]) {
			poly(c, face);
			outline(c, LINE);
		}
		// what is frozen into it, or a corner that broke off
		if (look > 1) {
			poly(c, [[-19, 3.6], [-18, -4.4], [-11.6, -6.4], [-7.4, -0.6], [-9, 4]]);
			fill(c, '#a9e2fb');
			outline(c, 1.6);
		} else {
			c.strokeStyle = 'rgba(255,255,255,.85)';
			c.lineWidth = 1.1;
			for (const [bx, by, r] of [[1.6, -5.4, 1.7], [4.8, -10, 1.1]]) {
				round(c, bx, by, r);
				c.stroke();
			}
		}
	});

/** Afternoon: a small snowman, as someone built it in front of the cabin. */
export const drawLittleSnowman: Block = (c, x, y, look) =>
	standing(c, x, y, look, () => {
		shade(c, 'rgba(110,80,70,.24)', 16, 4);
		for (const [w, color] of [[3.4, INK], [1.5, '#8a5f3e']] as const)
			for (const arm of [[[-9, -13], [-17.4, -19.4], [-18.8, -17]], [[9, -13], [17, -17.6], [18.6, -21]]]) {
				c.beginPath();
				for (const [ax, ay] of arm) c.lineTo(ax, ay);
				outline(c, w);
				c.strokeStyle = color;
				c.stroke();
			}
		snowball(c, 0, -10, 12, '#ffffff', '#d9dcea');
		snowball(c, 0.4, -26.6, 8.4, '#ffffff', '#d9dcea');
		c.fillStyle = INK;
		for (const [ex, ey, r] of [[-2.2, -28.6, 1.25], [3.6, -28.6, 1.25], [1.2, -11.4, 1.2], [1.2, -6, 1.2]]) ell(c, ex, ey, r, r);
		poly(c, [[0.4, -27], [9.6, -24.6], [0.8, -23.8]]);
		fill(c, '#f28a2e');
		outline(c, 1.2);
		// his scarf: red or blue
		const [cloth, dark] = look > 1 ? ['#4da2ff', '#3478cc'] : ['#e2483d', '#b8332c'];
		soft(c, [[-8.4, -21.6], [8.6, -21.6], [9.6, -17], [0, -15], [-9.6, -17]]);
		fill(c, cloth);
		outline(c, 1.5);
		soft(c, [[-8.4, -18.6], [-3, -17.4], [-3.6, -6.4], [-9.2, -7.4]]);
		fill(c, dark);
		outline(c, 1.5);
	});

/** Golden hour: the stump of a tree, now and then with the axe still in it. */
export const drawStump: Block = (c, x, y, look) =>
	standing(c, x, y, look, () => {
		shade(c, 'rgba(120,60,20,.28)', 18, 4.4);
		const bark = () => {
			c.beginPath();
			c.moveTo(-14.4, -20);
			c.quadraticCurveTo(-13, -8, -18.4, 1);
			c.quadraticCurveTo(-12, 1.4, -8.4, -1);
			c.quadraticCurveTo(-4, 4.6, 0.6, 1.6);
			c.quadraticCurveTo(5, 4.4, 8.6, -0.6);
			c.quadraticCurveTo(12.6, 2, 18.6, 0.6);
			c.quadraticCurveTo(13.2, -8, 14.4, -20);
			c.closePath();
		};
		bark();
		fill(c, '#96603a');
		inside(c, bark, () => {
			poly(c, [[3, -24], [20, -24], [20, 6], [6, 6]]);
			fill(c, '#6f4329');
			c.strokeStyle = '#5a3420';
			c.lineWidth = 1.3;
			for (const [bx, top, low] of [[-9.6, -14, -5], [-4, -12, -2], [2.4, -13, -4], [8.4, -13, -3]]) {
				c.beginPath();
				c.moveTo(bx, top);
				c.quadraticCurveTo(bx + 1, (top + low) / 2, bx - 1.4, low);
				c.stroke();
			}
		});
		bark();
		outline(c, LINE);
		round(c, 0, -20, 14.4, 5.8);
		fill(c, '#f0c184');
		outline(c, LINE);
		c.strokeStyle = '#b97b40';
		c.lineWidth = 1.2;
		for (const r of [0.68, 0.36]) {
			round(c, -0.6, -20, 14.4 * r, 5.8 * r);
			c.stroke();
		}
		// snow that stayed on one side of it
		soft(c, [[-15.6, -21], [-11, -26.6], [-2, -26.8], [-3.4, -21.6], [-8, -18], [-10.4, -12.4], [-13.4, -15]]);
		fill(c, '#fffaf0');
		outline(c, 1.5);
		if (look) return;
		// the axe
		c.save();
		c.translate(5.4, -19.6);
		c.rotate(0.56);
		poly(c, [[-1.5, -14.6], [1.5, -14.6], [1.7, 0], [-1.7, 0]]);
		fill(c, '#d99a58');
		outline(c, 1.4);
		poly(c, [[-5.8, -3], [3.6, -4], [3.6, 1], [-5, 3.4]]);
		fill(c, '#b9c4d2');
		outline(c, 1.5);
		c.restore();
	});

/** Cozy dusk: a lantern with a warm light in it. */
export const drawLantern: Block = (c, x, y, look) =>
	standing(c, x, y, look, () => {
		// its light on the tile
		const g = c.createRadialGradient(0, -14, 4, 0, -14, 21);
		g.addColorStop(0, 'rgba(255,190,96,.75)');
		g.addColorStop(1, 'rgba(255,190,96,0)');
		c.fillStyle = g;
		ell(c, 0, -14, 21, 21);
		shade(c, 'rgba(60,30,70,.26)', 14, 3.6);
		const [iron, edge] = ['#4d3d6b', '#7a659c'];
		// the ring it is carried by
		c.beginPath();
		c.ellipse(0, -30.4, 4, 4.4, 0, Math.PI, 0);
		c.lineWidth = 4.2;
		c.strokeStyle = INK;
		c.stroke();
		c.lineWidth = 1.5;
		c.strokeStyle = edge;
		c.stroke();
		const glass: readonly XY[] = [[-10.6, -3.4], [10.6, -3.4], [9, -21], [-9, -21]];
		const light = c.createLinearGradient(0, -21, 0, -3);
		light.addColorStop(0, '#ffc765');
		light.addColorStop(1, '#ffe9a6');
		poly(c, glass);
		c.fillStyle = light;
		c.fill();
		// the flame, a little different in every one
		const lean = look > 1 ? 1 : -0.6;
		soft(c, [[-4, -5], [-4.2, -10], [lean, -18.4], [4.2, -10], [4, -5]]);
		fill(c, '#ff9440');
		soft(c, [[-2, -5], [-2, -8.4], [lean * 0.6, -13], [2, -8.4], [2, -5]]);
		fill(c, '#fff8d8');
		poly(c, glass);
		outline(c, LINE);
		c.lineWidth = 2;
		c.strokeStyle = INK;
		for (const side of [-1, 1]) {
			c.beginPath();
			c.moveTo(5.6 * side, -3.4);
			c.lineTo(4.8 * side, -21);
			c.stroke();
		}
		poly(c, [[-12.6, -4], [12.6, -4], [13.6, 1.6], [-13.6, 1.6]]);
		fill(c, iron);
		outline(c, LINE);
		poly(c, [[-14, -20.4], [14, -20.4], [7, -27.6], [-7, -27.6]]);
		fill(c, iron);
		outline(c, LINE);
		// snow on its roof
		soft(c, [[-14.4, -22], [-9, -29.6], [0, -31.4], [9, -29.6], [14.4, -22], [8, -22], [4.4, -18.6], [0.4, -22.6], [-6, -20.6]]);
		fill(c, '#ffffff');
		outline(c, 1.5);
	});

const BUSH: readonly XY[] = [[-17, 1.4], [-20.4, -8], [-17, -17], [-11.4, -23], [-2, -26.4], [8, -25], [15.6, -19], [20.4, -9.6], [17.4, 1], [6, 3.4], [-6, 3.4]];
/** Blue hour: a round bush with red berries under a cap of snow. */
export const drawBerryBush: Block = (c, x, y, look) =>
	standing(c, x, y, look, () => {
		shade(c, 'rgba(20,35,90,.3)', 17.6, 4.4);
		const path = () => soft(c, BUSH);
		path();
		fill(c, '#4b8d80');
		inside(c, path, () => {
			soft(c, [[4, -28], [22, -22], [24, 8], [-10, 8], [6, -4]]);
			fill(c, '#2f6568');
			// its leaves
			c.strokeStyle = '#234e57';
			c.lineWidth = 1.4;
			c.lineCap = 'round';
			for (const [lx, ly] of [[-13, -8], [-7, -3], [-3, -9], [4, -5], [9, -12], [13, -4], [-8, -14]]) {
				c.beginPath();
				c.moveTo(lx - 2.6, ly - 0.6);
				c.quadraticCurveTo(lx, ly + 2.6, lx + 2.6, ly - 0.8);
				c.stroke();
			}
		});
		path();
		outline(c, LINE);
		const snow = () => soft(c, [[-17.4, -14], [-14, -23], [-4, -28.6], [8, -27], [16, -20], [17.6, -13], [12, -15.6], [9.4, -10.4], [5, -16.4], [-0.6, -11.6], [-5, -16.6], [-10, -12.4]]);
		snow();
		fill(c, '#ffffff');
		inside(c, snow, () => {
			soft(c, [[3, -30], [22, -26], [22, -8], [8, -10], [9, -20]]);
			fill(c, '#c4d3f2');
		});
		snow();
		outline(c, 1.5);
		const berries: readonly XY[] = look > 1 ? [[-11.6, -7], [-3.4, -4.4], [7, -5.4], [13.4, -9]] : [[-13, -4.6], [-6.4, -8], [1.4, -3], [10.6, -6.4]];
		for (const [bx, by] of berries) {
			round(c, bx, by, 2.7);
			fill(c, '#ee4453');
			outline(c, 1.2);
			c.fillStyle = 'rgba(255,255,255,.85)';
			ell(c, bx - 0.9, by - 1, 0.8, 0.7);
		}
	});

const NIGHT_ROCK: readonly XY[] = [[-17, -1], [-19, -12], [-12, -24], [-1, -29], [11, -25], [18, -15], [17, -1]];
/** Moonlit pond: a dark rock. Its right faces catch the moon, and it wears a smooth cap of snow. */
export const drawMoonStone: Block = (c, x, y) => {
	c.save();
	c.translate(x, y);
	shade(c, 'rgba(10,26,54,.3)', 18, 4.5);
	const path = () => poly(c, NIGHT_ROCK);
	const g = c.createLinearGradient(0, -29, 0, -1);
	g.addColorStop(0, '#56658a');
	g.addColorStop(1, '#27324d');
	path();
	c.fillStyle = g;
	c.fill();
	inside(c, path, () => {
		poly(c, [[-1, -29], [11, -25], [18, -15], [17, -1], [3, -1]]);
		fill(c, 'rgba(211,222,238,.2)');
		c.strokeStyle = 'rgba(10,26,54,.45)';
		c.lineWidth = 1.5;
		c.beginPath();
		c.moveTo(-1, -19);
		c.lineTo(3, -1);
		c.stroke();
		// the snow has one drip
		c.beginPath();
		c.moveTo(-24, -33);
		c.lineTo(24, -33);
		c.lineTo(24, -20);
		c.quadraticCurveTo(12, -17, 4, -20);
		c.quadraticCurveTo(1, -14, -3, -20);
		c.quadraticCurveTo(-12, -22, -24, -18);
		c.closePath();
		fill(c, '#eef4fc');
	});
	path();
	outline(c, 2);
	// moonlight along the right edge
	c.strokeStyle = 'rgba(220,234,255,.85)';
	c.lineWidth = 1.5;
	c.beginPath();
	c.moveTo(14, -19);
	c.lineTo(16.5, -14.5);
	c.lineTo(15.5, -4);
	c.stroke();
	c.restore();
};

/** Aurora night: crystals that glow by themselves. */
export const drawCrystals: Block = (c, x, y, look) =>
	standing(c, x, y, look, () => {
		const g = c.createRadialGradient(0, -14, 3, 0, -14, 21);
		g.addColorStop(0, 'rgba(120,255,220,.7)');
		g.addColorStop(1, 'rgba(120,255,220,0)');
		c.fillStyle = g;
		ell(c, 0, -14, 21, 21);
		shade(c, 'rgba(0,30,40,.32)', 17, 4);
		const violet = ['#d5c4ff', '#a184f2', '#6d4fc8'];
		const mint = ['#dcfff5', '#74ecd0', '#2ba896'];
		/** One crystal: its left edge, its tip, its right edge and its foot, with a ridge down the middle. */
		const crystal = ([light, body, dark]: string[], [l, tip, r, rl, ll]: readonly XY[], ridge: XY, foot: XY) => {
			poly(c, [l, tip, ridge, foot, ll]);
			fill(c, light);
			poly(c, [ridge, tip, r, rl, foot]);
			fill(c, dark);
			poly(c, [l, ridge, foot, ll]);
			fill(c, body);
			poly(c, [l, tip, r, rl, ll]);
			outline(c, LINE);
			c.beginPath();
			c.moveTo(...l);
			c.lineTo(...ridge);
			c.lineTo(...r);
			c.moveTo(...ridge);
			c.lineTo(...foot);
			outline(c, 1.1);
		};
		const tall = look > 1 ? 3 : 0;
		crystal(look > 1 ? mint : violet, [[7, -14], [14.6, -22.4 + tall], [18.4, -13], [14, 1.4], [6, 1.4]], [13.6, -14], [11, 1.4]);
		crystal(violet, [[-18.4, -15], [-15, -24 - tall], [-7.6, -16.6], [-5, 1.6], [-13.4, 1.6]], [-12.6, -15.4], [-9.4, 1.6]);
		crystal(mint, [[-7.4, -21.6], [-0.4, -35.4 + tall], [7.2, -22], [6, 2.4], [-6, 2.4]], [0.8, -20.4], [0.8, 2.4]);
	});

// ---------- the door ----------

/** The colors of the door in a scene. */
export interface DoorLook {
	/** its blocks of ice in the light and in the shade */
	ice: string;
	shade: string;
	/** its planks, and the gaps between them */
	wood: string;
	gap: string;
}
export interface Door {
	/** 0 is shut, 1 is wide open */
	open: number;
	/** how many coins it still wants */
	left: number;
	/** how much the number is blown up right now, 0 to 1 */
	pulse?: number;
	t: number;
	look: DoorLook;
}

/** Its opening: half as wide, how high its sides are, and how thick the ice around it is. */
const [HALF, SIDE, ICE] = [13.4, 19, 6.6];

/** An arch with its feet at y = 0. */
function arch(c: C, half: number, side: number) {
	c.beginPath();
	c.moveTo(-half, 0);
	c.lineTo(-half, -side);
	c.bezierCurveTo(-half, -side - half * 0.72, -half * 0.6, -side - half, 0, -side - half);
	c.bezierCurveTo(half * 0.6, -side - half, half, -side - half * 0.72, half, -side);
	c.lineTo(half, 0);
	c.closePath();
}

/**
 * The door he has to reach: two wings of wood in an arch of ice, snow on top. While it is shut a blue plate says how many
 * coins it still wants. Then the wings swing in and warm light falls out.
 */
export function drawDoor(c: C, x: number, y: number, { open, left, pulse = 0, t, look }: Door) {
	c.save();
	c.translate(x, y);
	const wide = HALF + ICE;
	if (open > 0) {
		const beat = 1 + 0.08 * Math.sin(t * 3.4);
		const halo = c.createRadialGradient(0, -20, 8, 0, -20, 33 * beat);
		halo.addColorStop(0, `rgba(255,214,120,${(0.85 * open).toFixed(3)})`);
		halo.addColorStop(1, 'rgba(255,214,120,0)');
		c.fillStyle = halo;
		c.fillRect(-36, -56, 72, 72);
	}
	c.fillStyle = 'rgba(20,40,80,.24)';
	ell(c, 1, 2.4, wide + 0.4, 3.8);
	// inside: dark, and full of light when it is open
	arch(c, HALF, SIDE);
	c.fillStyle = '#2a2140';
	c.fill();
	inside(c, () => arch(c, HALF, SIDE), () => {
		if (open > 0) {
			const glow = c.createLinearGradient(0, -34, 0, 0);
			glow.addColorStop(0, `rgba(255,190,84,${open.toFixed(3)})`);
			glow.addColorStop(0.6, `rgba(255,232,160,${open.toFixed(3)})`);
			glow.addColorStop(1, `rgba(255,250,226,${open.toFixed(3)})`);
			c.fillStyle = glow;
			c.fillRect(-HALF, -36, HALF * 2, 38);
		}
		// the wings turn on their hinges, so they get narrower and their loose edge goes back
		const w = HALF * (1 - 0.8 * open);
		const back = 4.6 * open;
		for (const side of [-1, 1]) {
			const wing: readonly XY[] = [[HALF * side, 2], [HALF * side, -38], [(HALF - w) * side, -38 + back], [(HALF - w) * side, 0.4 - back]];
			poly(c, wing);
			fill(c, look.wood);
			c.strokeStyle = look.gap;
			c.lineWidth = 1.2;
			for (const k of [0.36, 0.7]) {
				c.beginPath();
				c.moveTo((HALF - w * k) * side, -38);
				c.lineTo((HALF - w * k) * side, 1);
				c.stroke();
			}
			// two bands of iron
			for (const by of [-7, -23]) {
				poly(c, [[HALF * side, by - 1.7], [(HALF - w * 0.86) * side, by - 1.5 - back * 0.3], [(HALF - w * 0.86) * side, by + 1.5 - back * 0.3], [HALF * side, by + 1.7]]);
				fill(c, '#46506b');
			}
			poly(c, wing);
			outline(c, 1.5);
		}
	});
	// the arch around it, block by block
	const ring = () => {
		arch(c, wide, SIDE);
		c.moveTo(-HALF, 0);
		c.lineTo(HALF, 0);
		c.lineTo(HALF, -SIDE);
		c.bezierCurveTo(HALF, -SIDE - HALF * 0.72, HALF * 0.6, -SIDE - HALF, 0, -SIDE - HALF);
		c.bezierCurveTo(-HALF * 0.6, -SIDE - HALF, -HALF, -SIDE - HALF * 0.72, -HALF, -SIDE);
		c.closePath();
	};
	c.save();
	ring();
	c.clip('evenodd');
	c.fillStyle = look.ice;
	c.fillRect(-wide - 1, -46, wide * 2 + 2, 48);
	poly(c, [[2, -48], [24, -48], [24, 3], [HALF + ICE * 0.45, 3], [HALF + ICE * 0.45, -SIDE], [9, -SIDE - 9]]);
	fill(c, look.shade);
	c.fillStyle = look.shade;
	c.fillRect(-HALF - 2.2, -SIDE, 2.4, SIDE + 2);
	c.lineWidth = 1.2;
	c.strokeStyle = 'rgba(17,26,43,.55)';
	c.beginPath();
	for (const side of [-1, 1]) {
		for (const by of [-9.6, -SIDE]) {
			c.moveTo(HALF * side, by);
			c.lineTo((wide + 1) * side, by);
		}
		for (const a of [0.62, 1.2]) {
			c.moveTo(Math.cos(a) * HALF * 0.98 * side, -SIDE - Math.sin(a) * HALF * 0.96);
			c.lineTo(Math.cos(a) * (wide + 2) * side, -SIDE - Math.sin(a) * (wide + 2));
		}
	}
	c.stroke();
	c.restore();
	arch(c, HALF, SIDE);
	outline(c, 1.6);
	arch(c, wide, SIDE);
	outline(c, 2);
	// snow on top of it, with two drips
	soft(c, [[-18.6, -26], [-15, -36.6], [-5, -43], [6, -42.6], [15, -36], [18.8, -25.6], [14.6, -27], [12, -31.4], [8, -33], [5, -27.8], [1.6, -34.6], [-5, -34], [-9.6, -28.4], [-12.8, -31], [-15.4, -25.4]]);
	fill(c, '#ffffff');
	outline(c, 1.7);
	if (open < 0.2) {
		// a coin with the number of coins he still needs
		const big = 1 + 0.35 * pulse;
		c.globalAlpha = 1 - open / 0.2;
		coin(c, 0, -15, 8.8 * big);
		if (left) label(c, String(left), 0, -14.2, 11.5 * big, PAINT.ink, 'center', null);
		c.globalAlpha = 1;
	}
	if (open > 0) {
		// the light on the ground in front of it, and a few sparks that rise
		poly(c, [[-HALF + 2, 0.6], [HALF - 2, 0.6], [HALF + 5, 6.4], [-HALF - 5, 6.4]]);
		fill(c, `rgba(255,236,170,${(0.6 * open).toFixed(3)})`);
		for (let i = 0; i < 4; i++) {
			const k = (t * 0.55 + i * 0.27) % 1;
			c.fillStyle = `rgba(255,244,200,${(Math.sin(k * Math.PI) * open).toFixed(3)})`;
			ell(c, Math.sin(i * 2.4 + t) * 8, -4 - k * 26, 1.3, 1.3);
		}
	}
	c.restore();
}
