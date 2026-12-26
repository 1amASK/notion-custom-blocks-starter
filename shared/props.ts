import type { NotionPageData, NotionPagePropertyValue } from "@notionhq/custom-blocks/pages"

/** Joins a title / rich_text value into plain text. */
export function text(p: NotionPagePropertyValue | null): string {
  if (!p || p.restricted) return ""
  if (p.type === "title") return p.title.map(t => t.plainText ?? "").join("")
  if (p.type === "rich_text") return p.richText.map(t => t.plainText ?? "").join("")
  if (p.type === "formula" || p.type === "rollup") return (p as { formula?: string; rollup?: string }).formula ?? (p as { rollup?: string }).rollup ?? ""
  return ""
}

export function checked(p: NotionPagePropertyValue | null): boolean {
  return !!p && !p.restricted && p.type === "checkbox" && p.checkbox
}

export function selectName(p: NotionPagePropertyValue | null): string | null {
  if (!p || p.restricted) return null
  if (p.type === "select") return p.select?.name ?? null
  if (p.type === "status") return p.status?.name ?? null
  return null
}

export function multiNames(p: NotionPagePropertyValue | null): string[] {
  if (!p || p.restricted || p.type !== "multi_select") return []
  return p.multiSelect.map(o => o.name ?? "").filter(Boolean)
}

export function numberValue(p: NotionPagePropertyValue | null): number | null {
  if (!p || p.restricted || p.type !== "number") return null
  return p.number
}

/** Returns the date start as YYYY-MM-DD (local calendar date as stored), or null. */
export function dateStart(p: NotionPagePropertyValue | null): string | null {
  if (!p || p.restricted || p.type !== "date" || !p.date) return null
  return p.date.start.slice(0, 10)
}

export const get = (d: NotionPageData, key: string) => d.getPropertyByKey(key)

/** Plain-text rich_text write value. */
export const richTextWrite = (s: string) => ({
  type: "rich_text" as const,
  richText: s ? [{ plainText: s }] : [],
})
