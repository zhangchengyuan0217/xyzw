export function parseLineupBody(text) {
  let body = null;
  if (text) {
    try {
      body = JSON.parse(text);
    } catch {
      body = null;
    }
  }
  const unavailable = () => {
    const error = new Error("本地阵容服务没有响应");
    error.code = "LINEUP_API_UNAVAILABLE";
    return error;
  };
  if (!body || typeof body !== "object" || Array.isArray(body) || body.code == null) {
    throw unavailable();
  }
  if (body.code !== 200) {
    throw new Error(body.message || "本地阵容服务没有响应");
  }
  if (body.data === undefined) throw unavailable();
  return body.data;
}

async function request(url, options) {
  let response;
  try {
    response = await fetch(url, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
  } catch {
    const error = new Error("本地阵容服务没有响应");
    error.code = "LINEUP_API_UNAVAILABLE";
    throw error;
  }
  return parseLineupBody(await response.text());
}

export const listLineups = (roleId) =>
  request(`/api/lineups?roleId=${encodeURIComponent(roleId || "")}`);

export const createLineup = (lineup) =>
  request("/api/lineups", { method: "POST", body: JSON.stringify(lineup) });

export const updateLineup = (id, patch) =>
  request(`/api/lineups/${id}`, { method: "PATCH", body: JSON.stringify(patch) });

export const deleteLineup = (id) => request(`/api/lineups/${id}`, { method: "DELETE" });
