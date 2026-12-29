import type { IncomingMessage, ServerResponse } from "node:http";

export function handleHttp(req: IncomingMessage, res: ServerResponse): boolean {
  const url = req.url?.split("?")[0] ?? "/";
  if (url === "/health") {
    if (req.method === "GET" || req.method === "HEAD") {
      res.writeHead(200, {
        "content-type": "application/json; charset=utf-8",
        "cache-control": "no-store",
      });
      if (req.method === "GET") res.end(JSON.stringify({ ok: true }));
      else res.end();
      return true;
    }
    res.writeHead(405, { allow: "GET, HEAD" });
    res.end();
    return true;
  }
  if (url === "/" && (req.method === "GET" || req.method === "HEAD")) {
    res.writeHead(200, { "content-type": "text/plain; charset=utf-8" });
    if (req.method === "GET") res.end("jiali-3d-racing server");
    else res.end();
    return true;
  }
  return false;
}
