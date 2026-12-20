// Writes icon.iconset, the app icon Electrobun bundles: the tray's pair of earbuds,
// white on a black rounded square. Run after changing the drawing:
//   bun scripts/app-icon.ts
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { earbuds, encodePng, rasterize, type Shape } from "../src/bun/icons";

const WHITE: [number, number, number, number] = [255, 255, 255, 255];
const BLACK: [number, number, number, number] = [16, 16, 18, 255];

// macOS icons leave a margin around the rounded square: 824 of 1024.
const inset = 20 * (100 / 1024);
const radius = 4.4;
const background: Shape = {
	color: BLACK,
	coverage: (x, y) => {
		const lo = inset + radius, hi = 20 - inset - radius;
		const dx = Math.max(lo - x, 0, x - hi), dy = Math.max(lo - y, 0, y - hi);
		return Math.hypot(dx, dy) <= radius ? 1 : 0;
	},
};

// The buds span about x 2.8 to 17.2 and y 2.9 to 17. Shrink them and center them.
// A clear shape (the speaker notch) would cut through the background too, so it
// paints the background color instead.
const place = (shape: Shape, scale: number, dx: number, dy: number): Shape => ({
	color: shape.color[3] === 0 ? BLACK : shape.color,
	coverage: (x, y) => shape.coverage((x - dx) / scale, (y - dy) / scale),
});
const mark = earbuds(WHITE, true).map((shape) => place(shape, 0.76, 2.4, 2.45));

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
