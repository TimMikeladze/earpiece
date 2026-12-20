// Draws the menu bar icons as PNGs at startup: a pair of earbuds (idle), with a
// sound wave off each bud (on call), two waves (acting), and a color dot for
// screen in use and problems. Template images follow the menu bar's light or
// dark look.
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
// An ellipse turned `angle` degrees clockwise.
const ellipse = (cx: number, cy: number, rx: number, ry: number, angle: number, color: RGBA): Shape => {
	const cos = Math.cos((angle * Math.PI) / 180);
	const sin = Math.sin((angle * Math.PI) / 180);
	return {
		color,
		coverage: (x, y) => {
			const u = (x - cx) * cos + (y - cy) * sin;
			const v = -(x - cx) * sin + (y - cy) * cos;
			return (u / rx) ** 2 + (v / ry) ** 2 <= 1 ? 1 : 0;
		},
	};
};
const capsule = (x1: number, y1: number, x2: number, y2: number, w: number, color: RGBA): Shape => ({
	color,
	coverage: (x, y) => {
		const dx = x2 - x1;
		const dy = y2 - y1;
		const t = Math.max(0, Math.min(1, ((x - x1) * dx + (y - y1) * dy) / (dx * dx + dy * dy)));
		return Math.hypot(x - (x1 + t * dx), y - (y1 + t * dy)) <= w / 2 ? 1 : 0;
	},
});

// Part of a ring between two angles, in degrees clockwise from 3 o'clock. `to`
// may pass 180, so a ring can open to the left.
const arc = (cx: number, cy: number, r: number, w: number, from: number, to: number, color: RGBA): Shape => ({
	color,
	coverage: (x, y) => {
		if (Math.abs(Math.hypot(x - cx, y - cy) - r) > w / 2) return 0;
		const angle = (((Math.atan2(y - cy, x - cx) * 180) / Math.PI - from) % 360 + 360) % 360;
		return angle <= to - from ? 1 : 0;
	},
});

const BLACK: RGBA = [0, 0, 0, 255];
const GRAY: RGBA = [142, 142, 147, 255];
const ORANGE: RGBA = [255, 149, 0, 255];
const RED: RGBA = [255, 59, 48, 255];
// Paints nothing: later shapes cut holes with it.
const CLEAR: RGBA = [0, 0, 0, 0];

const HEAD_Y = 5.8;
const HEAD_X = 3.95; // distance of each head from the center line

// One bud: a head tilted outward with a speaker notch on its inner face, and a
// stem straight down from the head's inner side. side is -1 for the left bud,
// 1 for the right. The notch is too small to see at menu bar size, so the tray
// leaves it out.
function bud(side: -1 | 1, color: RGBA, notch: boolean): Shape[] {
	const cx = 10 + side * HEAD_X;
	const stem = cx - side * 1.45;
	return [
		ellipse(cx, HEAD_Y, 3.2, 2.75, side * 24, color),
		capsule(stem, HEAD_Y + 0.5, stem, 15.7, 2.55, color),
		...(notch ? [ellipse(cx - side * 1.7, HEAD_Y - 0.6, 0.45, 1.05, side * -30, CLEAR)] : []),
	];
}

export const earbuds = (color: RGBA, notch = false): Shape[] => [...bud(-1, color, notch), ...bud(1, color, notch)];

// A wave off the outer side of each bud.
export const waves = (r: number, color: RGBA, w = 1.35): Shape[] => [
	arc(10 - HEAD_X, HEAD_Y, r, w, 140, 220, color),
	arc(10 + HEAD_X, HEAD_Y, r, w, -40, 40, color),
];

// A colored dot between the heads, with a clear ring so it doesn't merge with them.
const badge = (color: RGBA): Shape[] => [disc(10, 3.2, 2.9, CLEAR), disc(10, 3.2, 2.1, color)];

export const ICONS: Record<TrayState, { shapes: Shape[]; template: boolean }> = {
	idle: { shapes: earbuds(BLACK), template: true },
	"on-call": { shapes: [...earbuds(BLACK), ...waves(4.3, BLACK)], template: true },
	acting: { shapes: [...earbuds(BLACK), ...waves(3.9, BLACK, 1.15), ...waves(5.7, BLACK, 1.15)], template: true },
	screen: { shapes: [...earbuds(GRAY), ...badge(ORANGE)], template: false },
	problem: { shapes: [...earbuds(GRAY), ...badge(RED)], template: false },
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
