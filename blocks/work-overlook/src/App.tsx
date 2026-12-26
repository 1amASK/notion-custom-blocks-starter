import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import type { NotionPage } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useEffect, useMemo, useState } from "react"
import { checked, dateStart, get, numberValue, selectName, text } from "../../../shared/props"
import { Chip, Section, Skeleton, SourceNotice, openRow, useSourceState } from "../../../shared/ui"

const checklist = NotionDataSource.fromKey("checklist")
const allRows = checklist.createQuery({
  sorts: [
    { key: "date", direction: "ascending" },
    { key: "order", direction: "ascending" },
  ],
})

type Item = {
  id: string
  page: NotionPage
  title: string
  date: string | null
  when: string
  done: boolean
  doesntApply: boolean
  kind: string | null
  group: string | null
  order: number
}

type Patch = { done?: boolean; doesntApply?: boolean }
type Filter = "open" | "all" | "done"

function todayISO(): string {
  const d = new Date()
  const p = (n: number) => String(n).padStart(2, "0")
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`
}

function fmtDate(iso: string, today: string): string {
  const [y, m, d] = iso.split("-").map(Number)
  const dt = new Date(y, m - 1, d)
  const label = dt.toLocaleDateString(undefined, { weekday: "short", month: "short", day: "numeric" })
  if (iso === today) return `Today · ${label}`
  const t = new Date(today + "T00:00:00")
  const diff = Math.round((dt.getTime() - t.getTime()) / 86400000)
  if (diff === 1) return `Tomorrow · ${label}`
  if (diff === -1) return `Yesterday · ${label}`
  return y !== t.getFullYear() ? `${label}, ${y}` : label
}

function CheckIcon() {
  return (
    <svg viewBox="0 0 16 16" fill="none" aria-hidden="true">
      <path d="M3.5 8.5l3 3 6-6.5" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  )
}

export function App() {
  const source = useSourceState("checklist")
  const snap = useQuerySubscription(allRows, { limit: 999 })
  const [filter, setFilter] = useState<Filter>("open")
  const [group, setGroup] = useState<string | null>(null)
  const [collapsed, setCollapsed] = useState<Record<string, boolean>>({})
  const [pending, setPending] = useState<Record<string, Patch>>({})
  const [error, setError] = useState<string | null>(null)
  const [today, setToday] = useState(todayISO)

  // Keep "today" correct if the block stays open past midnight.
  useEffect(() => {
    const t = setInterval(() => setToday(todayISO()), 60_000)
    return () => clearInterval(t)
  }, [])

  // Items marked "Doesn't apply" are removed from the dashboard entirely.
  const items = useMemo<Item[]>(() => {
    return snap.items
      .map(({ page, data }): Item => {
        const id = page.target.pageId
        const p = pending[id] ?? {}
        return {
          id,
          page,
          title: text(get(data, "item")) || "Untitled",
          date: dateStart(get(data, "date")),
          when: text(get(data, "when")),
          done: p.done ?? checked(get(data, "done")),
          doesntApply: p.doesntApply ?? checked(get(data, "doesntApply")),
          kind: selectName(get(data, "kind")),
          group: selectName(get(data, "filterGroup")),
          order: numberValue(get(data, "order")) ?? Number.MAX_SAFE_INTEGER,
        }
      })
      .filter(i => !i.doesntApply)
  }, [snap.items, pending])

  const groupsPresent = useMemo(() => {
    const s = new Set<string>()
    for (const i of items) if (i.group) s.add(i.group)
    return [...s]
  }, [items])

  const scoped = useMemo(() => (group ? items.filter(i => i.group === group) : items), [items, group])

  const stats = useMemo(() => {
    const open = scoped.filter(i => !i.done)
    return {
      openToday: open.filter(i => i.date === today).length,
      overdue: open.filter(i => i.date !== null && i.date < today).length,
      upcoming: open.filter(i => i.date === null || i.date > today).length,
      done: scoped.filter(i => i.done).length,
      total: scoped.length,
    }
  }, [scoped, today])

  const visible = useMemo(() => {
    if (filter === "open") return scoped.filter(i => !i.done)
    if (filter === "done") return scoped.filter(i => i.done)
    return scoped
  }, [scoped, filter])

  type GroupT = { key: string; label: string; date: string | null; items: Item[] }
  const sections = useMemo<GroupT[]>(() => {
    const map = new Map<string, GroupT>()
    for (const i of visible) {
      const key = i.date ?? "nodate"
      let g = map.get(key)
      if (!g) {
        g = { key, label: i.date ? fmtDate(i.date, today) : "No set date", date: i.date, items: [] }
        map.set(key, g)
      }
      g.items.push(i)
    }
    const list = [...map.values()]
    for (const g of list) g.items.sort((a, b) => a.order - b.order || a.title.localeCompare(b.title))
    list.sort((a, b) => {
      if (a.date === null) return -1
      if (b.date === null) return 1
      return a.date.localeCompare(b.date)
    })
    return list
  }, [visible, today])

  function defaultOpen(g: GroupT): boolean {
    if (g.date === null) return true
    if (g.date >= today) return true
    // Past days: stay open only while something is still open.
    return g.items.some(i => !i.done)
  }

  async function update(item: Item, patch: Patch) {
    setError(null)
    setPending(p => ({ ...p, [item.id]: { ...(p[item.id] ?? {}), ...patch } }))
    const props: Record<string, { type: "checkbox"; checkbox: boolean }> = {}
    if (patch.done !== undefined) props.done = { type: "checkbox", checkbox: patch.done }
    if (patch.doesntApply !== undefined) props.doesntApply = { type: "checkbox", checkbox: patch.doesntApply }
    const res = await item.page.updateByKey({ properties: props, dataSource: checklist })
    if (res.status === "error") setError(`Couldn't save: ${res.error.message}`)
    // Drop the optimistic value; the live query delivers the saved state.
    setPending(p => {
      const n = { ...p }
      delete n[item.id]
      return n
    })
  }

  const loading = snap.status === "loading" && snap.items.length === 0
  const pct = stats.total ? Math.round((stats.done / stats.total) * 100) : 0
  const attention = stats.openToday + stats.overdue
  const allOpen = collapsed["__all"]

  return (
    <div className="app">
      <SourceNotice state={source} label="Checklist" />

      <header className="hero">
        <div className="eyebrow">Checklist</div>
        <h1>
          {attention === 0
            ? "All caught up for today"
            : `${attention} open ${attention === 1 ? "item" : "items"} ${attention === 1 ? "needs" : "need"} attention`}
        </h1>
        <p className="hero-sub">
          {new Date(today + "T00:00:00").toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
          {stats.overdue > 0 && (
            <>
              {" · "}
              <span style={{ color: "var(--tone-red)" }}>{stats.overdue} overdue</span>
            </>
          )}
        </p>
        <div className="stats">
          <button
            type="button"
            className={`stat ${stats.overdue > 0 ? "tone-red" : stats.openToday > 0 ? "tone-amber" : "tone-green"} ${filter === "open" ? "is-active" : ""}`}
            onClick={() => setFilter("open")}
          >
            <span className="stat-value">{stats.openToday}</span>
            <span className="stat-label">Open today</span>
          </button>
          <button type="button" className="stat" onClick={() => setFilter("open")}>
            <span className="stat-value">{stats.upcoming}</span>
            <span className="stat-label">Upcoming</span>
          </button>
          <button
            type="button"
            className={`stat tone-green ${filter === "done" ? "is-active" : ""}`}
            onClick={() => setFilter(filter === "done" ? "open" : "done")}
          >
            <span className="stat-value">{stats.done}</span>
            <span className="stat-label">Done</span>
          </button>
        </div>
        <div className="progress" aria-label={`${pct}% done`}>
          <span style={{ width: `${pct}%` }} />
        </div>
      </header>

      <div className="toolbar">
        <div className="tabs" role="tablist" aria-label="Show">
          {(["open", "all", "done"] as Filter[]).map(f => (
            <button
              key={f}
              type="button"
              role="tab"
              aria-selected={filter === f}
              className={`tab ${filter === f ? "is-active" : ""}`}
              onClick={() => setFilter(f)}
            >
              {f === "open" ? "Open" : f === "all" ? "All" : "Done"}
            </button>
          ))}
        </div>
        {groupsPresent.length > 1 && (
          <div className="chips" aria-label="Filter group">
            <Chip active={group === null} onClick={() => setGroup(null)}>
              All groups
            </Chip>
            {groupsPresent.map(g => (
              <Chip key={g} active={group === g} onClick={() => setGroup(group === g ? null : g)}>
                {g}
              </Chip>
            ))}
          </div>
        )}
      </div>

      {error && (
        <div className="notice error" role="alert">
          {error}
        </div>
      )}
      {snap.status === "error" && (
        <div className="notice error" role="alert">
          {snap.error.message}
        </div>
      )}
      {snap.hasMore && <div className="notice">Only the first rows are shown.</div>}

      {loading ? (
        <Skeleton />
      ) : sections.length === 0 ? (
        <div className="empty">{filter === "done" ? "Nothing marked done yet." : "Nothing open here. Nice work."}</div>
      ) : (
        <div className="stack">
          {sections.length > 1 && (
            <div className="collapse-all">
              <button
                type="button"
                className="link-btn"
                onClick={() => {
                  const collapse = !allOpen
                  const next: Record<string, boolean> = { __all: collapse }
                  // collapsed[key] === true means closed; false means open.
                  for (const g of sections) next[g.key] = collapse ? true : false
                  setCollapsed(next)
                }}
              >
                {allOpen ? "Expand all" : "Collapse all"}
              </button>
            </div>
          )}
          {sections.map(g => {
            const open = collapsed[g.key] === undefined ? defaultOpen(g) : !collapsed[g.key]
            const openCount = g.items.filter(i => !i.done).length
            const past = g.date !== null && g.date < today
            const tone = past && openCount > 0 ? "red" : g.date === today && openCount > 0 ? "amber" : "neutral"
            return (
              <Section
                key={g.key}
                title={g.label}
                tone={tone}
                meta={openCount > 0 ? `${openCount} open · ${g.items.length - openCount} done` : `${g.items.length} done`}
                open={open}
                onToggle={() => setCollapsed(c => ({ ...c, [g.key]: open }))}
              >
                {g.items.map(item => (
                  <Row key={item.id} item={item} onUpdate={update} />
                ))}
              </Section>
            )
          })}
        </div>
      )}
    </div>
  )
}

