import test from "node:test";
import assert from "node:assert/strict";
import { voucherUrl, parseVoucherCode } from "../src/link.js";

test("voucherUrl: pagina cliente + codice dopo il #", () => {
  assert.equal(voucherUrl("ND-AB12-CD34", "https://tigrener.github.io/nd-gestionale/"), "https://tigrener.github.io/nd-gestionale/c/#b=ND-AB12-CD34");
  assert.equal(voucherUrl("ND-AB12", "https://tigrener.github.io/nd-gestionale/index.html?x=1#y"), "https://tigrener.github.io/nd-gestionale/c/#b=ND-AB12");
});
test("parseVoucherCode: link, codice nudo, spazi, link senza codice", () => {
  assert.equal(parseVoucherCode("https://tigrener.github.io/nd-gestionale/c/#b=ND-AB12-CD34"), "ND-AB12-CD34");
  assert.equal(parseVoucherCode("  ND-AB12-CD34 \n"), "ND-AB12-CD34");
  assert.equal(parseVoucherCode("nd ab12 cd34"), "nd ab12 cd34");
  assert.equal(parseVoucherCode("https://esempio.it/c/"), "https://esempio.it/c/");
  assert.equal(parseVoucherCode(null), "");
});
