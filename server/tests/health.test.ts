import { createServer } from "node:http";
import { describe, expect, it } from "vitest";
import { handleHttp } from "../src/http";

describe("/health", () => {
  it("returns 200 for GET and HEAD", async () => {
    const server = createServer((req, res) => {
      if (!handleHttp(req, res)) {
        res.writeHead(404);
        res.end();
      }
    });
    await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", () => resolve()));
    const addr = server.address();
    if (!addr || typeof addr === "string") throw new Error("no port");
    const base = `http://127.0.0.1:${addr.port}`;
    const get = await fetch(`${base}/health`);
    expect(get.status).toBe(200);
    const head = await fetch(`${base}/health`, { method: "HEAD" });
    expect(head.status).toBe(200);
    await new Promise<void>((resolve, reject) => server.close((err) => (err ? reject(err) : resolve())));
  });
});
