import { test } from "node:test";
import assert from "node:assert/strict";
import { linkCodes } from "../../tools/export-site.ts";

const tax = (topics: string[], formulas: string[] = [], moved?: Record<string, string[]>) => ({
  units: Object.fromEntries(topics.map((t) => [t.split(".")[0]!, "A unit"])), topics: Object.fromEntries(topics.map((t) => [t, "A topic"])),
  kinds: ["recall"], formulas: { All: formulas }, ...(moved ? { moved } : {}),
});
const folders = ["modern", "old_higher"];

test("a code gone from a course's lists stops the export until moved.json says where it went", () => {
  const was = tax(["LAND.rivers", "LAND.coasts", "CITY.traffic"], ["v=d/t"]), now = tax(["LAND.water"]);
  assert.throws(() => linkCodes({ tax: was, folders }, { tax: now, folders, moved: { "LAND.rivers": ["LAND.water"] } }), /LAND\.coasts, CITY\.traffic, CITY, v=d\/t/);
  const moved = { "LAND.rivers": ["LAND.water"], "LAND.coasts": ["LAND.water"], "CITY.traffic": [], CITY: [], "v=d/t": [] };
  assert.doesNotThrow(() => linkCodes({ tax: was, folders }, { tax: now, folders, moved }));
  assert.throws(() => linkCodes({ tax: { ...now, moved }, folders }, { tax: now, folders, moved: {} }), /LAND\.rivers/, "nor can its entry go later");
  assert.doesNotThrow(() => linkCodes(null, { tax: now, folders, moved: {} }), "a course not exported before");
});

test("moved.json sends only codes that are gone, and only to codes there are", () => {
  const now = tax(["LAND.water"]);
  assert.throws(() => linkCodes(null, { tax: now, folders, moved: { "LAND.water": [] } }), /still/);
  assert.throws(() => linkCodes(null, { tax: now, folders, moved: { "LAND.rivers": ["LAND.lakes"] } }), /LAND\.lakes/);
});

test("the folders that share links pack questions by can only be added to, at the end", () => {
  const now = tax(["LAND.water"]), to = (list: string[]) => () => linkCodes({ tax: now, folders }, { tax: now, folders: list, moved: {} });
  assert.doesNotThrow(to([...folders, "older"]));
  for (const list of [["old_higher", "modern"], ["modern"], ["older", ...folders]]) assert.throws(to(list), /share_codes/);
});
