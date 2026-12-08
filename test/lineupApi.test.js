import assert from "node:assert/strict";
import test from "node:test";
import { parseLineupBody } from "../src/utils/lineup/lineupApi.js";

test("a page response is not treated as a lineup list", () => {
  assert.throws(
    () => parseLineupBody("<!doctype html><html></html>"),
    (error) => error.code === "LINEUP_API_UNAVAILABLE",
  );
  assert.throws(
    () => parseLineupBody(JSON.stringify({ code: 200 })),
    (error) => error.code === "LINEUP_API_UNAVAILABLE",
  );
});

test("a real lineup response keeps its data and error text", () => {
  assert.deepEqual(parseLineupBody(JSON.stringify({ code: 200, data: [] })), []);
  assert.throws(
    () => parseLineupBody(JSON.stringify({ code: 400, message: "最多只能新增50个阵容" })),
    (error) => error.message === "最多只能新增50个阵容" && error.code !== "LINEUP_API_UNAVAILABLE",
  );
});
