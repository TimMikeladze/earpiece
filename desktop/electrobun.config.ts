import type { ElectrobunConfig } from "electrobun";

// Signing turns on when ELECTROBUN_DEVELOPER_ID is set, e.g.
// "Developer ID Application: Your Name (TEAMID)". Notarization also needs
// ELECTROBUN_TEAMID plus either ELECTROBUN_APPLEID and ELECTROBUN_APPLEIDPASS
// or ELECTROBUN_APPLEAPIKEY, ELECTROBUN_APPLEAPIISSUER and ELECTROBUN_APPLEAPIKEYPATH.
const signed = Boolean(process.env.ELECTROBUN_DEVELOPER_ID);

export default {
	app: {
		name: "Earpiece",
		identifier: "dev.earpiece.desktop",
		version: "0.4.0",
	},
	runtime: {
		exitOnLastWindowClosed: false,
	},
	// postBuild runs before signing, so the Info.plist edit is covered by the signature.
	scripts: { postBuild: "scripts/menu-bar-only.ts" },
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
		// expanded: the built app is the runnable app, so the npm package can ship it as is.
		mac: { bundleCEF: false, bundleMode: "expanded", codesign: signed, notarize: signed },
		linux: { bundleCEF: false },
		win: { bundleCEF: false },
	},
} satisfies ElectrobunConfig;
