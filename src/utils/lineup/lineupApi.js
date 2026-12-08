async function request(url, options) {
  const response = await fetch(url, {
    headers: { "Content-Type": "application/json" },
    ...options,
  });
  const body = await response.json().catch(() => ({}));
  if (!response.ok || (body.code && body.code !== 200)) {
    throw new Error(body.message || "本地阵容服务没有响应");
  }
  return body.data;
}

export const listLineups = (roleId) =>
  request(`/api/lineups?roleId=${encodeURIComponent(roleId || "")}`);

export const createLineup = (lineup) =>
  request("/api/lineups", { method: "POST", body: JSON.stringify(lineup) });

export const updateLineup = (id, patch) =>
  request(`/api/lineups/${id}`, { method: "PATCH", body: JSON.stringify(patch) });

export const deleteLineup = (id) => request(`/api/lineups/${id}`, { method: "DELETE" });
