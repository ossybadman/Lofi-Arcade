/** What Lofi wears over his eyes and on his head. Each keeps its shape, and clothes.ts puts it in its place on him. */
import type { XY } from './body';
import { BLUE, cloth, corners, CREAM, DARK, dot, draw, fill, GOLD, ink, KNIT, LEATHER, NAVY, oval, WHITE, type C, type Colors } from './cloth';
import { COLORS, ell } from './draw';
import { drawDrop } from './sui-coin';

/** also his mittens */
export const BEANIE: Colors = ['#3f74e8', '#2a55bd'];
const SHELL: Colors = ['#ff6b35', '#d6481c'];
const CUPS: Colors = ['#8b5cf6', '#6a3fd4'];

// ---------- over his eyes ----------
/** Ski goggles. He looks out through their orange glass. */
export function drawGoggles(c: C) {
	cloth(c, 1, BLUE[0], () => {
		c.moveTo(-6.4, -2.6);
		c.quadraticCurveTo(-9, -3.6, -11, -4.2);
		c.quadraticCurveTo(-12.4, -2.8, -11.9, -1.1);
		c.quadraticCurveTo(-9.2, 0.3, -6.4, 1.2);
		c.closePath();
	}, () => fill(c, BLUE[1], () => corners(c, [[-13, 0], [-6, 2.4], [-6, 0], [-13, -2.4]])));
	const frame = (by: number) => {
		c.moveTo(-7.3 + by, -0.4);
		c.bezierCurveTo(-7.5 + by, -4 + by, -4.6, -4.9 + by, 0.2, -4.8 + by);
		c.bezierCurveTo(4.8, -4.8 + by, 7.5 - by, -4 + by, 7.3 - by, -0.4);
		c.bezierCurveTo(7.2 - by, 3 - by, 5.4, 4.3 - by, 3.6, 4 - by);
		c.bezierCurveTo(2.2, 3.7 - by, 2, 2.4 - by, 0.9, 2.4 - by);
		c.bezierCurveTo(-0.3, 2.4 - by, -0.6, 4 - by, -2.4, 4.3 - by);
		c.bezierCurveTo(-5, 4.6 - by, -7.1 + by, 3 - by, -7.3 + by, -0.4);
		c.closePath();
	};
	cloth(c, 1, WHITE, () => frame(0));
	const glass = c.createLinearGradient(0, -4, 0, 3.4);
	glass.addColorStop(0, '#ffd27a');
	glass.addColorStop(1, '#ff8a5b');
	c.beginPath();
	frame(1.3);
	ink(c, 1.5);
	c.fillStyle = glass;
	c.fill();
	draw(c, 'rgba(255,255,255,.95)', 1.1, () => {
		corners(c, [[-3.9, 1], [-1.3, -2.3]]);
		corners(c, [[-1.7, 1.1], [-0.4, -0.6]]);
	});
}
/** Sunglasses with a golden frame. */
export function drawShades(c: C) {
	draw(c, COLORS.outline, 3, () => corners(c, [[-5.4, -2], [-10.4, -2.4]]));
	draw(c, GOLD[0], 1.2, () => corners(c, [[-5.4, -2], [-10.2, -2.4]]));
	const glass = (x: number, w: number) => {
		c.moveTo(x - w, -2.9);
		c.quadraticCurveTo(x, -3.7, x + w, -2.9);
		c.quadraticCurveTo(x + w + 0.3, 2.9, x + w * 0.1, 3);
		c.quadraticCurveTo(x - w - 0.3, 3, x - w, -2.9);
		c.closePath();
	};
	const both = () => (glass(-2.6, 3.4), glass(4.6, 2.9));
	draw(c, COLORS.outline, 3.4, () => (both(), corners(c, [[0, -2.2], [2.4, -2.2]])));
	draw(c, GOLD[0], 1.6, () => (both(), corners(c, [[0, -2.2], [2.4, -2.2]])));
	fill(c, '#10141f', both);
	draw(c, 'rgba(255,255,255,.85)', 0.9, () => {
		corners(c, [[-4.2, 0.3], [-2.8, -1.8]]);
		corners(c, [[3.4, 0.3], [4.6, -1.8]]);
	});
}

