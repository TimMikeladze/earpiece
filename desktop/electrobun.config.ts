import type { ElectrobunConfig } from "electrobun";

export default {
	app: {
		name: "Earpiece",
		identifier: "dev.earpiece.desktop",
		version: "0.1.0",
	},
	runtime: {
		exitOnLastWindowClosed: false,
	},
	scripts: { postBuild: "scripts/menu-bar-only.ts", postWrap: "scripts/menu-bar-only.ts" },
	build: {
		mainProcess: "bun",
		bun: {
			entrypoint: "src/bun/index.ts",
		},
		copy: {
			"dist/index.html": "views/mainview/index.html",
			"dist/assets": "views/mainview/assets",
		},
		watchIgnore: ["dist/**"],
		mac: { bundleCEF: false },
		linux: { bundleCEF: false },
		win: { bundleCEF: false },
	},
} satisfies ElectrobunConfig;
