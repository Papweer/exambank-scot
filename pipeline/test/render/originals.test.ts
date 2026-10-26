import { test } from "node:test";
import assert from "node:assert/strict";
import { loadCourse } from "../../core/course.ts";
import { QuestionContext, workerEnv } from "../../run/context.ts";
import { claimSide } from "../../structure/region.ts";
import { regionInk } from "../../render/originals.ts";
import { assembleQuestion } from "../../assemble/question.ts";

test("originals: a region's ink leaves its slots' glyphs out, and the frame's slots sit where they printed", () => {
  const ctx = new QuestionContext(loadCourse("ah-mathematics"), "modern_2024_p1_q1" as never, workerEnv()), s = claimSide(ctx, "paper");
  const k = s.pieces.findIndex((p) => p.key === "stem"), region = { ...s.pieces[k]!.regions[0]!, at: [0, 0] as [number, number], dy: 0 };
  const ink = regionInk(ctx, s, k, region)!, num = s.slots.find((x) => x.kind === "num")!;
  assert.ok(ink.glyphs.length > 20);
  assert.ok(num.glyphs.every((g) => !ink.glyphs.includes(g)));
  const { question: q } = assembleQuestion(ctx);
  const stem = (q.pieces as Record<string, { objects: { id: string; t: string; x: number; y: number }[]; orig: { objects: { id?: string; t: string; x: number; y: number; src?: string }[] } }>).stem!;
  const slot = stem.objects.find((o) => o.t === "slot")!, copy = stem.orig.objects.find((o) => o.id === slot.id)!;
  assert.deepEqual([copy.x, copy.y], [slot.x, slot.y]);
  assert.ok(stem.orig.objects.some((o) => o.t === "img" && /orig-q-stem-0\.svg$/.test(o.src!)));
});

test("originals: a mark the frame sets as text, no slot, keeps its printed ink (old AH Mathematics 2013 Q16's Max mark column)", () => {
  const ctx = new QuestionContext(loadCourse("ah-mathematics"), "old_ah_2013_p1_q16" as never, workerEnv()), s = claimSide(ctx, "ms");
  const k = s.pieces.findIndex((p) => p.key === "q"), region = { ...s.pieces[k]!.regions[0]!, at: [0, 0] as [number, number], dy: 0 };
  const marks = s.slots.filter((x) => x.kind === "marks"), ink = regionInk(ctx, s, k, region, false, new Set(marks.map((m) => m.id)))!;
  assert.ok(marks.length === 3 && marks.every((m) => m.glyphs.every((g) => ink.glyphs.includes(g))));
});