// ---------- on his head: the middle of the band, on his brow, is at (0, 0) ----------
/** A navy cap with a white Sui drop. Its peak points the way he looks. */
export function drawCap(c: C) {
	const crown = () => {
		c.beginPath();
		c.moveTo(-8.9, 0.9);
		c.bezierCurveTo(-9.9, -5.4, -5.6, -9.6, 0.2, -9.7);
		c.bezierCurveTo(5.8, -9.8, 9, -6, 8.9, -0.5);
		c.quadraticCurveTo(0, -1.6, -8.9, 0.9);
		c.closePath();
	};
	// the button on top
	c.fillStyle = '#33497f';
	ell(c, 0.1, -9.8, 1.5, 0.9);
	ink(c, 0.9);
	crown();
	c.fillStyle = NAVY[0];
	c.fill();
	c.save();
	c.clip();
	c.fillStyle = NAVY[1];
	c.beginPath();
	c.moveTo(-10, -10);
	c.lineTo(-3.8, -10);
	c.quadraticCurveTo(-6.6, -5.5, -5.4, 1);
	c.lineTo(-10, 1);
	c.fill();
	c.restore();
	crown();
	ink(c, 1);
	c.beginPath();
	c.moveTo(-1.6, -1.3);
	c.quadraticCurveTo(7, -3.6, 14.2, -1.1);
	c.quadraticCurveTo(15.8, -0.3, 14.6, 0.7);
	c.quadraticCurveTo(13.8, 1.1, 12.6, 0.6);
	c.quadraticCurveTo(6.6, -0.9, -1.2, 1);
	c.quadraticCurveTo(-2.6, 0.2, -1.6, -1.3);
	c.closePath();
	c.fillStyle = '#33497f';
	c.fill();
	ink(c, 1);
	drawDrop(c, 3.1, -5.7, 5.6);
}
/** A knitted hat with a white rim and a snowball for a bobble. */
export function drawBeanie(c: C) {
	cloth(c, 1, BEANIE[0], () => {
		c.moveTo(-9.3, 0.4);
		c.bezierCurveTo(-10.6, -8.2, -6, -12.7, 0.2, -12.8);
		c.bezierCurveTo(6.2, -12.9, 10, -8.4, 9.2, -1);
		c.closePath();
	}, () => {
		fill(c, BEANIE[1], () => {
			c.moveTo(-12, 2);
			c.lineTo(-12, -14);
			c.lineTo(-2.6, -14);
			c.quadraticCurveTo(-7, -9, -6, 2);
			c.closePath();
		});
		draw(c, BEANIE[1], 0.9, () => {
			for (const x of [-3, 0.6, 4.2, 7.4]) {
				c.moveTo(x, -1);
				c.quadraticCurveTo(x * 1.12, -8, 0.3 + x * 0.32, -13);
			}
		});
	});
	cloth(c, 1, WHITE, () => {
		c.moveTo(-9.6, -2.3);
		c.quadraticCurveTo(-0.4, -5, 9.4, -3.8);
		c.quadraticCurveTo(11, -1.8, 9.8, 0.2);
		c.quadraticCurveTo(0.2, -0.6, -9.2, 2);
		c.quadraticCurveTo(-11.2, 0.2, -9.6, -2.3);
		c.closePath();
	}, () => draw(c, KNIT, 0.8, () => {
		for (let i = 0; i < 6; i++) {
			const x = -7.3 + i * 3;
			const y = -2.7 - 1.3 * Math.sin(((x + 10) / 20) * Math.PI) - x * 0.05;
			corners(c, [[x, y], [x + 0.2, y + 2.8]]);
		}
	}));
	dot(c, [0.4, -14.4], 3, '#ffffff', 1);
	draw(c, KNIT, 0.9, () => {
		c.moveTo(-0.2, -12.6);
		c.quadraticCurveTo(2, -12.6, 2.2, -14.8);
	});
}
/** A golden crown with a drop of Sui blue ice. */
export function drawCrown(c: C) {
	const tips: XY[] = [[-10, -7.8], [-5.4, -10], [0.2, -11], [5.6, -10.4], [9.8, -8.6]];
	cloth(c, 1, GOLD[0], () => {
		c.moveTo(-9.1, 1.5);
		c.lineTo(...tips[0]);
		tips.slice(1).forEach(([x, y], i) => {
			c.lineTo((x + tips[i][0]) / 2, -4.9 - (i % 3 ? 0.5 : 0));
			c.lineTo(x, y);
		});
		c.lineTo(9.1, 0.4);
		c.quadraticCurveTo(0, -0.6, -9.1, 1.5);
		c.closePath();
	}, () => {
		fill(c, GOLD[1], () => {
			corners(c, [[-11, 3], [-11, -9], [-9.4, -8], [-7, -4.4], [-6, 3]]);
			c.closePath();
			c.moveTo(-9.1, 1.5);
			c.quadraticCurveTo(0, -0.6, 9.1, 0.4);
			c.lineTo(9.3, -1.4);
			c.quadraticCurveTo(0, -2.6, -9.3, -0.5);
			c.closePath();
		});
	});
	for (const tip of tips) dot(c, tip, 1.15, '#fff2c2', 0.9);
	// the drop of the official mark is one shape: here it is a stone, so it is a plain drop
	cloth(c, 0.8, '#4da2ff', () => {
		c.moveTo(0.3, -8.2);
		c.quadraticCurveTo(3, -5, 2.4, -3.6);
		c.quadraticCurveTo(0.4, -1.6, -1.8, -3.5);
		c.quadraticCurveTo(-2.3, -5, 0.3, -8.2);
		c.closePath();
	}, () => draw(c, '#ffffff', 0.7, () => corners(c, [[-0.6, -4.2], [-0.1, -5.4]])));
	for (const [x, y] of [[-5, -2], [5.7, -2.6]] as const) dot(c, [x, y], 1, '#e2483d', 0.7);
}
/** An orange helmet with a lamp. */
export function drawHelmet(c: C) {
	draw(c, COLORS.outline, 1.5, () => {
		corners(c, [[-7.2, 0.6], [-5.6, 9.4]]);
		corners(c, [[-3.6, -0.4], [-5.2, 8.6]]);
	});
	cloth(c, 1, SHELL[0], () => {
		c.moveTo(-9.8, 1.3);
		c.bezierCurveTo(-11, -7, -6.6, -11.9, 0, -12);
		c.bezierCurveTo(6.8, -12.1, 10.8, -7.4, 10.4, 0.1);
		c.quadraticCurveTo(0, -1.1, -9.8, 1.3);
		c.closePath();
	}, () => {
		fill(c, SHELL[1], () => {
			c.moveTo(-12, 3);
			c.lineTo(-12, -13);
			c.lineTo(-2.4, -13);
			c.quadraticCurveTo(-7.4, -8, -6.4, 3);
			c.closePath();
		});
		draw(c, COLORS.outline, 1.5, () => {
			corners(c, [[-4.2, -7.4], [-2.4, -9.8]]);
			corners(c, [[-0.4, -8], [0.4, -10.6]]);
			corners(c, [[3.4, -7.9], [2.9, -10.2]]);
		});
		draw(c, DARK, 2.1, () => {
			c.moveTo(-11, -1.9);
			c.quadraticCurveTo(0, -5.4, 11, -3.8);
		});
	});
	cloth(c, 0.9, '#dfe7f3', () => {
		c.moveTo(1.7, -6);
		c.quadraticCurveTo(4.4, -7.2, 7.1, -6);
		c.lineTo(7.3, -2.1);
		c.quadraticCurveTo(4.5, -1, 1.7, -1.9);
		c.closePath();
	});
	dot(c, [4.5, -4], 1.55, '#fff0a6', 0.8);
}
/** The ear flap of the fur hat on the side he turns to us, or the one behind his face. */
const flap = (c: C, line: readonly XY[], shade: readonly XY[]) =>
	cloth(c, 1, CREAM[0], () => (corners(c, line), c.closePath()), () => fill(c, CREAM[1], () => (corners(c, shade), c.closePath())));
