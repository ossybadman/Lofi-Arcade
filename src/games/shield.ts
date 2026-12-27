import { PAINT } from './lofi';
import { DROPLET_D } from './sui-coin';

/**
 * The shield in Avalanche Run, after the one in the Lofi art: a Sui droplet of blue ice. It lies on the slope, then Lofi
 * holds it in his hand, and it breaks into pieces at the first hit.
 */

/** The outline of the official droplet, without the wave inside it. It is 1000 units tall. */
export const DROP = 'M' + DROPLET_D.split('M')[2];
/** Seconds until the pieces are gone. */
export const BREAK = 0.7;

type XY = readonly [x: number, y: number];
/** The middle of the drop, where its cracks meet. They run from there to the rim, each this way. */
const HEART: XY = [391, 600];
const CRACKS = [0.25, 1.3, 2.2, 3.3, 4.35, 5.3];
const from = (turn: number, far: number): XY => [HEART[0] + Math.cos(turn) * far, HEART[1] + Math.sin(turn) * far];

interface Piece {
	/** its edges, and its own middle */
	d: string;
	x: number;
	y: number;
	/** which way it flies, how far, and how much it turns */
	out: number;
	far: number;
	spin: number;
	line?: Path2D;
}
const PIECES = CRACKS.map((a, i): Piece => {
	const b = CRACKS[i + 1] ?? CRACKS[0] + Math.PI * 2;
	const out = (a + b) / 2;
	const [x, y] = from(out, 270);
	const d = `M${[HEART, from(a, 900), from(b, 900)].map((p) => p.map(Math.round).join(' ')).join('L')}Z`;
	return { d, x, y, out, far: 1500 + (i % 3) * 320, spin: i % 2 ? 1.6 : -1.9 };
});

let shapes: { pane: Path2D; mark: Path2D } | undefined;
const made = () => (shapes ??= { pane: new Path2D(DROP), mark: new Path2D(DROPLET_D) });

/** From here on the drop is h tall, its middle is at (x, y), and it is turned that far. */
function place(c: CanvasRenderingContext2D, x: number, y: number, h: number, turn: number) {
	c.translate(x, y);
	c.rotate(turn);
	c.scale(h / 1000, h / 1000);
	c.translate(-391.2, -500);
	c.lineJoin = 'round';
	c.strokeStyle = PAINT.ink;
}
/** The ice, with the droplet on it in Sui blue. */
function paint(c: CanvasRenderingContext2D) {
	const { pane, mark } = made();
	c.fillStyle = '#d6e9fb';
	c.fill(pane);
	c.fillStyle = '#4da2ff';
	c.fill(mark, 'evenodd');
}
/** Two stripes of light across it. */
function shine(c: CanvasRenderingContext2D) {
	c.fillStyle = 'rgba(255,255,255,.4)';
	for (const [x, w] of [[60, 90], [190, 34]]) {
		c.beginPath();
		c.moveTo(x, 1000);
		c.lineTo(x + 560, 0);
		c.lineTo(x + 560 + w, 0);
		c.lineTo(x + w, 1000);
		c.fill();
	}
}

/** The shield at (x, y), h tall. */
export function drawShield(c: CanvasRenderingContext2D, x: number, y: number, h: number, turn = 0) {
	const { pane } = made();
	c.save();
	place(c, x, y, h, turn);
	c.lineWidth = (1.7 * 1000) / h;
	// its side, so it has a thickness
	c.save();
	c.translate(-50, 16);
	c.fillStyle = '#17498f';
	c.fill(pane);
	c.stroke(pane);
	c.restore();
	paint(c);
	c.save();
	c.clip(pane);
	shine(c);
	c.restore();
	c.stroke(pane);
	c.restore();
}

/** The same in pieces. `k` goes from 0, the hit, to 1, when they are gone. */
export function drawBroken(c: CanvasRenderingContext2D, x: number, y: number, h: number, k: number) {
	const { pane } = made();
	const away = 1 - (1 - k) ** 2;
	c.save();
	c.globalAlpha = Math.min(1, (1 - k) * 2);
	place(c, x, y, h, 0);
	// half of each line falls outside the piece and is cut off
	c.lineWidth = (2 * 0.9 * 1000) / h;
	for (const p of PIECES) {
		p.line ??= new Path2D(p.d);
		c.save();
		c.translate(p.x + Math.cos(p.out) * p.far * away, p.y + Math.sin(p.out) * p.far * away + 700 * k * k);
		c.rotate(p.spin * away);
		// they come toward us, so each can be seen
		c.scale(1 + away * 0.5, 1 + away * 0.5);
		c.translate(-p.x, -p.y);
		c.clip(p.line);
		c.clip(pane);
		paint(c);
		shine(c);
		c.stroke(p.line);
		c.stroke(pane);
		c.restore();
	}
	c.restore();
}
