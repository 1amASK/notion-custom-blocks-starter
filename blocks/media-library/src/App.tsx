import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import type { NotionPage, NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useMemo, useState } from "react"
import { get, multiNames, richTextWrite, selectName, text } from "../../../shared/props"
import { Chip, Section, Skeleton, SourceNotice, openRow, useSourceState } from "../../../shared/ui"
import { behindLabel, bumpPlace, comparePlaces, unitLabel } from "./place"

const media = NotionDataSource.fromKey("media")
const allRows = media.createQuery({ sorts: [{ key: "name", direction: "ascending" }] })

const STATUSES = ["Continue", "Next", "Later", "Check", "Completed", "Dropped"] as const
type Status = (typeof STATUSES)[number]
type Tab = "focus" | "Continue" | "Next" | "all"

type Entry = {
  id: string
  page: NotionPage
  name: string
  types: string[]
  status: string | null
  mediaStatus: string | null
  myPlace: string
  mediaPlace: string
  tags: string[]
  note: string
  rating: string | null
}

export function App() {
  const source = useSourceState("media")
  const snap = useQuerySubscription(allRows, { limit: 999 })
  const [tab, setTab] = useState<Tab>("focus")
  const [typeFilter, setTypeFilter] = useState<string | null>(null)
  const [tagFilter, setTagFilter] = useState<string | null>(null)
  const [search, setSearch] = useState("")
  const [showFilters, setShowFilters] = useState(false)
  const [showRest, setShowRest] = useState(false)
  const [pending, setPending] = useState<Record<string, Partial<Entry>>>({})
  const [error, setError] = useState<string | null>(null)
  const [toast, setToast] = useState<string | null>(null)

  const entries = useMemo<Entry[]>(() => {
    return snap.items.map(({ page, data }) => {
      const id = page.target.pageId
      const base: Entry = {
        id,
        page,
        name: text(get(data, "name")) || "Untitled",
        types: multiNames(get(data, "mediaType")),
        status: selectName(get(data, "myStatus")),
        mediaStatus: selectName(get(data, "mediaStatus")),
        myPlace: text(get(data, "myPlace")),
        mediaPlace: text(get(data, "mediaPlace")),
        tags: multiNames(get(data, "tags")),
        note: text(get(data, "note")),
        rating: selectName(get(data, "rating")),
      }
      return { ...base, ...(pending[id] ?? {}) }
    })
  }, [snap.items, pending])

  const counts = useMemo(() => {
    const c: Record<string, number> = {}
    for (const e of entries) if (e.status) c[e.status] = (c[e.status] ?? 0) + 1
    return c
  }, [entries])

  const focus = useMemo(() => entries.filter(e => e.status === "Continue" || e.status === "Next"), [entries])
  const behindCount = useMemo(
    () => focus.filter(e => comparePlaces(e.myPlace, e.mediaPlace).state === "behind").length,
    [focus],
  )

  const inTab = useMemo(() => {
    switch (tab) {
      case "focus": return focus
      case "Continue": return entries.filter(e => e.status === "Continue")
      case "Next": return entries.filter(e => e.status === "Next")
      case "all": return entries
    }
  }, [tab, focus, entries])

  const typesPresent = useMemo(() => [...new Set(inTab.flatMap(e => e.types))].sort(), [inTab])
  const tagsPresent = useMemo(() => {
    const c = new Map<string, number>()
    for (const e of inTab) for (const t of e.tags) c.set(t, (c.get(t) ?? 0) + 1)
    return [...c.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0])).map(([t]) => t)
  }, [inTab])

  const shown = useMemo(() => {
    const q = search.trim().toLowerCase()
    return inTab.filter(e =>
      (!typeFilter || e.types.includes(typeFilter)) &&
      (!tagFilter || e.tags.includes(tagFilter)) &&
      (!q || e.name.toLowerCase().includes(q)),
    )
  }, [inTab, typeFilter, tagFilter, search])

  const continueList = shown.filter(e => e.status === "Continue")
  const nextList = shown.filter(e => e.status === "Next")
  const restList = shown.filter(e => e.status !== "Continue" && e.status !== "Next")

  function flash(msg: string) {
    setToast(msg)
    setTimeout(() => setToast(t => (t === msg ? null : t)), 2200)
  }

  async function write(e: Entry, optimistic: Partial<Entry>, props: NotionPagePropertyWrites, okMsg?: string) {
    setError(null)
    setPending(p => ({ ...p, [e.id]: { ...(p[e.id] ?? {}), ...optimistic } }))
    const res = await e.page.updateByKey({ properties: props, dataSource: media })
    if (res.status === "error") setError(`Couldn't save "${e.name}": ${res.error.message}`)
    else if (okMsg) flash(okMsg)
    setPending(p => {
      const n = { ...p }
      delete n[e.id]
      return n
    })
  }

  const setStatus = (e: Entry, s: Status) =>
    write(e, { status: s }, { myStatus: { type: "status", status: { name: s } } }, `Moved to ${s}`)

  const setPlace = (e: Entry, v: string) =>
    write(e, { myPlace: v }, { myPlace: richTextWrite(v) })

  const loading = snap.status === "loading" && snap.items.length === 0
  const activeFilters = (typeFilter ? 1 : 0) + (tagFilter ? 1 : 0) + (search.trim() ? 1 : 0)

  const card = (e: Entry) => (
    <MediaCard key={e.id} entry={e} onStatus={setStatus} onPlace={setPlace} onTag={t => { setTagFilter(t); setShowFilters(true) }} />
  )

  return (
    <div className="app">
      <SourceNotice state={source} label="Media Library" />

      <header className="hero">
        <div className="eyebrow">Media Library</div>
        <h1>Continue &amp; Next</h1>
        <p className="hero-sub">
          {focus.length === 0
            ? "Nothing marked Continue or Next right now."
            : `${counts.Continue ?? 0} in progress · ${counts.Next ?? 0} up next`}
          {behindCount > 0 && <> · <span style={{ color: "var(--tone-amber)" }}>{behindCount} behind</span></>}
        </p>
        <div className="stats">
          <button type="button" className={`stat ${tab === "Continue" ? "is-active" : ""}`} onClick={() => setTab("Continue")}>
            <span className="stat-value">{counts.Continue ?? 0}</span>
            <span className="stat-label">Continue</span>
          </button>
          <button type="button" className={`stat ${tab === "Next" ? "is-active" : ""}`} onClick={() => setTab("Next")}>
            <span className="stat-value">{counts.Next ?? 0}</span>
            <span className="stat-label">Next</span>
          </button>
          <button type="button" className={`stat ${behindCount > 0 ? "tone-amber" : "tone-green"}`} onClick={() => setTab("focus")}>
            <span className="stat-value">{behindCount}</span>
            <span className="stat-label">Behind</span>
          </button>
        </div>
      </header>

      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="Show">
          {([
            ["focus", "Continue & Next", focus.length],
            ["Continue", "Continue", counts.Continue ?? 0],
            ["Next", "Next", counts.Next ?? 0],
            ["all", "All", entries.length],
          ] as [Tab, string, number][]).map(([k, label, n]) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={`tab ${tab === k ? "is-active" : ""}`} onClick={() => setTab(k)}>
              {label}
              <span className="chip-count">{n}</span>
            </button>
          ))}
        </div>
        <div className="chips">
          <Chip active={showFilters || activeFilters > 0} onClick={() => setShowFilters(s => !s)}>
            Filters{activeFilters > 0 ? ` · ${activeFilters}` : ""}
          </Chip>
          {typeFilter && <Chip active onClick={() => setTypeFilter(null)}>{typeFilter} ✕</Chip>}
          {tagFilter && <Chip active onClick={() => setTagFilter(null)}>{tagFilter} ✕</Chip>}
        </div>
        {showFilters && (
          <div className="filter-panel">
            <input className="search" type="search" placeholder="Search titles" value={search} onChange={ev => setSearch(ev.target.value)} />
            {typesPresent.length > 0 && (
              <>
                <div className="filter-label">Media type</div>
                <div className="chips">
                  {typesPresent.map(t => (
                    <Chip key={t} active={typeFilter === t} onClick={() => setTypeFilter(typeFilter === t ? null : t)}>{t}</Chip>
                  ))}
                </div>
              </>
            )}
            {tagsPresent.length > 0 && (
              <>
                <div className="filter-label">Tags</div>
                <div className="chips">
                  {tagsPresent.slice(0, 30).map(t => (
                    <Chip key={t} active={tagFilter === t} onClick={() => setTagFilter(tagFilter === t ? null : t)}>{t}</Chip>
                  ))}
                </div>
              </>
            )}
            {activeFilters > 0 && (
              <div>
                <button type="button" className="btn small" onClick={() => { setTypeFilter(null); setTagFilter(null); setSearch("") }}>Clear filters</button>
              </div>
            )}
          </div>
        )}
      </div>

      {error && <div className="notice error" role="alert">{error}</div>}
      {snap.status === "error" && <div className="notice error" role="alert">{snap.error.message}</div>}
      {snap.hasMore && <div className="notice">Only the first rows are shown; narrow with filters.</div>}

      {loading ? (
        <Skeleton />
      ) : shown.length === 0 ? (
        <div className="empty">No titles match here.</div>
      ) : tab === "all" ? (
        <div className="stack">
          {continueList.length > 0 && (
            <Section title="Continue" meta={continueList.length} open onToggle={() => {}}>{continueList.map(card)}</Section>
          )}
          {nextList.length > 0 && (
            <Section title="Next" meta={nextList.length} open onToggle={() => {}}>{nextList.map(card)}</Section>
          )}
          {restList.length > 0 && (
            <Section title="Everything else" meta={restList.length} open={showRest} onToggle={() => setShowRest(s => !s)}>
              {restList.map(card)}
            </Section>
          )}
        </div>
      ) : tab === "focus" ? (
        <div className="stack">
          {continueList.length > 0 && (
            <>
              <div className="list-head"><h2>Continue</h2><span className="section-meta">{continueList.length}</span></div>
              {continueList.map(card)}
            </>
          )}
          {nextList.length > 0 && (
            <>
              <div className="list-head" style={{ marginTop: 6 }}><h2>Next</h2><span className="section-meta">{nextList.length}</span></div>
              {nextList.map(card)}
            </>
          )}
        </div>
      ) : (
        <div className="stack">{shown.map(card)}</div>
      )}

      {toast && <div className="toast" role="status">{toast}</div>}
    </div>
  )
}

