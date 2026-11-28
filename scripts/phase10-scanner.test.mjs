import assert from "node:assert/strict";
import { before, after, test } from "node:test";
import { createServer } from "vite";
let server, titles, resolve, merge, abortable, all;
before(async () => {
  server = await createServer({
    configFile: false,
    logLevel: "silent",
    server: { middlewareMode: true },
    cacheDir: "node_modules/.vite-phase10",
  });
  titles = await server.ssrLoadModule("/src/lib/box-titles.ts");
  ({ GAMES: all } = await server.ssrLoadModule("/src/lib/catalog.ts"));
  ({ resolveScanEvidence: resolve } = await server.ssrLoadModule("/src/lib/scan-evidence.ts"));
  ({ mergeScanRows: merge } = await server.ssrLoadModule("/src/lib/scan-review.ts"));
  ({ abortableRecognition: abortable } = await server.ssrLoadModule("/src/lib/scan-lifecycle.ts"));
});
after(async () => server?.close());
const names = (text) =>
  titles
    .findBoxTitles(text, all)
    .map((g) => g.name)
    .sort();
const e = (name, bggId, extra = {}) => ({
  source: "ocr",
  hit: { name, bggId, confidence: "high", ...extra },
});
test("distinctive split and near-match title evidence handles previously missed titles", () => {
  assert.deepEqual(names("SPL ENDOR\nCAR CASSONNE\nCODENAMES"), [
    "Carcassonne",
    "Codenames",
    "Splendor",
  ]);
  assert.deepEqual(names("SPLEND0R\nCARCASSONNE"), ["Carcassonne", "Splendor"]);
  assert.deepEqual(names("SPLEN\nCARCAS\nCOD"), []);
});
test("explicit expansions and longer catalog editions block base-title crops", () => {
  for (const [text, key] of [
    ["Wingspan\nEuropean Expansion", "wingspan"],
    ["Terraforming Mars\nPrelude", "terraforming mars"],
    ["Carcassonne Inns and Cathedrals Expansion", "carcassonne"],
    ["Codenames Pictures", "codenames"],
    ["Azul\nSummer Pavilion", "azul"],
    ["7 Wonders Duel", "7 wonders"],
  ]) {
    assert.ok(titles.conflictingBaseTitles(text, all).includes(key), text);
    assert.ok(!names(text).some((n) => titles.boxTitleKey(n) === key), text);
  }
  assert.deepEqual(names("Codenames Pictures"), ["Codenames: Pictures"]);
  assert.deepEqual(names("Azul\nSummer Pavilion"), ["Azul: Summer Pavilion"]);
  assert.deepEqual(names("Wingspan"), ["Wingspan"]);
});
test("resolved catalog match suppresses redundant unknown title; explicit expansion still vetoes", () => {
  const c = [{ name: "Splendor", bggId: "1" }];
  const r = resolve([e("Splendor", "wrong"), e("Splendor", "1")], c);
  assert.equal(r.length, 1);
  assert.equal(r[0].bggId, "1");
  const x = resolve([e("Splendor", "1"), e("Splendor", "1", { possibleExpansion: true })], c);
  assert.equal(x.length, 1);
  assert.equal(x[0].bggId, null);
  assert.equal(x[0].possibleExpansion, true);
});
test("all new rows require explicit confirmation and existing decisions survive later scans", () => {
  const hit = { name: "Splendor", bggId: "1", confidence: "high" };
  const first = merge([], [hit], []);
  assert.equal(first[0].selected, false);
  const second = merge(
    [{ ...first[0], selected: true }],
    [hit, { name: "Carcassonne", bggId: "2", confidence: "high" }],
    [],
  );
  assert.deepEqual(
    second.map((r) => r.selected),
    [true, false],
  );
});
test("cancellation releases pending OCR even if worker never settles", async () => {
  const controller = new AbortController();
  const job = abortable(new Promise(() => {}), controller.signal);
  controller.abort(new Error("cancelled"));
  await assert.rejects(job, /cancelled/);
  assert.equal(await abortable(Promise.resolve("ok"), new AbortController().signal), "ok");
  const already = new AbortController();
  already.abort();
  await assert.rejects(abortable(new Promise(() => {}), already.signal));
});

test("printed GTIN fallback validates checksum, accepts isolated printed digits, never guesses unmapped codes", async () => {
  const b = await server.ssrLoadModule("/src/lib/scan-barcode.ts");
  assert.deepEqual(
    b.printedGtins("UPC: 0 36000 29145 2\n036000291453\nPhone 036000291452\n036000291452"),
    ["00036000291452"],
  );
  const ref = {
    gtin: "036000291452",
    name: "Synthetic fixture",
    bggId: "fixture",
    source: "Synthetic test only",
  };
  assert.deepEqual(
    b.barcodeHits(["036000291452", "00036000291452"], [ref]).map((h) => h.bggId),
    ["fixture"],
  );
  assert.deepEqual(b.barcodeHits(["036000291452"]), []);
});
test("full image OCR view bounds dimensions while retaining the original", async () => {
  const { fullScanView } = await server.ssrLoadModule("/src/lib/scan-photo.ts");
  const previous = globalThis.document;
  let drawn;
  try {
    globalThis.document = {
      createElement: () => ({
        getContext: () => ({
          drawImage: (...args) => {
            drawn = args;
          },
        }),
      }),
    };
    const photo = { width: 3600, height: 2400 };
    const out = fullScanView(photo);
    assert.equal(out.width, 1800);
    assert.equal(out.height, 1200);
    assert.equal(drawn[0], photo);
    assert.equal(photo.width, 3600);
    const small = { width: 800, height: 400 };
    assert.equal(fullScanView(small), small);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});

test("long title tolerance requires both anchors and never accepts truncated partial names", () => {
  assert.deepEqual(names("CARCAZZONNE"), ["Carcassonne"]);
  assert.deepEqual(names("CARCAZZON"), []);
  assert.deepEqual(names("CARCA"), []);
  assert.deepEqual(names("SPLEN"), []);
});
test("focused title and spine regions cover the entire image with overlap and release crops", async () => {
  const { focusedTitleRegions, spineRegions } =
    await server.ssrLoadModule("/src/lib/scan-photo.ts");
  const previous = globalThis.document;
  const photo = { width: 3600, height: 2400 };
  const draws = [];
  try {
    globalThis.document = {
      createElement: () => ({ getContext: () => ({ drawImage: (...args) => draws.push(args) }) }),
    };
    for (const [generator, count] of [
      [focusedTitleRegions, 3],
      [spineRegions, 4],
    ]) {
      draws.length = 0;
      const crops = [];
      for (const crop of generator(photo)) {
        assert.ok(crop.width <= 1800);
        assert.ok(crop.height > 0);
        crops.push(crop);
      }
      assert.equal(draws.length, count);
      assert.equal(draws[0][2], 0);
      assert.equal(draws.at(-1)[2] + draws.at(-1)[4], photo.height);
      for (let i = 1; i < draws.length; i++)
        assert.ok(draws[i][2] < draws[i - 1][2] + draws[i - 1][4]);
      assert.ok(draws.every((d) => d[3] === photo.width));
      assert.ok(crops.every((c) => c.width === 0 && c.height === 0));
    }
    assert.equal(photo.width, 3600);
  } finally {
    if (previous === undefined) delete globalThis.document;
    else globalThis.document = previous;
  }
});