/** The far ear flap of the fur hat, behind his face. */
export const drawFarFlap = (c: C) =>
	flap(c, [[6, -3], [10.6, -2.6], [11.8, 0.6], [11.2, 2], [12.4, 4.2], [11.2, 5.4], [11.6, 8], [10, 8.2], [9.2, 10.4], [7.8, 9], [6, 9.4]], [[6, -3], [8.4, -2], [9, 4], [8.4, 12], [5, 12]]);
/** A leather hat with warm fur round it. Its ear flaps hang down over his ears. */
export function drawFurHat(c: C) {
	cloth(c, 1, LEATHER[0], () => {
		c.moveTo(-9.3, 0);
		c.bezierCurveTo(-10.6, -7.6, -6.4, -11.8, 0.2, -11.9);
		c.bezierCurveTo(6.6, -12, 10.4, -7.8, 9.4, -1);
		c.closePath();
	}, () => {
		fill(c, LEATHER[1], () => {
			c.moveTo(-12, 2);
			c.lineTo(-12, -13);
			c.lineTo(-2.4, -13);
			c.quadraticCurveTo(-7, -8.6, -6, 2);
			c.closePath();
		});
		draw(c, COLORS.outline, 0.9, () => {
			c.moveTo(1.2, -12);
			c.quadraticCurveTo(2.6, -9, 2.6, -4);
		});
	});
	flap(c, [[-6, -3.4], [-10.8, -3], [-12.2, -0.6], [-11.6, 1.4], [-13, 3.4], [-11.8, 5], [-12.6, 7.4], [-10.9, 8.2], [-10.8, 10.8], [-9, 9.7], [-7.6, 11.6], [-6.6, 9.2], [-5.4, 8.6], [-6.2, 5], [-5.4, 2.6], [-6, 0]], [[-14, -4], [-9.8, -3.4], [-10.4, 1], [-9.4, 5], [-9.8, 12], [-14, 12]]);
	const rim: XY[] = [[-10.4, 0.8], [-11.6, -1.2], [-10.8, -2.4], [-11.4, -4.6], [-9.2, -4.8], [-8, -6.8], [-6, -5.8], [-3.8, -7.8], [-1.8, -6.3], [0.6, -8.1], [2.6, -6.5], [5, -7.7], [6.6, -5.9], [8.9, -6.3], [9.4, -4.3], [11.4, -3.6], [10.6, -1.9], [11, -0.4]];
	cloth(c, 1, CREAM[0], () => {
		corners(c, rim);
		c.quadraticCurveTo(0, -2.4, ...rim[0]);
		c.closePath();
	}, () => fill(c, CREAM[1], () => {
		corners(c, [[-12, 2], [-12, -1.4]]);
		c.quadraticCurveTo(0, -4.4, 12, -2.2);
		c.lineTo(12, 1);
		c.closePath();
	}));
}

