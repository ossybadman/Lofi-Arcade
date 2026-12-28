/** The light over Iceberg Hop: a clear night that turns into morning the farther Lofi gets. */
import { clamp } from './draw';
import { SNOW, SNOW_EDGE } from './snow';

/** Every color that changes with the light, as '#rrggbb'. */
export interface Light {
	/** The sky, from high up down to the horizon (see SKY_AT). */
	sky: string[];
	/** The mountain's snow, and the band along its skyline. */
	snow: string;
	skyline: string;
	/** The sea out at the horizon and close by, and the line between it and the sky. */
	far: string;
	near: string;
	horizon: string;
	/** Ice below the water, from the surface down. */
	iceTop: string;
	iceDeep: string;
	/** Lofi seen through the water. */
	depths: string;
	/** The ripples' light and dark lines. */
	crest: string;
	trough: string;
	/** The moon or the sun on the water. */
	gleam: string;
}

/** How far down the sky each of its colors sits. */
const SKY_AT = [0, 0.32, 0.58, 0.8, 1];

export const NIGHT: Light = {
	sky: ['#071330', '#10274e', '#173667', '#1d447b', '#22508e'],
	snow: SNOW,
	skyline: SNOW_EDGE,
	far: '#1d4478',
	near: '#0a1a36',
	horizon: '#12284a',
	iceTop: '#4c6d8e',
	iceDeep: '#1c3651',
	depths: '#16346e',
	crest: '#aac6f5',
	trough: '#040c1e',
	gleam: '#dfe9ff',
};
/** First light: the blue low down turns violet. */
const FIRST: Light = {
	sky: ['#0c1b47', '#233165', '#4c4684', '#875a8e', '#b06f90'],
	snow: '#ebeffa',
	skyline: '#d6cfde',
	far: '#40538c',
	near: '#13244c',
	horizon: '#2a3560',
	iceTop: '#5d749a',
	iceDeep: '#283f66',
	depths: '#283a7a',
	crest: '#c1c8ec',
	trough: '#141538',
	gleam: '#e8e4eb',
};
/** Just before the sun: still deep blue high up, with a warm band where it will rise. */
const DAWN: Light = {
	sky: ['#14265e', '#3a4486', '#7d5c94', '#cb7e8e', '#f0a584'],
	snow: '#eeedf8',
	skyline: '#e2c3cf',
	far: '#5d609f',
	near: '#1d2d61',
	horizon: '#3e4073',
	iceTop: '#6e7aa6',
	iceDeep: '#354877',
	depths: '#383f82',
	crest: '#d6cbe2',
	trough: '#231e4b',
	gleam: '#f0dfd6',
};
export const MORNING: Light = {
	sky: ['#34509f', '#7d74bd', '#dd93ae', '#ffb98a', '#ffdca0'],
	snow: '#f8ebf1',
	skyline: '#ffd2ae',
	far: '#9a7fc0',
	near: '#34498c',
	horizon: '#6a5794',
	iceTop: '#8f86bd',
	iceDeep: '#4f5a9c',
	depths: '#5a4c98',
	crest: '#ffdcc8',
	trough: '#423078',
	gleam: '#ffd696',
};

/** The score at first light, and the score at which the sun is up. */
const FIRST_LIGHT = 15;
const SUNRISE = 125;
/** How far the morning has come at this score, 0 (night) to 1. */
export const morningAt = (score: number) => clamp((score - FIRST_LIGHT) / (SUNRISE - FIRST_LIGHT), 0, 1);

/** A smooth step from 0 to 1 while k goes from a to b. */
export const ease = (k: number, a: number, b: number) => {
	const u = clamp((k - a) / (b - a), 0, 1);
	return u * u * (3 - 2 * u);
};

const channel = (color: string, i: number) => parseInt(color.slice(i, i + 2), 16);
const mix = (a: string, b: string, k: number) =>
	`#${[1, 3, 5].map((i) => Math.round(channel(a, i) + (channel(b, i) - channel(a, i)) * k).toString(16).padStart(2, '0')).join('')}`;
/** A color, see through: alpha from 0 to 1. */
export const glass = (color: string, alpha: number) => color + Math.round(clamp(alpha, 0, 1) * 255).toString(16).padStart(2, '0');

const STAGES: [from: number, light: Light][] = [[0, NIGHT], [0.25, FIRST], [0.5, DAWN], [1, MORNING]];
/** The light when the morning has come this far, 0 (night) to 1. */
export function lightAt(morning: number): Light {
	const next = Math.max(1, STAGES.findIndex(([from]) => from >= morning));
	const [[from, a], [to, b]] = [STAGES[next - 1], STAGES[next]];
	const k = (morning - from) / (to - from);
	const mixed = Object.entries(a).map(([name, color]) => {
		const other = b[name as keyof Light];
		return [name, typeof color === 'string' ? mix(color, other as string, k) : (color as string[]).map((one, i) => mix(one, other[i], k))];
	});
	return Object.fromEntries(mixed) as Light;
}

export function drawSky(c: CanvasRenderingContext2D, light: Light, vw: number, horizon: number) {
	const g = c.createLinearGradient(0, 0, 0, horizon);
	light.sky.forEach((color, i) => g.addColorStop(SKY_AT[i], color));
	c.fillStyle = g;
	c.fillRect(0, 0, vw, horizon + 20);
}

const SUN = 56;
/** The sun, risen this far (0 to 1) from below the horizon, with its glow ahead of it. */
export function drawSun(c: CanvasRenderingContext2D, x: number, horizon: number, risen: number, glow: number) {
	const y = horizon + SUN + 6 - risen * 158;
	if (glow > 0) {
		const g = c.createRadialGradient(x, y, 30, x, y, 260);
		g.addColorStop(0, glass('#ffeebe', 0.75 * glow));
		g.addColorStop(1, glass('#ffdcaa', 0));
		c.fillStyle = g;
		c.fillRect(x - 260, y - 260, 520, 520);
	}
	if (risen <= 0) return;
	const g = c.createLinearGradient(0, y - SUN, 0, y + SUN);
	g.addColorStop(0, '#ffd257');
	g.addColorStop(1, '#ff8f4a');
	c.fillStyle = g;
	c.beginPath();
	c.arc(x, y, SUN, 0, Math.PI * 2);
	c.fill();
}
