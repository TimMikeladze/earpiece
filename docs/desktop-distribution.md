# Shipping the menu bar app through npm

`npx earpiece` installs the menu bar app along with the server. The app is signed with a Developer ID and notarized, so Gatekeeper accepts it however it reaches the Mac: npm, a copied folder or the DMG.

## Approach

- **Platform package.** `earpiece-darwin-arm64` holds `Earpiece.app` and declares `"os": ["darwin"], "cpu": ["arm64"]`. `earpiece` lists it under `optionalDependencies`, so npm and bun install it on Apple Silicon Macs and skip it everywhere else. esbuild and swc ship their binaries this way. A missing optional package doesn't fail the install, so `earpiece` still installs if the platform package wasn't published for a version.
- **Signing.** `desktop/electrobun.config.ts` turns on `codesign` and `notarize` when `ELECTROBUN_DEVELOPER_ID` is set. The `LSUIElement` edit runs in `postBuild`, before Electrobun signs, so the signature covers it. `bundleMode: "expanded"` makes the built app the runnable app, with no self-extracting wrapper, so the package ships `build/stable-macos-arm64/Earpiece.app` as is.
- **Install.** `earpiece app` copies the app from the platform package to `~/Applications/Earpiece.app` (or replaces an existing copy in `/Applications`), then opens it. The npx cache path changes between versions and gets cleaned, so the app can't run from there: login items and Spotlight need a stable path. Setup offers the same install on Apple Silicon Macs.
- **Updates.** Running `npx earpiece@latest app` again replaces the app when its code signature hash differs, quitting the running copy first. The app checks npm every 6 hours and shows an Update card that runs `npx -y earpiece@latest` in Terminal; see [Updates](macos-app.md#updates).

## Release order

1. `cd desktop && bun run npm:publish` builds with signing, checks `spctl` reports `Notarized Developer ID`, stages the app into `desktop/npm/darwin-arm64` and publishes `earpiece-darwin-arm64`.
2. `npm publish` at the root. `prepublishOnly` refuses if `earpiece-darwin-arm64` at the same version isn't on npm.

`bun run release` bumps every version together: root, `desktop/package.json`, `desktop/electrobun.config.ts`, the platform package and the root `optionalDependencies` entry.

## Why not unsigned

npm doesn't set `com.apple.quarantine`, so an ad-hoc signed app from npm opens without a Gatekeeper prompt. That's a gap, not a supported path: an ad-hoc signature changes on every build, which resets macOS permission grants on each update, and a copy that picks up the quarantine flag (AirDrop, a downloaded archive) is blocked again.

## Path to production

### Done

- [x] Signing and notarization driven by environment variables
- [x] `earpiece-darwin-arm64` package and staging script
- [x] `earpiece app` command and setup step
- [x] Version sync and publish guard

### Apple account

- [ ] Enroll in the Apple Developer Program (paid, yearly). Individual enrollment puts your name in the certificate; an organization needs a D-U-N-S number.
- [ ] Create a Developer ID Application certificate: Xcode → Settings → Accounts → Manage Certificates → + → Developer ID Application. Confirm with `security find-identity -v -p codesigning`.
- [ ] Export the certificate and key as a `.p12` and keep it in the password manager. Losing it means revoking and re-signing.
- [ ] Create notarization credentials: an App Store Connect API key (Users and Access → Integrations), or an app-specific password at account.apple.com.

### First signed build

- [ ] Export `ELECTROBUN_DEVELOPER_ID` ("Developer ID Application: Name (TEAMID)"), `ELECTROBUN_TEAMID`, and either `ELECTROBUN_APPLEAPIKEY`, `ELECTROBUN_APPLEAPIISSUER` and `ELECTROBUN_APPLEAPIKEYPATH`, or `ELECTROBUN_APPLEID` and `ELECTROBUN_APPLEIDPASS`.
- [ ] `cd desktop && bun run build`, then check `spctl --assess --type execute -vv build/stable-macos-arm64/Earpiece.app` says `source=Notarized Developer ID` and `xcrun stapler validate` passes.
- [ ] Check the Apple Events features under the hardened runtime: Launch at login (System Events), Run setup and Attach in Terminal (Terminal), Restart Claude Desktop. If macOS blocks them, add `com.apple.security.automation.apple-events` to `build.mac.entitlements` and an `NSAppleEventsUsageDescription` to `Info.plist` in `scripts/menu-bar-only.ts`.
- [ ] Download the signed DMG through a browser, so it gets the quarantine flag, and confirm it opens with no Gatekeeper prompt.

### Publish

- [ ] Turn on npm 2FA for publishing if it isn't on.
- [ ] `bun run release` from `main` and pick a minor version (0.2.0); the menu bar app is a new feature.
- [ ] `cd desktop && bun run npm:publish` (publishes `earpiece-darwin-arm64`).
- [ ] `npm publish` at the root (publishes `earpiece`; `prepublishOnly` checks the platform package is there).
- [ ] Attach `desktop/artifacts/macos-arm64-Earpiece.dmg` to the GitHub release for people who don't use npm.

### Check the release

- [ ] On a second macOS user account or a clean Mac: `npx earpiece@latest`, accept the menu bar app, confirm it opens with no prompt and the checklist goes green after a Claude Desktop restart.
- [ ] `npx earpiece@latest app` again reports "Already up to date".
- [ ] On Linux, `npx earpiece@latest` installs without pulling `earpiece-darwin-arm64`.
- [ ] Drop the "unsigned" notes: the Gatekeeper limitation in `macos-app.md` and the build paragraph in the README.

### Decisions left

- [ ] Intel Macs: add `earpiece-darwin-x64` (needs an Intel build or a cross-build), or stay Apple Silicon only.
- [x] Updates: npm stays the update path. The app checks the registry and offers setup in Terminal, which updates the server and the app together. Electrobun's updater would only cover the app.
- [ ] Signing in CI: a macOS GitHub Actions job with the `.p12` and API key as secrets, or keep releasing from this Mac.