// ---------- over his ears ----------
/** The cup of the headphones on the far side of his head. Only its edge looks out behind his face. */
export const drawFarCup = (c: C) => cloth(c, 1, CUPS[1], () => oval(c, 8.6, 2.4, 2.4, 4.2));
/** Headphones: a cup on the ear he turns to us, and a band over his hair. `ear` is where that ear is, seen from the middle of his brow. */
export function drawPhones(c: C, [x, y]: XY) {
	cloth(c, 1, DARK, () => {
		c.moveTo(x - 1.4, y - 2);
		c.bezierCurveTo(x - 0.8, -6.4, -5, -8, 0.6, -8);
		c.bezierCurveTo(6.4, -8, 10, -5.4, 10, 0);
		c.lineTo(8, 0);
		c.bezierCurveTo(7.6, -3.6, 5, -5.2, 0.6, -5.2);
		c.bezierCurveTo(-3.8, -5.2, x + 1.6, -4.4, x + 1.4, y - 2);
		c.closePath();
	}, () => draw(c, '#565d70', 0.8, () => {
		c.moveTo(-5.6, -5.4);
		c.bezierCurveTo(-3.4, -7.1, -1.6, -7.2, 0.6, -7.2);
	}));
	cloth(c, 1, CUPS[0], () => oval(c, x, y, 3.9, 4.9), () => {
		fill(c, CUPS[1], () => oval(c, x - 2.6, y + 0.6, 2.6, 5));
		draw(c, COLORS.outline, 0.9, () => oval(c, x + 0.3, y, 2.2, 3.1));
		fill(c, '#c9b3ff', () => oval(c, x + 0.3, y, 1.8, 2.7));
	});
}
