// Writes icon.iconset, the app icon Electrobun bundles: the tray's earbud with one
// sound wave, white on a blue rounded square. Run after changing the drawing:
//   bun scripts/app-icon.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { earbud, encodePng, rasterize, wave, type Shape } from "../src/bun/icons";

const WHITE: [number, number, number, number] = [255, 255, 255, 255];
const BLUE: [number, number, number, number] = [10, 112, 235, 255];

// macOS icons leave a margin around the rounded square: 824 of 1024.
const inset = 20 * (100 / 1024);
const radius = 4.4;
const background: Shape = {
	color: BLUE,
	coverage: (x, y) => {
		const lo = inset + radius, hi = 20 - inset - radius;
		const dx = Math.max(lo - x, 0, x - hi), dy = Math.max(lo - y, 0, y - hi);
		return Math.hypot(dx, dy) <= radius ? 1 : 0;
	},
};

// The tray drawing spans about x 2.4 to 15.2 and y 1 to 18.7. Shrink it and center it.
const place = (shape: Shape, scale: number, dx: number, dy: number): Shape => ({
	color: shape.color,
	coverage: (x, y) => shape.coverage((x - dx) / scale, (y - dy) / scale),
});
const mark = [...earbud(WHITE), wave(8.2, WHITE)].map((shape) => place(shape, 0.6, 4.7, 4.1));

const directory = join(import.meta.dir, "..", "icon.iconset");
mkdirSync(directory, { recursive: true });
for (const points of [16, 32, 128, 256, 512]) {
	for (const factor of [1, 2]) {
		const size = points * factor;
		const name = factor === 1 ? `icon_${points}x${points}.png` : `icon_${points}x${points}@2x.png`;
		writeFileSync(join(directory, name), encodePng(rasterize([background, ...mark], size), size, size));
	}
}
console.log(`wrote ${directory}`);
