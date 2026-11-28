// Older boxes can carry a different name for the same base game.
export function boxTitleKey(title: string) {
  const key = title
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
  return /^(the )?settlers of catan$/.test(key) ? "catan" : key;
}

// Text on a patterned spine can gain a stray letter or lose part of a glyph.
function titleDistance(a: string, b: string) {
  let previous = Array.from({ length: b.length + 1 }, (_, index) => index);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(
        row[j - 1] + 1,
        previous[j] + 1,
        previous[j - 1] + Number(a[i - 1] !== b[j - 1]),
      );
    }
    previous = row;
  }
  return previous[b.length];
}

// An explicit edition/expansion label can invalidate an isolated base-title crop.
// Only nearby, explicit signals are used. This is deliberately conservative:
// a shelf containing both a base and its expansion may require manual confirmation.
export type BoxTitleIdentity = { name: string; expansions?: readonly { name: string }[] };
export function conflictingBaseTitles(
  text: string,
  catalog: readonly BoxTitleIdentity[] = [],
): string[] {
  const key = boxTitleKey(text).replace(/\b(?:cat an|c atan|c4tan|cat4n)\b/g, "catan");
  const blocked = new Set<string>();
  if (
    /\bcatan\b.{0,45}\b(?:junior|seafarers|expansion|extension|knights|starfarers|explorers|traders|duel|5 6 player)\b/.test(
      key,
    )
  )
    blocked.add("catan");
  const lines = text
    .split(/[\n|]+/)
    .map(boxTitleKey)
    .filter(Boolean);
  const catalogTitles = catalog.map((g) => boxTitleKey(g.name));
  for (const game of catalog) {
    const title = boxTitleKey(game.name);
    if (title.length < 4) continue;
    const subtitles = [
      ...(game.expansions ?? []).map((e) => boxTitleKey(e.name)),
      ...catalogTitles
        .filter((key) => key.startsWith(title + " "))
        .map((key) => key.slice(title.length + 1)),
    ].filter(Boolean);
    for (let i = 0; i < lines.length; i++) {
      const line = lines[i];
      const position = (" " + line + " ").indexOf(" " + title + " ");
      if (position < 0) continue;
      const suffix = line.slice(position + title.length).trim();
      const next = lines[i + 1] ?? "";
      const edition =
        /^(?:the )?(?:[a-z0-9]+ ){0,4}(?:expansion|extension|mini expansion|expansion pack|standalone expansion|junior|deluxe edition|collector s edition|anniversary edition)(?: |$)/;
      if (
        (suffix && edition.test(suffix)) ||
        (!suffix && edition.test(next)) ||
        subtitles.some(
          (sub) => suffix === sub || suffix.startsWith(sub + " ") || (!suffix && next === sub),
        )
      )
        blocked.add(title);
    }
  }
  return [...blocked];
}

// OCR often reads the designer, title and subtitle as a single line.
export function findBoxTitles<T extends BoxTitleIdentity>(
  text: string,
  catalog: readonly T[],
): T[] {
  const lines = text
    .split(/[\n|]+/)
    .map(boxTitleKey)
    .filter(Boolean);
  const candidates = catalog
    .map((game) => ({ game, key: boxTitleKey(game.name) }))
    .sort((a, b) => b.key.length - a.key.length);
  const found = new Set<T>();
  function match(line: string) {
    let rest = " " + line.replace(/\b(?:cat an|c atan|c4tan|cat4n)\b/g, "catan") + " ";
    // Decorative lettering sometimes inserts spaces between glyphs. Require an
    // exact, distinctive whole-title match after removing spaces, never a substring.
    const compact = line.replace(/ /g, "");
    if (compact.length >= 7 && line.includes(" ")) {
      const splitMatches = candidates.filter(
        ({ key }) => /^[a-z]{7,}$/.test(key) && key === compact,
      );
      if (splitMatches.length === 1) found.add(splitMatches[0].game);
    }
    // Restrict approximate matches to a whole, distinctive word and a unique
    // catalog candidate. Short labels and edition subtitles still require exact evidence.
    if (line.length >= 7 && !candidates.some(({ key }) => key === line)) {
      const words = line.split(" ");
      const possible = candidates.filter(({ key }) => {
        if (Math.abs(key.length - line.length) > 2) return false;
        if (/^[a-z]{7,}$/.test(key) && words.length === 1 && key.slice(0, 3) === line.slice(0, 3)) {
          // A box border sometimes adds a final stroke to an otherwise legible word.
          const token =
            line.length === key.length + 1 && /[ijl]$/.test(line) ? line.slice(0, -1) : line;
          const distance = titleDistance(key, token);
          // Two OCR errors only for long distinctive full words with both anchors intact.
          return (
            distance <= 1 ||
            (key.length >= 10 && distance === 2 && key.slice(-3) === token.slice(-3))
          );
        }
        if (key.length < 12 || words.length < 2) return false;
        const tokens = key.split(" ");
        if (
          tokens.length !== words.length ||
          !tokens.some((t, i) => t.length >= 4 && t === words[i])
        )
          return false;
        const normalized = words
          .map((word, i) =>
            /^\d+$/.test(word) && /^[a-z]+$/.test(tokens[i])
              ? word.replace(/1/g, "t").replace(/[09]/g, "o")
              : word,
          )
          .join(" ");
        return titleDistance(normalized, key) <= 2;
      });
      if (possible.length === 1) found.add(possible[0].game);
    }
    for (const { key, game } of candidates) {
      const phrase = " " + key + " ";
      if (!rest.includes(phrase)) continue;
      // Very short names and ordinary words need a line of their own.
      if (
        (key.length <= 3 || /^(bank|root|heat|hive|scout|coup|clue|life|the mind)$/.test(key)) &&
        line !== key
      )
        continue;
      if (
        key === "catan" &&
        /\b(junior|seafarers|expansion|extension|knights|starfarers|explorers|traders|duel|5 6 player)\b/.test(
          line,
        )
      )
        continue;
      if (/\b(expansion|extension)\b/.test(line) && line !== key) continue;
      found.add(game);
      rest = rest.replace(phrase, " ");
    }
  }
  for (let i = 0; i < lines.length; i++) {
    // Older Catan boxes put SETTLERS directly above the outlined CATAN lettering.
    const line = lines[i];
    if (
      /^(the )?settlers( of)?$/.test(lines[i - 1] ?? "") &&
      /^cata[a-z]{0,2}$/.test(line) &&
      titleDistance(line, "catan") <= 1
    ) {
      match("catan " + (lines[i + 1] ?? ""));
    }
    match(line);
    if (i && lines[i - 1].length + lines[i].length <= 85) {
      // Only join when the break actually splits a catalog title.
      const combined = lines[i - 1] + " " + lines[i];
      for (const { key, game } of candidates) {
        if (key.includes(" ") && combined === key) found.add(game);
      }
    }
  }
  const blocked = new Set(conflictingBaseTitles(text, catalog));
  return [...found].filter((game) => !blocked.has(boxTitleKey(game.name)));
}
