# Shipping the menu bar app through npm

`npx earpiece` installs the menu bar app along with the server. The app is signed with a Developer ID and notarized, so Gatekeeper accepts it however it reaches the Mac: npm, a copied folder or the DMG.

## Approach

- **Platform package.** `earpiece-darwin-arm64` holds `Earpiece.app` and declares `"os": ["darwin"], "cpu": ["arm64"]`. `earpiece` lists it under `optionalDependencies`, so npm and bun install it on Apple Silicon Macs and skip it everywhere else. esbuild and swc ship their binaries this way. A missing optional package doesn't fail the install, so `earpiece` still installs if the platform package wasn't published for a version.
- **Signing.** `desktop/electrobun.config.ts` turns on `codesign` and `notarize` when `ELECTROBUN_DEVELOPER_ID` is set. The `LSUIElement` edit runs in `postBuild`, before Electrobun signs, so the signature covers it. `bundleMode: "expanded"` makes the built app the runnable app, with no self-extracting wrapper, so the package ships `build/stable-macos-arm64/Earpiece.app` as is.
- **Install.** `earpiece app` copies the app from the platform package to `~/Applications/Earpiece.app` (or replaces an existing copy in `/Applications`), then opens it. The npx cache path changes between versions and gets cleaned, so the app can't run from there: login items and Spotlight need a stable path. Setup offers the same install on Apple Silicon Macs.
- **Updates.** Running `npx earpiece@latest app` again replaces the app when its code signature hash differs, quitting the running copy first.

## Release order

1. `cd desktop && bun run npm:publish` builds with signing, checks `spctl` reports `Notarized Developer ID`, stages the app into `desktop/npm/darwin-arm64` and publishes `earpiece-darwin-arm64`.
2. `npm publish` at the root. `prepublishOnly` refuses if `earpiece-darwin-arm64` at the same version isn't on npm.

`bun run release` bumps every version together: root, `desktop/package.json`, `desktop/electrobun.config.ts`, the platform package and the root `optionalDependencies` entry.

## Why not unsigned

npm doesn't set `com.apple.quarantine`, so an ad-hoc signed app from npm opens without a Gatekeeper prompt. That's a gap, not a supported path: an ad-hoc signature changes on every build, which resets macOS permission grants on each update, and a copy that picks up the quarantine flag (AirDrop, a downloaded archive) is blocked again.

## Pieces

- [x] Signing and notarization driven by environment variables
- [x] `earpiece-darwin-arm64` package and staging script
- [x] `earpiece app` command and setup step
- [x] Version sync and publish guard
- [ ] Developer ID Application certificate (Apple Developer Program enrollment)
- [ ] First signed publish of `earpiece-darwin-arm64`
