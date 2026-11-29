import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const settings = read("operator/js/settings.js");
const trial = read("trial/app.js");
const trialHtml = read("trial/index.html");
const notice = read("notice.html");
const worker = read("worker/purchase-links.js");

test("operator settings uses authenticated admin purchase-link routes", () => {
  assert.match(settings, /\/api\/admin\/purchase-links/);
  assert.match(settings, /Authorization.*Bearer/);
  assert.match(settings, /getIdToken\(\)/);
  assert.match(settings, /standard/);
  assert.match(settings, /full/);
});

test("operator settings rejects unsafe and oversized purchase URLs", () => {
  assert.match(settings, /value\.length > 2048/);
  assert.match(settings, /url\.protocol === "https:"/);
  assert.match(settings, /!url\.username && !url\.password/);
});

test("trial page loads only enabled plans from the public API", () => {
  assert.match(trial, /\/api\/public\/purchase-links/);
  assert.match(trial, /item\?\.enabled!==true/);
  assert.match(trial, /key:"standard"/);
  assert.match(trial, /key:"full"/);
  assert.match(trial, /\.\.\/notice\.html\?plan=/);
});

test("trial page keeps its temporary data in memory only", () => {
  assert.doesNotMatch(trial, /\b(?:localStorage|sessionStorage|indexedDB)\s*\./);
  assert.doesNotMatch(trial, /from ['"]firebase|initializeApp|getFirestore/i);
});

test("notice page requires an enabled public HTTPS URL and explicit consent", () => {
  for (const id of ["planName", "noticeItems", "agree", "continue", "status"]) {
    assert.ok(notice.includes('id="' + id + '"'), "missing notice element: " + id);
  }
  assert.match(notice, /\/api\/public\/purchase-links/);
  assert.match(notice, /agree\.checked&&purchaseUrl/);
  assert.match(notice, /location\.assign\(purchaseUrl\)/);
  assert.match(notice, /url\.protocol==="https:"/);
});

test("notice page contains no Firebase or Firestore dependency", () => {
  assert.doesNotMatch(notice, /firebase|firestore|siteSettings/i);
});

test("Worker public response is separate from administrator history", () => {
  assert.match(worker, /if \(isPublic\)/);
  assert.match(worker, /return json\(\{ success: true, data: publicData \}/);
  assert.match(worker, /updatedBy: identity\.uid/);
});
