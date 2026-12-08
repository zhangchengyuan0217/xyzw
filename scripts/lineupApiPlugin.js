import path from "node:path";
import { fileURLToPath } from "node:url";
import { createLineupStore } from "../src/server/lineupStore.js";

const root = path.dirname(path.dirname(fileURLToPath(import.meta.url)));
const store = createLineupStore(path.join(root, "data", "cloud-lineups.json"));

function readBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    req.on("data", (chunk) => chunks.push(chunk));
    req.on("end", () => {
      if (!chunks.length) {
        resolve({});
        return;
      }
      try {
        resolve(JSON.parse(Buffer.concat(chunks).toString("utf8")));
      } catch {
        const error = new Error("阵容数据不是合法 JSON");
        error.status = 400;
        reject(error);
      }
    });
    req.on("error", reject);
  });
}

function send(res, status, body) {
  res.statusCode = status;
  res.setHeader("Content-Type", "application/json; charset=utf-8");
  res.end(JSON.stringify(body));
}

function attach(server) {
  server.middlewares.use(async (req, res, next) => {
    const url = new URL(req.url || "/", "http://localhost");
    if (!url.pathname.startsWith("/api/lineups")) {
      next();
      return;
    }
    try {
      const id = url.pathname.slice("/api/lineups".length).replace(/^\//, "");
      if (req.method === "GET" && !id) {
        send(res, 200, { code: 200, data: store.list(url.searchParams.get("roleId") || "") });
        return;
      }
      if (req.method === "POST" && !id) {
        const body = await readBody(req);
        if (!body.roleId) {
          send(res, 400, { code: 400, message: "缺少角色" });
          return;
        }
        send(res, 200, { code: 200, data: store.create(body) });
        return;
      }
      if (req.method === "PATCH" && id) {
        const body = await readBody(req);
        const item = store.update(id, body);
        if (!item) {
          send(res, 404, { code: 404, message: "阵容不存在" });
          return;
        }
        send(res, 200, { code: 200, data: item });
        return;
      }
      if (req.method === "DELETE" && id) {
        if (!store.remove(id)) {
          send(res, 404, { code: 404, message: "阵容不存在" });
          return;
        }
        send(res, 200, { code: 200, data: true });
        return;
      }
      send(res, 405, { code: 405, message: "不支持的请求" });
    } catch (error) {
      send(res, error.status || 500, { code: error.status || 500, message: error.message || "保存失败" });
    }
  });
}

export function lineupApiPlugin() {
  return {
    name: "lineup-api",
    configureServer: attach,
    configurePreviewServer: attach,
  };
}
