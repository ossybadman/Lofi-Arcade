import { PAINT } from './lofi';
import { drawDrop, DROPLET_D } from './sui-coin';

/**
 * The shield in Avalanche Run: the shape of the Sui drop, made like the coin Lofi holds over his head. It lies on the slope,
 * then he holds it in his hand, and it breaks into pieces at the first hit.
 */

/** The outline of the official droplet, without the wave inside it. It is 1000 units tall. */
export const DROP = 'M' + DROPLET_D.split('M')[2];
/** How wide its rim and the thin line inside it are, in its own units. */
const RIM = 44;
const THIN = 24;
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

let shapes: { pane: Path2D; around: Path2D } | undefined;
/** Its shape, and all that is outside of it. */
const made = () => (shapes ??= { pane: new Path2D(DROP), around: new Path2D('M-2000-2000h5000v5000h-5000z' + DROP) });

/** From here on the drop is h tall, its middle is at (x, y), and it is turned that far. */
function place(c: CanvasRenderingContext2D, x: number, y: number, h: number, turn: number) {
	c.translate(x, y);
	c.rotate(turn);
	c.scale(h / 1000, h / 1000);
	c.translate(-391.2, -500);
	c.lineJoin = 'round';
	c.strokeStyle = PAINT.ink;
}
/** Its face, for a pen as wide as its edge: the same soft shade at the right, thin line and rim as on the coin, and the Sui drop. */
function paint(c: CanvasRenderingContext2D) {
	const { pane, around } = made();
	const edge = c.lineWidth;
	c.fillStyle = PAINT.coin;
	c.fill(pane);
	c.save();
	c.translate(-70, 30);
	c.fillStyle = PAINT.dim;
	c.fill(around, 'evenodd');
	c.restore();
	// half of each line falls outside of its shape
	for (const [color, wide] of [[PAINT.ink, RIM + THIN], [PAINT.rim, RIM]] as const) {
		c.strokeStyle = color;
		c.lineWidth = edge + wide * 2;
		c.stroke(pane);
	}
	c.strokeStyle = PAINT.ink;
	c.lineWidth = edge;
	drawDrop(c, 391.2, 555, 610);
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
	c.fillStyle = PAINT.ink;
	c.fill(pane);
	c.stroke(pane);
	c.restore();
	c.save();
	c.clip(pane);
	paint(c);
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
		c.stroke(p.line);
		c.stroke(pane);
		c.restore();
	}
	c.restore();
}
