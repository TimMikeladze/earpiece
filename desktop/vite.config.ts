import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";
import { resolve } from "node:path";
import { electrobunViteAliases } from "./.hutch/devkit/api/config/electrobun-vite.ts";

// EARPIECE_MOCK_RPC=1 swaps the Electrobun RPC for canned data, so the views open in a browser.
const mockRpc = process.env.EARPIECE_MOCK_RPC ? [{ find: /^(\.\.\/)+rpc$/, replacement: resolve(import.meta.dirname, "src/mainview/dev/mock-rpc.ts") }] : [];

export default defineConfig({
	plugins: [react(), tailwindcss()],
	resolve: {
		alias: [
			...mockRpc,
			...electrobunViteAliases(resolve(import.meta.dirname, ".hutch/devkit")),
			{ find: /^@\//, replacement: `${resolve(import.meta.dirname, "src/mainview")}/` },
		],
	},
	root: "src/mainview",
	base: "./",
	build: {
		outDir: "../../dist",
		emptyOutDir: true,
	},
});
