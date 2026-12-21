# Shipping the menu bar app through npm

`npx earpiece` installs the menu bar app along with the server. The app is signed with a Developer ID and notarized, so Gatekeeper accepts it however it reaches the Mac: npm, a copied folder or the DMG.

## Approach

- **One package, app on the GitHub release.** `earpiece` ships only `macos/app.json`: the version, download URL, SHA-256, size and build identity of the app. `prepublishOnly` installs `desktop/` dependencies, builds the desktop app, and `desktop/scripts/npm-package.ts` packs it as `Earpiece-<version>-macos-arm64.tar.xz` (28 MB; xz because the macOS `tar` has it built in), uploads it and the DMG to the `v<version>` release, then writes the manifest. The npm tarball stays around 66 KB, so Linux installs don't pay for the app. Bundling the app made the tarball 45 MB, and an `earpiece-darwin-arm64` optional dependency meant publishing two packages in order.
- **Signing.** `desktop/electrobun.config.ts` turns on `codesign` and `notarize` when `ELECTROBUN_DEVELOPER_ID` is set. The `LSUIElement` edit runs in `postBuild`, before Electrobun signs, so the signature covers it. `bundleMode: "expanded"` makes the built app the runnable app, with no self-extracting wrapper, so the package ships `build/stable-macos-arm64/Earpiece.app` as is.
- **Install.** `earpiece app` downloads the archive, checks its SHA-256, unpacks it with `tar` and copies the app to `~/Applications/Earpiece.app` (or replaces an existing copy in `/Applications`), then opens it. The npx cache path changes between versions and gets cleaned, so the app can't run from there: login items and Spotlight need a stable path. Setup offers the same install on Apple Silicon Macs.
- **Updates.** Running `npx earpiece@latest app` again skips the download when the installed app's identity matches the manifest, and otherwise replaces the app, quitting the running copy first. The app checks npm every 6 hours and shows an Update card that runs `npx -y earpiece@latest` in Terminal; see [Updates](macos-app.md#updates).

## Release

Run from `main` on an Apple Silicon Mac.

```sh
bun run release   # Choose a version, commit, tag and push
npm publish       # Build and upload the app, then publish earpiece
```

`bun run release` bumps every version together: root, `desktop/package.json` and `desktop/electrobun.config.ts`. Then `npm publish` at the root typechecks, tests, builds the app, checks it's at the same version (and, when `ELECTROBUN_DEVELOPER_ID` is set, that `spctl` reports `Notarized Developer ID`), uploads it to the GitHub release, writes `macos/app.json` and publishes. Publishing needs `gh` signed in with push access to the repo. Without `ELECTROBUN_DEVELOPER_ID` the app ships unsigned.

## Why not unsigned

npm doesn't set `com.apple.quarantine`, so an ad-hoc signed app from npm opens without a Gatekeeper prompt. That's a gap, not a supported path: an ad-hoc signature changes on every build, which resets macOS permission grants on each update, and a copy that picks up the quarantine flag (AirDrop, a downloaded archive) is blocked again.

## Path to production

### Done

- [x] Signing and notarization driven by environment variables
- [x] App uploaded to the GitHub release, `macos/app.json` in the package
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
- [ ] `npm publish` at the root (builds, checks and uploads the app, then publishes `earpiece`).

### Check the release

- [ ] On a second macOS user account or a clean Mac: `npx earpiece@latest`, accept the menu bar app, confirm it opens with no prompt and the checklist goes green after a Claude Desktop restart.
- [ ] `npx earpiece@latest app` again reports "Already up to date".
- [ ] On Linux, `npx earpiece@latest` installs and `earpiece app` reports it needs an Apple Silicon Mac.
- [ ] Drop the "unsigned" notes: the Gatekeeper limitation in `macos-app.md` and the [build instructions](macos-app.md#build-from-source).

### Decisions left

- [ ] Intel Macs: ship an Intel or universal build next to the arm64 one (needs an Intel build or a cross-build), or stay Apple Silicon only.
- [x] Updates: npm stays the update path. The app checks the registry and offers setup in Terminal, which updates the server and the app together. Electrobun's updater would only cover the app.
- [ ] Signing in CI: a macOS GitHub Actions job with the `.p12` and API key as secrets, or keep releasing from this Mac.
