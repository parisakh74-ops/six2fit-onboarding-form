import bidiFactory from "bidi-js";

/**
 * Right-to-left helpers for the submission PDF.
 *
 * pdfkit shapes Persian correctly (fontkit applies the Arabic joining forms and returns an Arabic run in visual order),
 * but it has no bidi algorithm: a line that mixes Persian with digits or Latin is drawn as one run and comes out in the
 * wrong order. So every line is split here into bidi runs (Unicode Bidirectional Algorithm via bidi-js, RTL paragraph)
 * and the runs are returned in visual order (left to right); the caller draws each run separately.
 */

const bidi = bidiFactory();

/** Persian/Arabic-Indic digits -> ASCII. The brand font (FaNum) draws ASCII digits as Persian digits, and ASCII digits keep
 * their left-to-right order inside a right-to-left line (Persian digit code points would be reversed by the shaper). */
export const asciiDigits = (s: string) =>
  s.replace(/[۰-۹]/g, (d) => String("۰۱۲۳۴۵۶۷۸۹".indexOf(d))).replace(/[٠-٩]/g, (d) => String("٠١٢٣٤٥٦٧٨٩".indexOf(d)));

/** Characters the font cannot draw (emoji, flags, variation selectors, other symbols outside the BMP) are removed. */
export const printable = (s: string) =>
  asciiDigits(s)
    .replace(/[\u{1F000}-\u{1FAFF}\u{2600}-\u{27BF}\u{FE00}-\u{FE0F}\u{200D}\u{E0000}-\u{E007F}]/gu, "")
    .replace(/[\u{10000}-\u{10FFFF}]/gu, "")
    .replace(/[–—―]/g, "-") // the brand font has no en/em dash
    .replace(/[\t\r]/g, " ")
    .replace(/ {2,}/g, " ");

export type VisualRun = { text: string; rtl: boolean };

const ARABIC = /[؀-ۿݐ-ݿࢠ-ࣿﭐ-﷿ﹰ-﻿]/;
const MIRROR: Record<string, string> = { "(": ")", ")": "(", "[": "]", "]": "[", "{": "}", "}": "{", "<": ">", ">": "<", "«": "»", "»": "«" };

/**
 * One line (no line breaks) -> runs in visual order, left to right (Unicode Bidirectional Algorithm, RTL paragraph, rule L2).
 * The `text` of each run is in LOGICAL order.
 */
export function visualRuns(line: string): VisualRun[] {
  if (!line) return [];
  const { levels } = bidi.getEmbeddingLevels(line, "rtl");
  const src = line.split(""); // code units: callers pass `printable()` text, which has no surrogate pairs
  const runs: Array<{ text: string; level: number }> = [];
  for (let i = 0; i < src.length; i++) {
    const ch = src[i] as string;
    const level = levels[i] as number;
    const last = runs[runs.length - 1];
    if (last && last.level === level) last.text += ch;
    else runs.push({ text: ch, level });
  }
  const max = Math.max(...runs.map((r) => r.level));
  const minOdd = Math.min(...runs.map((r) => r.level).filter((l) => l % 2 === 1).concat([max + 1]));
  for (let lvl = max; lvl >= minOdd; lvl--) {
    let i = 0;
    while (i < runs.length) {
      if ((runs[i] as { level: number }).level < lvl) {
        i++;
        continue;
      }
      let j = i;
      while (j < runs.length && (runs[j] as { level: number }).level >= lvl) j++;
      runs.splice(i, j - i, ...runs.slice(i, j).reverse());
      i = j;
    }
  }
  return runs.map((r) => ({ text: r.text, rtl: r.level % 2 === 1 }));
}

/**
 * A line as drawable tokens, left to right: words (to draw) and spaces (to skip by their width). Each word is drawn on its
 * own because pdfkit loses spaces inside a right-to-left string. A word with Arabic letters is passed in logical order (the
 * shaper joins and reverses it); a right-to-left word without Arabic letters (punctuation, brackets) is reversed here,
 * because the shaper would draw it left to right. Brackets in a right-to-left run are mirrored here in both cases.
 */
export function visualTokens(line: string): Array<{ text: string; space: boolean }> {
  const out: Array<{ text: string; space: boolean }> = [];
  for (const run of visualRuns(line)) {
    const parts = run.text.split(/( +)/).filter(Boolean);
    if (run.rtl) parts.reverse();
    for (const p of parts) {
      const space = /^ +$/.test(p);
      // In a right-to-left run brackets are always mirrored (the shaper reverses Arabic glyphs but does not mirror them).
      const mirrored = run.rtl ? [...p].map((c) => MIRROR[c] ?? c).join("") : p;
      const text = run.rtl && !space && !ARABIC.test(p) ? [...mirrored].reverse().join("") : mirrored;
      out.push({ text, space });
    }
  }
  return out;
}