function Row({ item, onUpdate }: { item: Item; onUpdate: (i: Item, p: Patch) => Promise<void> }) {
  const [menu, setMenu] = useState(false)
  return (
    <article className={`card ${item.done ? "is-done" : ""}`}>
      <button
        type="button"
        className={`check ${item.done ? "is-on" : ""}`}
        aria-pressed={item.done}
        aria-label={item.done ? "Mark not done" : "Mark done"}
        onClick={() => void onUpdate(item, { done: !item.done })}
      >
        <CheckIcon />
      </button>
      <div className="card-main">
        <div className="card-title" onClick={() => void openRow(item.page)}>
          {item.title}
        </div>
        <div className="meta-row">
          {item.when && <span className="when">{item.when}</span>}
          {item.kind && <span className="pill">{item.kind}</span>}
          {item.group && <span className="pill">{item.group}</span>}
        </div>
        {menu && (
          <div className="mini-menu">
            <button
              type="button"
              className="btn small"
              onClick={() => {
                setMenu(false)
                void onUpdate(item, { doesntApply: true })
              }}
            >
              Doesn't apply
            </button>
            <button
              type="button"
              className="btn small"
              onClick={() => {
                setMenu(false)
                void openRow(item.page)
              }}
            >
              Open in Notion
            </button>
          </div>
        )}
      </div>
      <button type="button" className="icon-btn" aria-label="More actions" aria-expanded={menu} onClick={() => setMenu(m => !m)}>
        ⋯
      </button>
    </article>
  )
}
