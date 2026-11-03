import { test } from "node:test";
import assert from "node:assert/strict";
import { stretchOf } from "../../pdf/substitutes.ts";

test("substitutes: a builtin's outline stretched along to the PDF's width is the builtin's, nothing else is", () => {
  // (Helvetica's "N", and the same drawn for a Trebuchet MS that is not embedded: Higher Mathematics 2015's scheme)
  const helvetica = "M.6459961 .72898867H.55799868V.1329956L.1769867 .72898867H.07598877V0H.1639862V.59098818L.5409851 0H.6459961Z";
  const along = (d: string, r: number) => {          // (every point's distance along times r)
    let cmd = "", arg = 0;
    return d.replace(/[MLHVCQZ]|[-+]?(?:\d+\.?\d*|\.\d+)/g, (t) => {
      if (/[A-Z]/.test(t)) { cmd = t; arg = 0; return t; }
      const x = cmd === "H" || (cmd !== "V" && arg++ % 2 === 0);
      return x ? String(Number(t) * r) : t;
    });
  };
  assert.equal(stretchOf(helvetica, helvetica), true);
  assert.equal(stretchOf(along(helvetica, 0.884), helvetica), true);
  assert.equal(stretchOf(helvetica.replace(".72898867H.55799868", ".71898867H.55799868"), helvetica), false);   // (a point at another height)
  assert.equal(stretchOf(helvetica.replace("H.07598877", "H.06598877"), helvetica), false);                    // (one point off the ratio)
  assert.equal(stretchOf(helvetica.replace("V.1329956L", "V.1329956H"), helvetica), false);                    // (another command)
});
