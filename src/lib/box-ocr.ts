import { createWorker, OEM, PSM } from "tesseract.js";
import {
  diagonalScanPhoto,
  fullScanView,
  focusedTitleRegions,
  spineRegions,
  enhancedScanPhoto,
  rotateScanPhoto,
  scanTitleBand,
  shelfRegions,
} from "./scan-photo";
import { GAMES } from "./catalog";
import { boxTitleKey, conflictingBaseTitles, findBoxTitles } from "./box-titles";
import type { ScanHit } from "./scan";
import { abortableRecognition } from "./scan-lifecycle";

export type ScanDepth = "auto" | "standard" | "single" | "deep";
export async function createBoxReader(signal: AbortSignal) {
  const base = new URL(import.meta.env.BASE_URL + "scan-ocr/", location.origin);
  const worker = await createWorker("eng", OEM.LSTM_ONLY, {
    workerPath: new URL("worker.min.js", base).href,
    corePath: new URL("tesseract-core-lstm.wasm.js", base).href,
    langPath: base.href,
    workerBlobURL: false,
    // Jobs propagate decoding failures through the returned promise.
    errorHandler: () => {},
  });
  let closed = false;
  function close() {
    if (closed) return;
    closed = true;
    signal.removeEventListener("abort", close);
    void worker.terminate();
  }
  signal.addEventListener("abort", close, { once: true });
  try {
    signal.throwIfAborted();
    await abortableRecognition(
      worker.setParameters({ tessedit_pageseg_mode: PSM.SPARSE_TEXT }),
      signal,
    );
  } catch (error) {
    close();
    throw error;
  }
  let currentSegmentation = PSM.SPARSE_TEXT;
  return {
    close,
    async read(
      photo: HTMLCanvasElement,
      onHit?: (hit: ScanHit) => void,
      onPass?: (stage: string, text: string, titles: string[]) => void,
      onConflict?: (id: string) => void,
      depth: ScanDepth = "auto",
    ): Promise<ScanHit[]> {
      const hits = new Map<string, ScanHit>();
      const blocked = new Set<string>();
      const exactViews = new Map<string, Set<string>>();
      function* temporary(canvas: HTMLCanvasElement) {
        try {
          yield canvas;
        } finally {
          canvas.width = canvas.height = 0;
        }
      }
      let readingTurn: 0 | 1 | -1 | 2 = 0;
      const directionHits = new Map<0 | 1 | -1 | 2, Set<string>>();
      let stage = "Full image";
      function* fullViews() {
        const full = fullScanView(photo);
        try {
          for (const turn of [0, 1, -1, 2] as const) {
            readingTurn = turn;
            if (turn === 0) yield full;
            else yield* temporary(rotateScanPhoto(full, turn));
          }
        } finally {
          if (full !== photo) full.width = full.height = 0;
        }
      }
      function* titleViews() {
        stage = "Title bands";
        for (const turn of [0, 1, -1, 2] as const) {
          readingTurn = turn;
          const upright = turn === 0 ? photo : rotateScanPhoto(photo, turn);
          try {
            yield* temporary(scanTitleBand(upright, false));
            yield* temporary(scanTitleBand(upright, true));
          } finally {
            if (upright !== photo) upright.width = upright.height = 0;
          }
        }
      }
      function* contrastViews(
        modes: readonly ("compactRed" | "redInk" | "red" | "detail" | "warm" | "green")[],
      ) {
        for (const mode of modes) {
          stage = mode;
          const enhanced = enhancedScanPhoto(photo, mode);
          try {
            for (const turn of [0, -1, 1, 2] as const) {
              readingTurn = turn;
              if (turn === 0) yield enhanced;
              else yield* temporary(rotateScanPhoto(enhanced, turn));
            }
          } finally {
            enhanced.width = enhanced.height = 0;
          }
        }
      }
      async function recognize(
        view: HTMLCanvasElement,
        deskew = false,
        segmentation: PSM = PSM.SPARSE_TEXT,
      ) {
        signal.throwIfAborted();
        // A terminated OCR worker may leave its outstanding job promise unsettled.
        // Race abort explicitly so temporary canvases unwind via their finally blocks.
        if (currentSegmentation !== segmentation) {
          await abortableRecognition(
            worker.setParameters({ tessedit_pageseg_mode: segmentation }),
            signal,
          );
          currentSegmentation = segmentation;
        }
        const result = await abortableRecognition(
          worker.recognize(view, { rotateAuto: deskew }),
          signal,
        );
        signal.throwIfAborted();
        for (const key of conflictingBaseTitles(result.data.text, GAMES)) {
          for (const game of GAMES) {
            if (boxTitleKey(game.name) !== key || blocked.has(game.bggId)) continue;
            blocked.add(game.bggId);
            hits.delete(game.bggId);
            onConflict?.(game.bggId);
          }
        }
        const games = findBoxTitles(result.data.text, GAMES).filter(
          (game) => !blocked.has(game.bggId),
        );
        onPass?.(
          stage + " " + readingTurn * 90 + "°",
          result.data.text,
          games.map((game) => game.name),
        );
        for (const game of games) {
          const lines = result.data.text.split(/\n/).map(boxTitleKey);
          if (lines.includes(boxTitleKey(game.name))) {
            const views = exactViews.get(game.bggId) ?? new Set<string>();
            views.add(stage + ":" + readingTurn);
            exactViews.set(game.bggId, views);
          }
          const ids = directionHits.get(readingTurn) ?? new Set<string>();
          ids.add(game.bggId);
          directionHits.set(readingTurn, ids);
          if (!hits.has(game.bggId)) {
            const hit: ScanHit = { bggId: game.bggId, name: game.name, confidence: "review" };
            hits.set(game.bggId, hit);
            onHit?.(hit);
          }
        }
      }
      // Always examine all four orientations before considering a shortcut.
      for (const view of fullViews()) await recognize(view);
      const turns = () => {
        const ranked = [...directionHits]
          .sort((a, b) => b[1].size - a[1].size)
          .map(([turn]) => turn);
        return [...new Set([...ranked, 0, 1, -1, 2] as (0 | 1 | -1 | 2)[])];
      };
      const verifiedSingle = () =>
        hits.size === 1 &&
        blocked.size === 0 &&
        [...hits.keys()].every((id) => {
          const game = GAMES.find((g) => g.bggId === id);
          if (!game) return false;
          const key = boxTitleKey(game.name);
          // Known families need the full expansion/edition review, even in single-box mode.
          return (
            key.length >= 7 &&
            !game.expansions?.length &&
            !GAMES.some((g) => g.bggId !== id && boxTitleKey(g.name).startsWith(key + " ")) &&
            (exactViews.get(id)?.size ?? 0) >= 2
          );
        });
      if (depth === "single" || (depth === "auto" && hits.size <= 1)) {
        stage = "Focused title";
        for (const turn of turns()) {
          readingTurn = turn;
          const upright = turn === 0 ? photo : rotateScanPhoto(photo, turn);
          try {
            for (const crop of focusedTitleRegions(upright))
              await recognize(crop, false, PSM.SINGLE_BLOCK);
          } finally {
            if (upright !== photo) upright.width = upright.height = 0;
          }
          if (depth === "single" && verifiedSingle()) {
            // Check full image again as a coherent text block before shortening the scan.
            stage = "Edition context";
            const upright = turn === 0 ? photo : rotateScanPhoto(photo, turn);
            try {
              const view = fullScanView(upright);
              try {
                await recognize(view, false, PSM.SINGLE_BLOCK);
              } finally {
                if (view !== upright) view.width = view.height = 0;
              }
            } finally {
              if (upright !== photo) upright.width = upright.height = 0;
            }
            if (verifiedSingle()) return [...hits.values()];
            stage = "Focused title";
          }
        }
      }
      if (depth === "deep" || (depth === "auto" && hits.size === 0)) {
        for (const view of contrastViews(["compactRed"])) await recognize(view);
        for (const view of titleViews()) await recognize(view);
      }
      if (depth !== "single") {
        // Whole-width strips preserve long spines that grid crops can cut in half.
        stage = "Shelf spines";
        for (const turn of turns().slice(0, 2)) {
          readingTurn = turn;
          const upright = turn === 0 ? photo : rotateScanPhoto(photo, turn);
          try {
            for (const crop of spineRegions(upright)) await recognize(crop, false, PSM.SPARSE_TEXT);
          } finally {
            if (upright !== photo) upright.width = upright.height = 0;
          }
        }
      }
      {
        // Limit extra mobile OCR work to the two orientations with the most catalog evidence.
        stage = "Shelf region";
        const directions = turns().slice(0, 2);
        for (const turn of directions) {
          readingTurn = turn;
          const upright = turn === 0 ? photo : rotateScanPhoto(photo, turn);
          try {
            for (const region of shelfRegions(upright)) await recognize(region);
          } finally {
            if (upright !== photo) upright.width = upright.height = 0;
          }
        }
      }
      {
        stage = "Diagonal";
        readingTurn = 0;
        const diagonal = diagonalScanPhoto(photo);
        try {
          await recognize(diagonal, true);
          for (const turn of [1, -1, 2] as const) {
            readingTurn = turn;
            for (const view of temporary(rotateScanPhoto(diagonal, turn)))
              await recognize(view, true);
          }
        } finally {
          diagonal.width = diagonal.height = 0;
        }
      }
      const modes =
        depth === "deep" || depth === "single" || depth === "auto" || hits.size === 0
          ? (["redInk", "red", "detail", "warm", "green"] as const)
          : (["detail", "redInk"] as const);
      for (const view of contrastViews(modes)) await recognize(view);
      return [...hits.values()];
    },
  };
}
