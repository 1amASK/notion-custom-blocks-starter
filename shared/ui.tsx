import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import type { NotionPage } from "@notionhq/custom-blocks/pages"
import { openPage } from "@notionhq/custom-blocks/navigation"
import { useEffect, useState, type ReactNode } from "react"

/** Watches whether a declared data source key is bound and readable. */
export function useSourceState(key: string): "loading" | "available" | "not_bound" | "unavailable" | "error" {
  const [state, setState] = useState<"loading" | "available" | "not_bound" | "unavailable" | "error">("loading")
  useEffect(() => {
    const src = NotionDataSource.fromKey(key)
    return src.subscribe(s => {
      if (s.status === "error") setState("error")
      else setState(s.type)
    })
  }, [key])
  return state
}

export function SourceNotice({ state, label }: { state: ReturnType<typeof useSourceState>; label: string }) {
  if (state === "available" || state === "loading") return null
  const msg =
    state === "not_bound"
      ? `This block isn't connected to ${label} yet. Open the block's settings → Data access and choose ${label}.`
      : state === "unavailable"
        ? `${label} is connected, but it can't be read right now. Check that you have access to it.`
        : `Couldn't check the connection to ${label}.`
  return (
    <div className="notice" role="alert">
      {msg}
    </div>
  )
}

export function Section({
  title,
  meta,
  open,
  onToggle,
  tone,
  children,
}: {
  title: ReactNode
  meta?: ReactNode
  open: boolean
  onToggle: () => void
  tone?: "red" | "amber" | "green" | "neutral"
  children: ReactNode
}) {
  return (
    <section className={`section tone-${tone ?? "neutral"} ${open ? "is-open" : ""}`}>
      <button type="button" className="section-head" aria-expanded={open} onClick={onToggle}>
        <span className="chev" aria-hidden="true">
          ›
        </span>
        <span className="section-title">{title}</span>
        {meta != null && <span className="section-meta">{meta}</span>}
      </button>
      {open && <div className="section-body">{children}</div>}
    </section>
  )
}

export function Chip({
  active,
  onClick,
  children,
  count,
}: {
  active?: boolean
  onClick: () => void
  children: ReactNode
  count?: number
}) {
  return (
    <button type="button" className={`chip ${active ? "is-active" : ""}`} aria-pressed={!!active} onClick={onClick}>
      {children}
      {count != null && <span className="chip-count">{count}</span>}
    </button>
  )
}

export async function openRow(page: NotionPage) {
  try {
    await openPage(page, { mode: "center_peek" })
  } catch {
    /* ignore navigation failures */
  }
}

export function Skeleton() {
  return (
    <div className="stack" aria-busy="true" aria-label="Loading">
      <div className="skeleton hero-skel" />
      <div className="skeleton row-skel" />
      <div className="skeleton row-skel" />
      <div className="skeleton row-skel" />
    </div>
  )
}
