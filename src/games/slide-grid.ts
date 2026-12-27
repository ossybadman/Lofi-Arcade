/** The board of Slippery Slope: how many tiles it has, how big they are, and where it lies in the game's W by H frame. */
import { W } from './types';

export type Cell = 'ice' | 'rock' | 'exit';
export type Box = { x: number; y: number; w: number; h: number };

export const GC = 7;
export const GR = 9;
export const CELL = 44;
export const GX = (W - GC * CELL) / 2;
export const GY = 104;
/** The frame around the tiles. */
export const BX = GX - 8;
export const BY = GY - 8;
export const BW = GC * CELL + 16;
export const BH = GR * CELL + 16;
