/**
 * Helpers for the Media Library's free-text progress fields, e.g.
 *   "C25", "C9.1", "E12", "S2E12", "V7P1C1", "C1|P14", "C39/52",
 *   "E1 | V2C1", "Part 2: ‘The Long Road’", "P88", "Epilogue".
 */

export type PlaceToken = { unit: string; value: number; raw: string }

const UNIT_WORDS: Record<string, string> = {
  part: "P",
  parts: "P",
  chapter: "C",
  chapters: "C",
  ch: "C",
  episode: "E",
  episodes: "E",
  ep: "E",
  volume: "V",
  vol: "V",
  season: "S",
  page: "PG",
  pages: "PG",
}

/** Tokenizes a place string into unit/value pairs, in order. */
export function parsePlace(s: string | null | undefined): PlaceToken[] {
  if (!s) return []
  const out: PlaceToken[] = []
  const re = /([A-Za-z]+)?\s*\.?\s*(\d+(?:\.\d+)?)/g
  let m: RegExpExecArray | null
  while ((m = re.exec(s))) {
    const letters = (m[1] ?? "").toLowerCase()
    let unit = letters ? (UNIT_WORDS[letters] ?? letters.toUpperCase()) : "#"
    // "C1|P14" / "C5 P20": a bare P next to a chapter means page, not part.
    if (unit === "P" && letters === "p" && /(^|\|)\s*c\s*\d/i.test(s)) unit = "PG"
    out.push({ unit, value: Number(m[2]), raw: m[0] })
  }
  return out
}

/** Human label for the unit a +1 bump would advance. */
export function unitLabel(unit: string): string {
  switch (unit) {
    case "C": return "chapter"
    case "E": return "episode"
    case "V": return "volume"
    case "S": return "season"
    case "P": return "part"
    case "PG": return "page"
    default: return ""
  }
}

/**
 * Picks the token that "+1" should advance: the last chapter/episode token,
 * otherwise the last numeric token.
 */
function bumpIndex(tokens: PlaceToken[]): number {
  for (let i = tokens.length - 1; i >= 0; i--) {
    if (tokens[i].unit === "C" || tokens[i].unit === "E") return i
  }
  return tokens.length - 1
}

export type Bump = { next: string; unit: string }

/** Computes the value after advancing progress by one unit, or null if not possible. */
export function bumpPlace(myPlace: string): Bump | null {
  const s = myPlace.trim()
  if (!s || /^n\/?a$/i.test(s)) return { next: "", unit: "" } // signal: unknown, handled by caller
  const tokens = parsePlace(s)
  if (tokens.length === 0) return null
  // "Part 2: ‘Title’" — the title belongs to the part, so +1 would leave a stale title.
  if (/^parts?\s*\d+\s*[:\-–]/i.test(s)) return null
  const idx = bumpIndex(tokens)
  const tok = tokens[idx]
  // Locate the idx-th numeric match in the string and replace it.
  const re = /([A-Za-z]+)?\s*\.?\s*(\d+(?:\.\d+)?)/g
  let m: RegExpExecArray | null
  let i = 0
  while ((m = re.exec(s))) {
    if (i === idx) {
      const numStr = m[2]
      const numStart = m.index + m[0].length - numStr.length
      const decimals = numStr.includes(".") ? numStr.split(".")[1].length : 0
      const nextNum = Math.floor(tok.value) + 1
      const frac = decimals ? numStr.slice(numStr.indexOf(".")) : ""
      const nextStr = frac && Number(frac) !== 0 ? `${nextNum}${frac}` : String(nextNum)
      return { next: s.slice(0, numStart) + nextStr + s.slice(numStart + numStr.length), unit: tok.unit }
    }
    i++
  }
  return null
}

export type Compare = "behind" | "caught_up" | "ahead" | "unknown"

const ORDER = ["S", "V", "P", "C", "E", "PG", "#"]

/**
 * Compares My Place with Media Place. Returns "behind" when the latest
 * available point is ahead of where the user is.
 */
export function comparePlaces(mine: string, media: string): { state: Compare; behindBy?: number; unit?: string } {
  const a = mine.trim()
  const b = media.trim()
  if (!a || !b || /^n\/?a$/i.test(a) || /^n\/?a$/i.test(b)) return { state: "unknown" }
  if (a.toLowerCase() === b.toLowerCase()) return { state: "caught_up" }
  const ta = parsePlace(a)
  const tb = parsePlace(b)
  if (/epilogue/i.test(b) && tb.length === 0) return ta.length ? { state: "behind" } : { state: "unknown" }
  if (ta.length === 0 || tb.length === 0) return { state: "unknown" }

  const units = new Set([...ta.map(t => t.unit), ...tb.map(t => t.unit)])
  const sorted = [...units].sort((x, y) => {
    const ix = ORDER.indexOf(x), iy = ORDER.indexOf(y)
    return (ix < 0 ? 99 : ix) - (iy < 0 ? 99 : iy)
  })
  for (const u of sorted) {
    const va = ta.filter(t => t.unit === u).pop()?.value
    const vb = tb.filter(t => t.unit === u).pop()?.value
    if (va === undefined && vb === undefined) continue
    // A unit present only on the media side (e.g. media "C5|P716" vs mine "C5") — compare if both have it.
    if (va === undefined || vb === undefined) continue
    if (va < vb) return { state: "behind", behindBy: vb - va, unit: u }
    if (va > vb) return { state: "ahead", unit: u }
  }
  // Equal on shared units: if media has a deeper unit mine lacks, treat as behind.
  const lastB = tb[tb.length - 1]
  if (!ta.some(t => t.unit === lastB.unit) && tb.length > ta.length) return { state: "behind" }
  return { state: "caught_up" }
}

export function behindLabel(c: { behindBy?: number; unit?: string }): string {
  // Bare "P" can mean part or page, so don't name the unit.
  if (c.unit === "P") return "Behind"
  if (c.behindBy && c.behindBy > 0 && c.unit) {
    const n = Number.isInteger(c.behindBy) ? c.behindBy : Math.round(c.behindBy * 10) / 10
    const label = unitLabel(c.unit)
    if (label) return `${n} ${label}${n === 1 ? "" : "s"} behind`
  }
  return "Behind"
}
