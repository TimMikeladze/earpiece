import { expect, test } from "bun:test";
import { missingFile } from "../src/bun/earpiece";
import { ServerClient } from "../src/bun/server-client";

test("a Node binary that's gone fails the call instead of ending the app", async () => {
	const client = new ServerClient({ command: "/nope/node", args: [], env: {}, serverPath: "/nope/server.js", checkArgs: [], configPath: "" });
	expect(client.tools()).rejects.toThrow("Earpiece server didn't start");
	await Bun.sleep(50);
	expect(client.tasks()).rejects.toThrow("Earpiece server didn't start");
	await Bun.sleep(50);
});

test("a command that isn't installed says so", async () => {
	const client = new ServerClient({ command: "earpiece-no-such-command", args: ["serve"], env: {}, serverPath: null, checkArgs: ["check"], configPath: "" });
	await expect(client.tools()).rejects.toThrow("earpiece-no-such-command isn't installed or isn't on your PATH.");
}, 15_000);

test("missingFile names what's gone and trusts a bare command name", () => {
	const has = (...paths: string[]) => (path: string) => paths.includes(path);
	expect(missingFile({ command: "/old/node", serverPath: "/e/server.js" }, has("/e/server.js"))).toBe("Node isn't at /old/node anymore.");
	expect(missingFile({ command: "node", serverPath: "/e/server.js" }, has())).toBe("The Earpiece server isn't at /e/server.js anymore.");
	expect(missingFile({ command: "node", serverPath: "/e/server.js" }, has("/e/server.js"))).toBeUndefined();
});
