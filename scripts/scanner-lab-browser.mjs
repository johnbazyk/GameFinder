/** Isolated browser OCR acceptance test; authored synthetic title labels, no user photos or paid services. */
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { createServer } from "vite";
import { resolve } from "node:path";
const server = await createServer({
  configFile: false,
  publicDir: resolve("public"),
  server: { host: "127.0.0.1", port: 8097, strictPort: true },
  optimizeDeps: { include: ["tesseract.js"] },
});
await server.listen();
const browser = await chromium.launch({ channel: "chrome", headless: true });
try {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    serviceWorkers: "block",
  });
  page.on("requestfailed", (r) => console.log("REQUEST FAILED", r.url(), r.failure()?.errorText));
  page.on("response", (r) => {
    if (r.status() >= 400) console.log("HTTP", r.status(), r.url());
  });
  page.on("console", (m) => {
    if (m.type() === "error") console.log("BROWSER", m.text());
  });
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.pathname === "/scanner-fixture.html" && url.hostname === "127.0.0.1")
      return route.fulfill({
        contentType: "text/html",
        body: "<!doctype html><title>Scanner lab</title>",
      });
    return url.hostname === "127.0.0.1" && route.request().method() === "GET"
      ? route.continue()
      : route.abort();
  });
  await page.goto("http://127.0.0.1:8097/scanner-fixture.html", { waitUntil: "domcontentloaded" });
  const result = await page.evaluate(async () => {
    const { createBoxReader } = await import("/src/lib/box-ocr.ts");
    const { rotateScanPhoto } = await import("/src/lib/scan-photo.ts");
    const controller = new AbortController();
    const reader = await createBoxReader(controller.signal);
    const outcomes = [];
    const make = (labels) => {
      const canvas = document.createElement("canvas");
      canvas.width = 800;
      canvas.height = 400;
      const ctx = canvas.getContext("2d");
      ctx.fillStyle = "white";
      ctx.fillRect(0, 0, 800, 400);
      ctx.fillStyle = "black";
      ctx.font = "bold 70px Arial";
      labels.forEach((label, index) => ctx.fillText(label, 40, 110 + index * 140));
      return canvas;
    };
    try {
      for (const turn of [0, 1, -1, 2]) {
        const original = make(["WINGSPAN", "CATAN"]);
        const photo = turn ? rotateScanPhoto(original, turn) : original;
        const hits = new Set();
        const stages = new Set();
        const start = performance.now();
        const found = await reader.read(
          photo,
          (hit) => hits.add(hit.name),
          (stage) => stages.add(stage),
          undefined,
          "deep",
        );
        outcomes.push({
          turn,
          names: [...hits].sort(),
          returned: found.length,
          stages: [...stages],
          ms: Math.round(performance.now() - start),
        });
        photo.width = photo.height = original.width = original.height = 0;
      }
      for (const kind of [
        "diagonal",
        "mixed",
        "empty",
        "expansion",
        "difficult-titles",
        "colored-spines",
        "edition",
        "wingspan-expansion",
      ]) {
        const photo = document.createElement("canvas");
        photo.width = 900;
        photo.height = 700;
        const ctx = photo.getContext("2d");
        ctx.fillStyle = "white";
        ctx.fillRect(0, 0, 900, 700);
        ctx.fillStyle = "black";
        ctx.font = "bold 65px Arial";
        if (kind === "diagonal") {
          ctx.translate(450, 350);
          ctx.rotate(Math.PI / 4);
          ctx.fillText("WINGSPAN", -190, 0);
        } else if (kind === "mixed") {
          ctx.fillText("CATAN", 40, 100);
          ctx.translate(670, 180);
          ctx.rotate(Math.PI / 2);
          ctx.fillText("WINGSPAN", 0, 0);
        } else if (kind === "difficult-titles") {
          ctx.font = "italic bold 60px Georgia";
          ctx.fillText("SPL ENDOR", 45, 115);
          ctx.font = "bold 52px Georgia";
          ctx.fillText("CAR CASSONNE", 45, 260);
          ctx.font = "bold 60px Arial";
          ctx.fillText("CODENAMES", 45, 405);
        } else if (kind === "colored-spines") {
          ctx.fillStyle = "#24252d";
          ctx.fillRect(10, 20, 880, 220);
          ctx.fillStyle = "#f7d052";
          ctx.font = "bold 55px Georgia";
          ctx.fillText("SPLENDOR", 45, 130);
          ctx.fillStyle = "#8b282e";
          ctx.fillRect(10, 260, 880, 220);
          ctx.fillStyle = "#ffffff";
          ctx.fillText("CARCASSONNE", 45, 390);
        } else if (kind === "edition") {
          ctx.fillText("CODENAMES", 30, 120);
          ctx.font = "bold 45px Arial";
          ctx.fillText("PICTURES", 30, 200);
        } else if (kind === "wingspan-expansion") {
          ctx.fillText("WINGSPAN", 30, 120);
          ctx.font = "bold 42px Arial";
          ctx.fillText("EUROPEAN EXPANSION", 30, 200);
        } else if (kind === "expansion") {
          ctx.font = "bold 46px Arial";
          ctx.fillText("CATAN 5-6 PLAYER EXTENSION", 20, 150);
        }
        const start = performance.now();
        const found = await reader.read(photo, undefined, undefined, undefined, "deep");
        outcomes.push({
          kind,
          names: found.map((h) => h.name).sort(),
          ms: Math.round(performance.now() - start),
        });
        photo.width = photo.height = 0;
      }
      // Compare adaptive modes on identical authored synthetic images.
      for (const kind of [
        "single-fast",
        "single-rotated",
        "single-edition",
        "single-expansion",
        "standard-shelf",
        "standard-mixed",
      ]) {
        const original = document.createElement("canvas");
        original.width = 1200;
        original.height = 900;
        const ctx = original.getContext("2d");
        ctx.fillStyle = "#fff";
        ctx.fillRect(0, 0, 1200, 900);
        ctx.fillStyle = "#000";
        ctx.font = "bold 80px Arial";
        if (kind === "single-fast" || kind === "single-rotated") {
          ctx.fillText("CARCASSONNE", 65, 180);
        } else if (kind === "single-edition") {
          ctx.fillText("CODENAMES", 65, 180);
          ctx.font = "bold 45px Arial";
          ctx.fillText("PICTURES", 65, 270);
        } else if (kind === "single-expansion") {
          ctx.fillText("CARCASSONNE", 65, 180);
          ctx.font = "bold 45px Arial";
          ctx.fillText("INNS AND CATHEDRALS EXPANSION", 65, 270);
        } else if (kind === "standard-shelf") {
          ctx.font = "bold 48px Arial";
          ["CARCASSONNE", "TICKET TO RIDE", "CODENAMES", "SPLENDOR", "WINGSPAN"].forEach(
            (title, i) => ctx.fillText(title, 150, 110 + i * 155),
          );
        } else {
          ctx.fillText("CATAN", 40, 120);
          ctx.translate(1050, 170);
          ctx.rotate(Math.PI / 2);
          ctx.fillText("WINGSPAN", 0, 0);
        }
        const photo = kind === "single-rotated" ? rotateScanPhoto(original, 1) : original;
        const modes = kind.startsWith("single")
          ? ["single", "deep", "auto"]
          : ["standard", "deep", "auto"];
        for (const depth of modes) {
          let passes = 0;
          const stages = [];
          const start = performance.now();
          const found = await reader.read(
            photo,
            undefined,
            (stage) => {
              passes++;
              stages.push(stage);
            },
            undefined,
            depth,
          );
          outcomes.push({
            kind,
            depth,
            names: found.map((h) => h.name).sort(),
            passes,
            stages: [...new Set(stages)],
            ms: Math.round(performance.now() - start),
          });
        }
        photo.width = photo.height = original.width = original.height = 0;
      }
    } finally {
      reader.close();
    }
    return outcomes;
  });
  for (const item of result) console.log(JSON.stringify(item));
  for (const item of result) {
    if (item.kind) {
      const expected = {
        diagonal: ["Wingspan"],
        mixed: ["Catan", "Wingspan"],
        empty: [],
        expansion: [],
        "difficult-titles": ["Carcassonne", "Codenames", "Splendor"],
        "colored-spines": ["Carcassonne", "Splendor"],
        edition: ["Codenames: Pictures"],
        "wingspan-expansion": [],
        "single-fast": ["Carcassonne"],
        "single-rotated": ["Carcassonne"],
        "single-edition": ["Codenames: Pictures"],
        "single-expansion": [],
        "standard-shelf": ["Carcassonne", "Codenames", "Splendor", "Ticket to Ride", "Wingspan"],
        "standard-mixed": ["Catan", "Wingspan"],
      }[item.kind];
      assert.deepEqual(item.names, expected, item.kind + " " + (item.depth ?? ""));
      if (item.depth === "single" && ["single-fast", "single-rotated"].includes(item.kind)) {
        assert.ok(
          item.stages.some((s) => s.startsWith("Edition context")),
          item.kind + " missing context check",
        );
        assert.ok(item.passes <= 12, item.kind + " excessive passes");
      }
      if (item.depth === "single" && item.kind === "single-expansion")
        assert.ok(!item.names.length);
      if (item.depth === "standard")
        assert.ok(item.stages.some((s) => s.startsWith("Shelf spines")));
      continue;
    }
    assert.deepEqual(item.names, ["Catan", "Wingspan"]);
    assert.ok(item.names.includes("Catan"), "Catan missing at turn " + item.turn);
    assert.ok(item.names.includes("Wingspan"), "Wingspan missing at turn " + item.turn);
    assert.equal(item.returned, item.names.length);
    assert.deepEqual(item.stages.slice(0, 4), [
      "Full image 0°",
      "Full image 90°",
      "Full image -90°",
      "Full image 180°",
    ]);
    assert.ok(item.stages.some((s) => s.startsWith("Shelf region")));
    assert.ok(item.stages.some((s) => s.startsWith("Diagonal")));
  }
} finally {
  await browser.close();
  await server.close();
}
