import { PAINT } from './lofi';

const COUNT = 4;
/**
 * Stars that circle his head after a crash. Half of them are behind him and half in front, so they come in two goes:
 * `front` is false before he is drawn and true after. `out` is how far they have come out of his head, from 0 to 1.
 */
export function drawStars(c: CanvasRenderingContext2D, x: number, y: number, turn: number, out: number, alpha: number, front: boolean) {
	c.save();
	c.globalAlpha = alpha;
	c.lineJoin = 'round';
	for (let i = 0; i < COUNT; i++) {
		const a = turn + (i * Math.PI * 2) / COUNT;
		// nearer to us they are bigger and lower
		const near = Math.sin(a);
		if (near >= 0 !== front) continue;
		const r = (i % 2 ? 4.6 : 6) * (0.86 + near * 0.18) * (0.4 + out * 0.6);
		c.save();
		c.translate(x + Math.cos(a) * 20 * out, y + near * 5 * out);
		c.rotate(turn * 0.5 + i);
		c.beginPath();
		for (let j = 0; j < 10; j++) {
			const [far, b] = [j % 2 ? r * 0.48 : r, (j / 10) * Math.PI * 2 - Math.PI / 2];
			c.lineTo(Math.cos(b) * far, Math.sin(b) * far);
		}
		c.closePath();
		c.lineWidth = 2.4;
		c.strokeStyle = PAINT.ink;
		c.stroke();
		c.fillStyle = '#ffcf3f';
		c.fill();
		c.restore();
	}
	c.restore();
}