function MediaCard({
  entry: e,
  onStatus,
  onPlace,
  onTag,
}: {
  entry: Entry
  onStatus: (e: Entry, s: Status) => Promise<void>
  onPlace: (e: Entry, v: string) => Promise<void>
  onTag: (t: string) => void
}) {
  const [picking, setPicking] = useState(false)
  const [editing, setEditing] = useState(false)
  const [draft, setDraft] = useState(e.myPlace)
  const cmp = comparePlaces(e.myPlace, e.mediaPlace)
  const bump = bumpPlace(e.myPlace)
  const canBump = !!bump && bump.next !== ""
  const bumpUnit = bump ? unitLabel(bump.unit) : ""

  const statusTone = e.status === "Continue" ? "tone-green" : e.status === "Next" ? "" : ""

  return (
    <article className="card">
      <div className="card-main">
        <div className="media-title" onClick={() => void openRow(e.page)}>{e.name}</div>
        <div className="meta-row">
          {e.status && <span className={`pill ${statusTone}`}>{e.status}</span>}
          {e.types.map(t => <span key={t} className="pill">{t}</span>)}
          {e.mediaStatus && e.mediaStatus !== "Published" && <span className="pill">{e.mediaStatus}</span>}
          {cmp.state === "behind" && <span className="pill tone-amber">{behindLabel(cmp)}</span>}
          {cmp.state === "caught_up" && <span className="pill tone-green">Caught up</span>}
        </div>

        <div className="places">
          <div className="place">
            <span className="place-label">My place</span>
            {editing ? (
              <div className="place-edit">
                <input value={draft} onChange={ev => setDraft(ev.target.value)} aria-label="My place" autoFocus />
                <button type="button" className="btn small" onClick={() => { setEditing(false); if (draft !== e.myPlace) void onPlace(e, draft.trim()) }}>Save</button>
              </div>
            ) : (
              <span className={`place-value ${e.myPlace ? "" : "is-empty"}`} onClick={() => { setDraft(e.myPlace); setEditing(true) }}>
                {e.myPlace || "Not started"}
              </span>
            )}
          </div>
          <span className="place-arrow" aria-hidden="true">→</span>
          <div className="place">
            <span className="place-label">Latest</span>
            <span className={`place-value ${e.mediaPlace ? "" : "is-empty"}`}>{e.mediaPlace || "Unknown"}</span>
          </div>
        </div>

        {e.tags.length > 0 && (
          <div className="tags">
            {e.tags.map(t => (
              <button key={t} type="button" className="tag" style={{ background: "transparent", cursor: "pointer" }} onClick={() => onTag(t)}>{t}</button>
            ))}
          </div>
        )}
        {e.note && <div className="note">{e.note}</div>}

        <div className="actions">
          {canBump && bump && (
            <button type="button" className="btn small primary" onClick={() => void onPlace(e, bump.next)} title={`Set My Place to ${bump.next}`}>
              +1{bumpUnit ? ` ${bumpUnit}` : ""}
            </button>
          )}
          <button type="button" className="btn small" onClick={() => { setDraft(e.myPlace); setEditing(v => !v) }}>Edit place</button>
          <button type="button" className="btn small" aria-expanded={picking} onClick={() => setPicking(p => !p)}>Status</button>
        </div>
        {picking && (
          <div className="status-picker">
            {STATUSES.map(s => (
              <Chip key={s} active={e.status === s} onClick={() => { setPicking(false); if (e.status !== s) void onStatus(e, s) }}>{s}</Chip>
            ))}
          </div>
        )}
      </div>
    </article>
  )
}
