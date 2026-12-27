/**
 * The Sui ice coin collected in Avalanche Run.
 *
 * The droplet is the official Sui mark from the Sui media kit (live.standards.site/sui-media-kit,
 * Logo_Sui_Droplet_White.svg, 783 by 1000). Brand rules: only black, white or Sui Blue 600, never
 * recoloured with several colours, stretched or reshaped. Here it is drawn in plain white and only
 * scaled uniformly; the ice is the coin around it.
 */
export const DROPLET_D =
	'M626.027 417.029C666.817 468.244 691.209 533.014 691.209 603.469C691.209 673.925 666.076 740.673 624.214 792.176L620.588 796.626L619.641 790.981C618.817 786.201 617.869 781.34 616.757 776.478C595.785 684.349 527.471 605.365 415.03 541.378C339.095 498.28 295.626 446.448 284.213 387.487C276.838 349.375 282.318 311.098 292.907 278.301C303.496 245.545 319.235 218.063 332.626 201.541L376.383 148.06C384.046 138.666 398.426 138.666 406.09 148.06L626.068 417.029H626.027ZM695.206 363.59L402.01 5.12968C396.407 -1.70989 385.942 -1.70989 380.338 5.12968L87.184 363.59L86.2363 364.784C32.3026 431.738 0 516.821 0 609.444C0 825.138 175.151 1000 391.174 1000C607.198 1000 782.349 825.138 782.349 609.444C782.349 516.821 750.046 431.738 696.112 364.826L695.165 363.631L695.206 363.59ZM157.351 415.876L183.556 383.779L184.339 389.712C184.957 394.409 185.74 399.106 186.646 403.844C203.622 492.883 264.23 567.088 365.546 624.565C453.637 674.708 504.934 732.35 519.684 795.554C525.864 821.924 526.936 847.881 524.258 870.584L524.093 871.985L522.816 872.603C483.055 892.009 438.351 902.927 391.133 902.927C225.459 902.927 91.1394 768.855 91.1394 603.428C91.1394 532.396 115.902 467.172 157.269 415.793L157.351 415.876Z';

let droplet: Path2D | null = null;
const OUTLINE = '#111a2b';

/** The droplet alone, plain white, its middle at (x, y) and h tall. On something shown in a mirror it still faces the right way. */
export function drawDrop(c: CanvasRenderingContext2D, x: number, y: number, h: number) {
	droplet ??= new Path2D(DROPLET_D);
	const k = h / 1000;
	const m = c.getTransform();
	const side = m.a * m.d < m.b * m.c ? -1 : 1;
	c.save();
	c.translate(x - 391.2 * k * side, y - 500 * k);
	c.scale(k * side, k);
	c.fillStyle = '#ffffff';
	c.fill(droplet, 'evenodd');
	c.restore();
}

/** Draw a Glacier ice coin centred at (x, y) with radius r. `seed` varies the facets and glint per coin. */
export function drawSuiCoin(c: CanvasRenderingContext2D, x: number, y: number, r: number, t: number, seed = 0) {
	// soft glow
	c.fillStyle = 'rgba(98,182,255,.28)';
	c.beginPath();
	c.arc(x, y, r * 1.35, 0, Math.PI * 2);
	c.fill();

	// rim
	const rim = c.createLinearGradient(x, y - r, x, y + r);
	rim.addColorStop(0, '#d9f0ff');
	rim.addColorStop(0.55, '#5d9fe0');
	rim.addColorStop(1, '#2a63b0');
	c.fillStyle = rim;
	c.beginPath();
	c.arc(x, y, r, 0, Math.PI * 2);
	c.fill();
	c.lineWidth = Math.max(1.5, r * 0.08);
	c.strokeStyle = OUTLINE;
	c.stroke();

	// face
	const fr = r * 0.8;
	const face = c.createRadialGradient(x - fr * 0.35, y - fr * 0.45, fr * 0.1, x, y, fr);
	face.addColorStop(0, '#9ad6ff');
	face.addColorStop(0.55, '#4b9cf0');
	face.addColorStop(1, '#1f5fb8');
	c.fillStyle = face;
	c.beginPath();
	c.arc(x, y, fr, 0, Math.PI * 2);
	c.fill();

	c.save();
	c.beginPath();
	c.arc(x, y, fr, 0, Math.PI * 2);
	c.clip();
	// ice facets
	c.fillStyle = 'rgba(255,255,255,.16)';
	for (let i = 0; i < 5; i++) {
		const a = seed + i * 1.37;
		c.beginPath();
		c.moveTo(x + Math.cos(a) * fr * 1.1, y + Math.sin(a) * fr * 1.1);
		c.lineTo(x + Math.cos(a + 0.5) * fr * 0.2, y + Math.sin(a + 0.5) * fr * 0.2);
		c.lineTo(x + Math.cos(a + 0.9) * fr * 1.1, y + Math.sin(a + 0.9) * fr * 1.1);
		c.closePath();
		c.fill();
	}
	// the droplet: white, scaled uniformly to about two thirds of the face
	drawDrop(c, x, y - fr * 0.0264, fr * 1.32);
	// glint sweeping across every few seconds
	const p = ((((t * 0.45 + seed * 0.13) % 1.6) + 1.6) % 1.6) - 0.3;
	const gx = x - r + p * 2 * r;
	const g = c.createLinearGradient(gx - r * 0.35, y - r, gx + r * 0.35, y + r);
	g.addColorStop(0, 'rgba(255,255,255,0)');
	g.addColorStop(0.5, 'rgba(255,255,255,.55)');
	g.addColorStop(1, 'rgba(255,255,255,0)');
	c.fillStyle = g;
	c.fillRect(x - r, y - r, r * 2, r * 2);
	c.restore();

	// shine on the rim
	c.strokeStyle = 'rgba(255,255,255,.75)';
	c.lineWidth = Math.max(1, r * 0.06);
	c.lineCap = 'round';
	c.beginPath();
	c.arc(x, y, r * 0.9, Math.PI * 1.15, Math.PI * 1.45);
	c.stroke();

	// twinkle
	const tw = Math.max(0, Math.sin(t * 3 + seed * 2));
	if (tw > 0.05) {
		const sx = x + r * 0.62;
		const sy = y - r * 0.62;
		const L = r * 0.34 * tw;
		c.strokeStyle = `rgba(255,255,255,${0.9 * tw})`;
		c.lineWidth = Math.max(1, r * 0.05);
		c.beginPath();
		c.moveTo(sx - L, sy);
		c.lineTo(sx + L, sy);
		c.moveTo(sx, sy - L);
		c.lineTo(sx, sy + L);
		c.stroke();
	}
}
