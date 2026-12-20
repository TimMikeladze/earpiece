import { expect, test } from "bun:test";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rootVersion, versions } from "../desktop/scripts/version.js";
import { appSupported, bundledApp, installMenuBarApp } from "../menu-bar-app.js";

function fakeApp(directory: string, version: string) {
  const app = join(directory, `Earpiece-${version}.app`);
  mkdirSync(join(app, "Contents", "MacOS"), { recursive: true });
  writeFileSync(join(app, "Contents", "Info.plist"),
    `<plist><dict><key>CFBundleVersion</key>\n<string>${version}</string></dict></plist>`);
  writeFileSync(join(app, "Contents", "MacOS", "launcher"), `#!/bin/sh\n# ${version}\n`, { mode: 0o755 });
  return app;
}

test.skipIf(!appSupported())("installs the app, leaves an identical copy alone and replaces an older one", async () => {
  const directory = mkdtempSync(join(tmpdir(), "earpiece-app-"));
  try {
    const target = join(directory, "Applications", "Earpiece.app");
    const first = await installMenuBarApp({ source: fakeApp(directory, "0.1.0"), target });
    expect(first).toEqual({ path: target, version: "0.1.0", status: "installed" });
    expect((await installMenuBarApp({ source: fakeApp(directory, "0.1.0"), target })).status).toBe("unchanged");

    const second = await installMenuBarApp({ source: fakeApp(directory, "0.2.0"), target });
    expect(second.status).toBe("updated");
    expect(second.version).toBe("0.2.0");
    expect(readFileSync(join(target, "Contents", "MacOS", "launcher"), "utf8")).toContain("0.2.0");
    expect(existsSync(`${target}.new-${process.pid}`)).toBe(false);
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
});

test.skipIf(!appSupported())("names the npx command when the platform package is missing", async () => {
  const missing = join(tmpdir(), "earpiece-missing", "Earpiece.app");
  expect(bundledApp({ EARPIECE_MENU_BAR_APP: missing })).toBeUndefined();
  const previous = process.env.EARPIECE_MENU_BAR_APP;
  process.env.EARPIECE_MENU_BAR_APP = missing;
  try {
    await expect(installMenuBarApp({ target: join(tmpdir(), "unused.app") })).rejects.toThrow("npx earpiece@latest app");
  } finally {
    if (previous === undefined) delete process.env.EARPIECE_MENU_BAR_APP;
    else process.env.EARPIECE_MENU_BAR_APP = previous;
  }
});

test("the desktop app, its npm package and earpiece share one version", () => {
  const version = rootVersion();
  expect(Object.values(versions())).toEqual(Object.values(versions()).map(() => version));
});
