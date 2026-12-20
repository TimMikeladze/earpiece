import { spawn } from "node:child_process";
import { createInterface } from "node:readline";
import * as z from "zod";

const initialized = z.object({
  protocolVersion: z.enum(["2025-06-18", "2025-03-26", "2024-11-05"]),
  capabilities: z.object({ tools: z.object({}) }),
});
const resultSchema = z.object({
  content: z.array(z.discriminatedUnion("type", [
    z.object({ type: z.literal("text"), text: z.string() }),
    z.object({ type: z.literal("image"), data: z.string(), mimeType: z.string() }),
  ])),
  structuredContent: z.record(z.string(), z.unknown()).optional(),
  isError: z.boolean().optional(),
});
export type ToolResult = z.infer<typeof resultSchema>;

type Pending = {
  resolve(value: unknown): void;
  reject(error: Error): void;
  timer: NodeJS.Timeout;
};

// Each command owns one stdio session. Never replay a call after losing a reply.
const clients = new Map<string, StdioClient>();

class StdioClient {
  private child;
  private ready: Promise<void>;
  private pending = new Map<number, Pending>();
  private sequence = 0;
  private closed = false;

  constructor(private key: string, command: string, args: readonly string[]) {
    const child = this.child = spawn(command, args, { stdio: ["pipe", "pipe", "ignore"] });
    const fail = (error: Error) => this.close(error);
    child.on("error", fail);
    child.stdin.on("error", fail);
    const lines = createInterface({ input: child.stdout });
    lines.on("error", fail);
    lines.on("close", () => this.close(new Error(`MCP server ${command} disconnected`)));
    lines.on("line", line => {
      try {
        const msg = JSON.parse(line);
        if (msg.jsonrpc !== "2.0") throw new Error();
        if (msg.id === undefined) return;
        if (msg.method) {
          this.send(msg.method === "ping" ? { id: msg.id, result: {} }
            : { id: msg.id, error: { code: -32601, message: "Method not supported" } });
          return;
        }
        const request = this.pending.get(msg.id);
        if (!request) return;
        this.pending.delete(msg.id);
        clearTimeout(request.timer);
        if (msg.error) request.reject(new Error(msg.error.message || "MCP request failed"));
        else request.resolve(msg.result);
      } catch {
        this.close(new Error(`Invalid MCP response from ${command}`));
      }
    });
    this.ready = this.request("initialize", {
      protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "earpiece", version: "0.1.0" },
    }, 10000).then(result => {
      if (!initialized.safeParse(result).success) throw new Error(`Incompatible MCP tool server: ${command}`);
      this.send({ method: "notifications/initialized" });
    }).catch(error => {
      this.close(error);
      throw error;
    });
  }

  private send(message: object) {
    this.child.stdin.write(JSON.stringify({ jsonrpc: "2.0", ...message }) + "\n");
  }

  private request(method: string, params: object, timeout: number) {
    return new Promise<unknown>((resolve, reject) => {
      if (this.closed) return reject(new Error("MCP server disconnected"));
      const id = ++this.sequence;
      const timer = setTimeout(() => {
        this.send({ method: "notifications/cancelled", params: { requestId: id } });
        this.close(new Error(`MCP ${method} timed out. Check the outcome before retrying.`));
      }, timeout);
      this.pending.set(id, { resolve, reject, timer });
      this.send({ id, method, params });
    });
  }

  async listTools() {
    await this.ready;
    const listing = z.object({ tools: z.array(z.object({ name: z.string() })) });
    const result = listing.parse(await this.request("tools/list", {}, 10000));
    return result.tools.map(tool => tool.name);
  }

  async call(name: string, args: object, timeout: number) {
    await this.ready;
    const result = resultSchema.parse(await this.request("tools/call", { name, arguments: args }, timeout));
    if (result.isError) {
      throw new Error(result.content.find(block => block.type === "text")?.text || `${name} failed`);
    }
    return result;
  }

  close(error = new Error("Earpiece stopped")) {
    if (this.closed) return;
    this.closed = true;
    clients.delete(this.key);
    for (const request of this.pending.values()) {
      clearTimeout(request.timer);
      request.reject(error);
    }
    this.pending.clear();
    this.child.stdin.end();
    const terminate = setTimeout(() => this.child.kill(), 500).unref();
    const kill = setTimeout(() => this.child.kill("SIGKILL"), 1500).unref();
    this.child.once("close", () => { clearTimeout(terminate); clearTimeout(kill); });
  }
}

function session(command: string, argv: readonly string[]) {
  const key = JSON.stringify([command, ...argv]);
  let client = clients.get(key);
  if (!client) {
    client = new StdioClient(key, command, argv);
    clients.set(key, client);
  }
  return client;
}

export function callMcp(command: string, argv: readonly string[], tool: string, args: object = {}, timeout = 60000) {
  return session(command, argv).call(tool, args, timeout);
}

export async function probeMcpTools(command: string, argv: readonly string[]) {
  const client = session(command, argv);
  try {
    return await client.listTools();
  } finally {
    client.close();
  }
}

export function closeMcpClients() {
  for (const client of clients.values()) client.close();
}
