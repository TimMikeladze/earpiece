// Draws the menu bar icons as PNGs at startup: an earbud (idle), with one sound
// wave (on call), two waves (acting), and color dots for screen in use and
// problems. An outlined bud read as a magnifier, so every state is filled.
// Template images follow the menu bar's light or dark look.
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import type { TrayState } from "../shared/types";

type RGBA = [number, number, number, number];
export type Shape = { coverage(x: number, y: number): number; color: RGBA };

const SIZE = 36; // 18 pt at 2x
// Shapes are drawn in a 20-unit box and scaled to the output size.

const disc = (cx: number, cy: number, r: number, color: RGBA): Shape => ({
	color,
	coverage: (x, y) => (Math.hypot(x - cx, y - cy) <= r ? 1 : 0),
});
const capsule = (x1: number, y1: number, x2: number, y2: number, w: number, color: RGBA): Shape => ({
	color,
	coverage: (x, y) => {
		const dx = x2 - x1;
		const dy = y2 - y1;
		const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
		return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)) <= w / 2 ? 1 : 0;
	},
});

// Part of a ring between two angles, in degrees clockwise from 3 o'clock.
const arc = (cx: number, cy: number, r: number, w: number, from: number, to: number, color: RGBA): Shape => ({
	color,
	coverage: (x, y) => {
		if (Math.abs(Math.hypot(x - cx, y - cy) - r) > w / 2) return 0;
		const angle = (Math.atan2(y - cy, x - cx) * 180) / Math.PI;
		return angle >= from && angle <= to ? 1 : 0;
	},
});

const BLACK: RGBA = [0, 0, 0, 255];
const GRAY: RGBA = [142, 142, 147, 255];
const ORANGE: RGBA = [255, 149, 0, 255];
const RED: RGBA = [255, 59, 48, 255];

// A bud with a stem angled down and right, like an earbud seen from the side.
export function earbud(color: RGBA): Shape[] {
	return [disc(7, 7.5, 4.6, color), capsule(9.4, 10.8, 10.8, 17.6, 2.3, color)];
}

export const wave = (r: number, color: RGBA) => arc(7, 7.5, r, 1.7, -50, 15, color);

export const ICONS: Record<TrayState, { shapes: Shape[]; template: boolean }> = {
	idle: { shapes: earbud(BLACK), template: true },
	"on-call": { shapes: [...earbud(BLACK), wave(8.2, BLACK)], template: true },
	acting: { shapes: [...earbud(BLACK), wave(8.2, BLACK), wave(11.2, BLACK)], template: true },
	screen: { shapes: [...earbud(GRAY), disc(16, 4.5, 3.2, ORANGE)], template: false },
	problem: { shapes: [...earbud(GRAY), disc(16, 4.5, 3.2, RED)], template: false },
};

export function rasterize(shapes: Shape[], size = SIZE): Uint8Array {
	const scale = size / 20;
	const pixels = new Uint8Array(size * size * 4);
	const samples = 4;
	for (let py = 0; py < size; py++) {
		for (let px = 0; px < size; px++) {
			let r = 0, g = 0, b = 0, a = 0;
			for (let sy = 0; sy < samples; sy++) {
				for (let sx = 0; sx < samples; sx++) {
					const x = (px + (sx + 0.5) / samples) / scale;
					const y = (py + (sy + 0.5) / samples) / scale;
					// Later shapes paint over earlier ones.
					const shape = [...shapes].reverse().find((s) => s.coverage(x, y) > 0);
					if (shape) {
						r += shape.color[0]; g += shape.color[1]; b += shape.color[2]; a += shape.color[3];
					}
				}
			}
			const n = samples * samples;
			const offset = (py * size + px) * 4;
			const alpha = a / n;
			// Store unpremultiplied color for the covered samples.
			const covered = alpha / 255 || 1;
			pixels[offset] = Math.round(r / n / covered);
			pixels[offset + 1] = Math.round(g / n / covered);
			pixels[offset + 2] = Math.round(b / n / covered);
			pixels[offset + 3] = Math.round(alpha);
		}
	}
	return pixels;
}

const CRC_TABLE = Array.from({ length: 256 }, (_, n) => {
	let c = n;
	for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
	return c >>> 0;
});

function crc32(bytes: Uint8Array) {
	let c = 0xffffffff;
	for (const byte of bytes) c = CRC_TABLE[(c ^ byte) & 0xff] ^ (c >>> 8);
	return (c ^ 0xffffffff) >>> 0;
}

function chunk(type: string, data: Uint8Array) {
	const out = new Uint8Array(12 + data.length);
	const view = new DataView(out.buffer);
	view.setUint32(0, data.length);
	out.set(new TextEncoder().encode(type), 4);
	out.set(data, 8);
	view.setUint32(8 + data.length, crc32(out.subarray(4, 8 + data.length)));
	return out;
}

export function encodePng(pixels: Uint8Array, width = SIZE, height = SIZE): Uint8Array {
	const header = new Uint8Array(13);
	const view = new DataView(header.buffer);
	view.setUint32(0, width);
	view.setUint32(4, height);
	header.set([8, 6, 0, 0, 0], 8); // 8-bit RGBA
	const raw = new Uint8Array(height * (width * 4 + 1));
	for (let y = 0; y < height; y++) raw.set(pixels.subarray(y * width * 4, (y + 1) * width * 4), y * (width * 4 + 1) + 1);
	const parts = [new Uint8Array([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", header), chunk("IDAT", deflateSync(raw)), chunk("IEND", new Uint8Array())];
	const png = new Uint8Array(parts.reduce((sum, part) => sum + part.length, 0));
	let offset = 0;
	for (const part of parts) {
		png.set(part, offset);
		offset += part.length;
	}
	return png;
}

export function writeIcons(directory: string): Record<TrayState, { path: string; template: boolean }> {
	mkdirSync(directory, { recursive: true });
	return Object.fromEntries(Object.entries(ICONS).map(([state, icon]) => {
		const path = join(directory, `tray-${state}.png`);
		writeFileSync(path, encodePng(rasterize(icon.shapes)));
		return [state, { path, template: icon.template }];
	})) as Record<TrayState, { path: string; template: boolean }>;
}
