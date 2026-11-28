import { createWorker, OEM, PSM } from "tesseract.js";
import {
  diagonalScanPhoto,
  fullScanView,
  enhancedScanPhoto,
  rotateScanPhoto,
  scanTitleBand,
  shelfRegions,
} from "./scan-photo";
import { GAMES } from "./catalog";
import { boxTitleKey, conflictingBaseTitles, findBoxTitles } from "./box-titles";
import type { ScanHit } from "./scan";
import { abortableRecognition } from "./scan-lifecycle";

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
  return {
    close,
    async read(
      photo: HTMLCanvasElement,
      onHit?: (hit: ScanHit) => void,
      onPass?: (stage: string, text: string, titles: string[]) => void,
      onConflict?: (id: string) => void,
    ): Promise<ScanHit[]> {
      const hits = new Map<string, ScanHit>();
      const blocked = new Set<string>();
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
      async function recognize(view: HTMLCanvasElement, deskew = false) {
        signal.throwIfAborted();
        // A terminated OCR worker may leave its outstanding job promise unsettled.
        // Race abort explicitly so temporary canvases unwind via their finally blocks.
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
      // Read every orientation before spending time on secondary crops.
      for (const view of fullViews()) await recognize(view);
      for (const view of contrastViews(["compactRed"])) await recognize(view);
      for (const view of titleViews()) await recognize(view);
      {
        // Limit extra mobile OCR work to the two orientations with the most catalog evidence.
        stage = "Shelf region";
        const directions = [...directionHits].sort((a, b) => b[1].size - a[1].size).slice(0, 2);
        for (const turn of [0, 1] as const) {
          if (directions.length < 2 && !directions.some(([seen]) => seen === turn))
            directions.push([turn, new Set<string>()]);
        }
        for (const [turn] of directions) {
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
      for (const view of contrastViews(["redInk", "red", "detail", "warm", "green"]))
        await recognize(view);
      return [...hits.values()];
    },
  };
}
