import { expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { rootVersion, versions } from "../desktop/scripts/version.js";
import { type AppManifest, appSupported, identity, installMenuBarApp, localApp } from "../menu-bar-app.js";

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

test.skipIf(!appSupported())("names the npx command when there's no app to install", async () => {
  const missing = join(tmpdir(), "earpiece-missing", "Earpiece.app");
  expect(localApp({ EARPIECE_MENU_BAR_APP: missing })).toBeUndefined();
  const previous = { app: process.env.EARPIECE_MENU_BAR_APP, manifest: process.env.EARPIECE_APP_MANIFEST };
  process.env.EARPIECE_MENU_BAR_APP = missing;
  process.env.EARPIECE_APP_MANIFEST = join(tmpdir(), "earpiece-missing", "app.json");
  try {
    await expect(installMenuBarApp({ target: join(tmpdir(), "unused.app") })).rejects.toThrow("npx earpiece@latest app");
  } finally {
    for (const [key, value] of [["EARPIECE_MENU_BAR_APP", previous.app], ["EARPIECE_APP_MANIFEST", previous.manifest]] as const) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});

test.skipIf(!appSupported())("downloads the app from the manifest, checks its hash and skips it when installed", async () => {
  const directory = mkdtempSync(join(tmpdir(), "earpiece-download-"));
  const built = fakeApp(directory, "0.3.0");
  mkdirSync(join(directory, "release"));
  spawnSync("ditto", [built, join(directory, "release", "Earpiece.app")]);
  const archive = join(directory, "app.tar.xz");
  expect(spawnSync("tar", ["-cJf", archive, "-C", join(directory, "release"), "Earpiece.app"]).status).toBe(0);
  const bytes = readFileSync(archive);
  let requests = 0;
  const server = Bun.serve({ port: 0, fetch: () => (requests++, new Response(bytes)) });
  const manifest: AppManifest = {
    version: "0.3.0",
    url: `http://localhost:${server.port}/app.tar.xz`,
    sha256: createHash("sha256").update(bytes).digest("hex"),
    size: bytes.length,
    identity: identity(built),
  };
  try {
    const target = join(directory, "Applications", "Earpiece.app");
    const downloads: string[] = [];
    const first = await installMenuBarApp({ manifest, target, onDownload: (m) => downloads.push(m.version) });
    expect(first).toEqual({ path: target, version: "0.3.0", status: "installed" });
    expect(downloads).toEqual(["0.3.0"]);

    expect((await installMenuBarApp({ manifest, target })).status).toBe("unchanged");
    expect(requests).toBe(1);

    rmSync(target, { recursive: true });
    await expect(installMenuBarApp({ manifest: { ...manifest, sha256: "0".repeat(64) }, target })).rejects.toThrow("checksum");
    expect(existsSync(target)).toBe(false);
  } finally {
    server.stop(true);
    rmSync(directory, { recursive: true, force: true });
  }
});

test("the desktop app and earpiece share one version", () => {
  const version = rootVersion();
  expect(Object.values(versions())).toEqual(Object.values(versions()).map(() => version));
});
