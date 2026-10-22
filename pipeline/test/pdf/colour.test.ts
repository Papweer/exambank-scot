import { test } from "node:test";
import assert from "node:assert/strict";
import * as mupdf from "mupdf";
import { Colours, settleBlack } from "../../pdf/colour.ts";

test("colours convert as PyMuPDF's did, each once", () => {
  // (PyMuPDF's fz_convert_color, rounded: grey goes through ICC profiles, so 0.5 is not #808080)
  const c = new Colours();
  assert.equal(c.rgb(mupdf.ColorSpace.DeviceRGB, [0.2, 0.4, 0.6]), 0x336699);
  assert.equal(c.rgb(mupdf.ColorSpace.DeviceGray, [0.5]), 0x7F807F);
  assert.equal(c.rgb(mupdf.ColorSpace.DeviceGray, [1]), 0xFFFFFF);
  const black = c.rgb(mupdf.ColorSpace.DeviceCMYK, [0, 0, 0, 1]);
  assert.equal(black, 0x231F20);                                   // (InDesign's rich black)
  assert.equal(settleBlack(black), 0);
  assert.equal(settleBlack(0x414141), 0x414141);
  c.rgb(mupdf.ColorSpace.DeviceRGB, [0.2, 0.4, 0.6]);
  assert.equal(c.converted, 4);
});
