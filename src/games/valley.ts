/** What stands far away in a valley: a peak, and a cabin. */
import { COLORS, ell } from './draw';

function polygon(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, corners: number[][]) {
	c.beginPath();
	corners.forEach(([a, b], i) => (i ? c.lineTo(x + a * w, y - b * h) : c.moveTo(x + a * w, y - b * h)));
	c.closePath();
}

/** One peak, its foot at y, with a side in the shade. */
export function drawPeak(c: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, snow: string, shade: string) {
	c.fillStyle = snow;
	polygon(c, x, y, w, h, [[-1, 0], [-0.42, 0.52], [-0.3, 0.58], [0, 1], [0.2, 0.74], [0.34, 0.62], [0.62, 0.28], [1, 0]]);
	c.fill();
	c.fillStyle = shade;
	polygon(c, x, y, w, h, [[0, 1], [0.2, 0.74], [0.34, 0.62], [0.62, 0.28], [1, 0], [0.1, 0], [0.26, 0.3], [0.07, 0.42], [0.13, 0.62], [-0.03, 0.72]]);
	c.fill();
	polygon(c, x, y, w, h, [[-0.42, 0.52], [-0.3, 0.4], [-0.36, 0.24], [-0.18, 0], [-0.6, 0], [-0.52, 0.2]]);
	c.fill();
}

/** A red cabin under a thick roof of snow, with a light on. About 80 wide at s = 1. */
export function drawCabin(c: CanvasRenderingContext2D, x: number, y: number, s: number) {
	c.save();
	c.translate(x, y);
	c.scale(s, s);
	c.lineJoin = 'round';
	c.strokeStyle = COLORS.outline;
	c.lineWidth = 1.5;
	const box = (color: string, bx: number, by: number, w: number, h: number) => {
		c.fillStyle = color;
		c.fillRect(bx, by, w, h);
		c.strokeRect(bx, by, w, h);
	};
	c.fillStyle = 'rgba(60,90,150,.25)';
	ell(c, 6, 1, 42, 5);
	box('#a4523c', -26, -17, 56, 17);
	c.fillStyle = '#7f3d2d';
	c.fillRect(-25, -11, 54, 1.4);
	c.fillRect(-25, -5, 54, 1.4);
	box('#4a2a22', -17, -13, 9, 13);
	box('#ffd86b', 6, -13, 12, 8);
	c.lineWidth = 1;
	c.beginPath();
	c.moveTo(12, -13);
	c.lineTo(12, -5);
	c.moveTo(6, -9);
	c.lineTo(18, -9);
	c.stroke();
	c.lineWidth = 1.5;
	box('#6a4439', 13, -40, 7, 13);
	c.fillStyle = '#ffffff';
	ell(c, 16.5, -41, 5.4, 2.6);
	c.stroke();
	// the snow on its roof hangs down in three soft waves
	c.beginPath();
	c.moveTo(-34, -14);
	c.quadraticCurveTo(-31, -22, -20, -32);
	c.quadraticCurveTo(-14, -37, 6, -37);
	c.quadraticCurveTo(24, -37, 30, -29);
	c.quadraticCurveTo(37, -19, 38, -14);
	c.quadraticCurveTo(33, -10, 26, -14.5);
	c.quadraticCurveTo(16, -10.5, 5, -15);
	c.quadraticCurveTo(-8, -10.5, -19, -15);
	c.quadraticCurveTo(-29, -10.5, -34, -14);
	c.closePath();
	c.fillStyle = '#f6faff';
	c.fill();
	c.save();
	c.clip();
	c.fillStyle = '#c4d6ee';
	ell(c, 2, -9.5, 44, 8);
	c.restore();
	c.beginPath();
	c.moveTo(-34, -14);
	c.quadraticCurveTo(-31, -22, -20, -32);
	c.quadraticCurveTo(-14, -37, 6, -37);
	c.quadraticCurveTo(24, -37, 30, -29);
	c.quadraticCurveTo(37, -19, 38, -14);
	c.quadraticCurveTo(33, -10, 26, -14.5);
	c.quadraticCurveTo(16, -10.5, 5, -15);
	c.quadraticCurveTo(-8, -10.5, -19, -15);
	c.quadraticCurveTo(-29, -10.5, -34, -14);
	c.closePath();
	c.stroke();
	c.restore();
}
