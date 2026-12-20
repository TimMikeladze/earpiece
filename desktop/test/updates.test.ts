import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { appVersion, compareVersions, fetchLatest, serverVersion, updateInfo } from "../src/bun/updates";

describe("compareVersions", () => {
	test("compares each part as a number", () => {
		expect(compareVersions("0.10.0", "0.9.0")).toBe(1);
		expect(compareVersions("0.1.0", "0.1.0")).toBe(0);
		expect(compareVersions("1.0.0", "1.0.1")).toBe(-1);
	});

	test("a prerelease sorts before its release", () => {
		expect(compareVersions("0.2.0-beta.1", "0.2.0")).toBe(-1);
		expect(compareVersions("0.2.0-beta.10", "0.2.0-beta.2")).toBe(1);
	});
});

describe("updateInfo", () => {
	test("reports an update when the server or the app is behind", () => {
		expect(updateInfo("0.2.0", "0.1.0", "0.2.0")).toEqual({ latest: "0.2.0", server: "0.1.0", app: "0.2.0" });
		expect(updateInfo("0.2.0", "0.2.0", "0.1.0")).toEqual({ latest: "0.2.0", server: "0.2.0", app: "0.1.0" });
	});

	test("nothing when both are current, or newer than npm (a local build)", () => {
		expect(updateInfo("0.2.0", "0.2.0", "0.2.0")).toBeNull();
		expect(updateInfo("0.2.0", "0.3.0", null)).toBeNull();
	});

	test("nothing when npm couldn't be reached", () => {
		expect(updateInfo(null, "0.1.0", "0.1.0")).toBeNull();
	});
});

describe("installed versions", () => {
	const root = mkdtempSync(join(tmpdir(), "earpiece-updates-"));

	test("server version comes from package.json next to dist/", () => {
		mkdirSync(join(root, "app", "dist"), { recursive: true });
		writeFileSync(join(root, "app", "package.json"), JSON.stringify({ name: "earpiece", version: "0.1.4" }));
		expect(serverVersion(join(root, "app", "dist", "server.js"))).toBe("0.1.4");
		expect(serverVersion(join(root, "missing", "dist", "server.js"))).toBeNull();
	});

	test("app version comes from Electrobun's version.json", () => {
		const contents = join(root, "Earpiece.app", "Contents");
		mkdirSync(join(contents, "MacOS"), { recursive: true });
		mkdirSync(join(contents, "Resources"), { recursive: true });
		writeFileSync(join(contents, "Resources", "version.json"), JSON.stringify({ version: "0.1.2", hash: "abc" }));
		expect(appVersion(join(contents, "MacOS", "bun"))).toBe("0.1.2");
	});
});

describe("fetchLatest", () => {
	const respond = (body: unknown, status = 200) => (async () => new Response(JSON.stringify(body), { status })) as unknown as typeof fetch;

	test("reads the version from the registry's latest document", async () => {
		expect(await fetchLatest("https://registry.example/earpiece/latest", respond({ name: "earpiece", version: "0.2.0" }))).toBe("0.2.0");
	});

	test("null on an error status, a bad body or a network failure", async () => {
		expect(await fetchLatest("https://x", respond({ error: "not found" }, 404))).toBeNull();
		expect(await fetchLatest("https://x", respond({ version: "<script>" }))).toBeNull();
		expect(await fetchLatest("https://x", (async () => { throw new Error("offline"); }) as unknown as typeof fetch)).toBeNull();
	});

	test("off skips the request", async () => {
		let called = false;
		await fetchLatest("off", (async () => { called = true; return new Response("{}"); }) as unknown as typeof fetch);
		expect(called).toBe(false);
	});
});
