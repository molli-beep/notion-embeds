import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { openPage } from "@notionhq/custom-blocks/navigation"
import { createPage, type NotionPageData, type NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { useCachedQuery } from "../../../shared/cache"
import { useMemo, useState, type ReactElement } from "react"
import { isoDay, multiOf, nameOf, pageKey, spanOf, textOf, today, writeDate, writeMulti, writeStatusValue, writeTitle } from "../../../shared/lib"
import { addTask, useFlash } from "../../../shared/tasks"

const social = NotionDataSource.fromKey("social")
const email = NotionDataSource.fromKey("email")
const blog = NotionDataSource.fromKey("blog")
type Source = typeof social

const CHANNELS = [
	{ key: "email", label: "Email", logo: "flodesk.png" },
	{ key: "instagram", label: "Instagram", logo: "instagram.svg" },
	{ key: "threads", label: "Threads", logo: "threads.svg" },
	{ key: "linkedin", label: "LinkedIn", logo: "linkedin.svg" },
	{ key: "facebook", label: "Facebook", logo: "facebook.svg" },
	{ key: "youtube", label: "YouTube", logo: "youtube.svg" },
	{ key: "blog", label: "Blog", logo: "vm-mark.png" },
] as const
const OTHER = { key: "other", label: "Other", logo: "notion.svg" }
const chan = (k: string) => CHANNELS.find(c => c.key === k) ?? OTHER
const PLATFORMS = ["Instagram", "Threads", "LinkedIn", "Facebook", "YouTube"]

type S = "pub" | "sch" | "draft" | "late" | "skip"
const STATUS_LABEL: Record<Exclude<S, "skip">, string> = { pub: "Published", sch: "Scheduled", draft: "Not ready", late: "Overdue" }

type Post = {
	page: ReturnType<Source["page"]>
	id: string
	title: string
	channel: string
	day: string
	s: S
	statusLabel: string
	kind: "Social" | "Email" | "Blog"
}

function statusOf(name: string | null, day: string, todayKey: string): S {
	if (name === "Published" || name === "Sent") return "pub"
	if (name === "Scheduled") return "sch"
	if (name && /didn.t post|cancel|skip/i.test(name)) return "skip"
	return day < todayKey ? "late" : "draft"
}

const pad = (n: number) => String(n).padStart(2, "0")
const monthName = (d: Date) => d.toLocaleDateString("en-US", { month: "long", year: "numeric" })

function useMonth(source: Source, name: string, from: string, to: string) {
	const query = useMemo(
		() =>
			source.createQuery({
				filter: { and: [{ key: "date", date: { onOrAfter: from } }, { key: "date", date: { onOrBefore: to } }] },
				sorts: [{ key: "date", direction: "ascending" }],
			}),
		[source, from, to],
	)
	return useCachedQuery(source, query, `month-${name}-${from}`, { limit: 200 })
}

const GLYPH: Record<S, ReactElement | null> = {
	pub: (
		<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" strokeLinejoin="round">
			<path d="M2.5 6.3 5 8.6l4.5-5" />
		</svg>
	),
	sch: (
		<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
			<circle cx="6" cy="6" r="4.4" />
			<path d="M6 3.7V6l1.5 1.1" />
		</svg>
	),
	draft: (
		<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeDasharray="1.8 1.8">
			<circle cx="6" cy="6" r="4.4" />
		</svg>
	),
	late: (
		<svg width="12" height="12" viewBox="0 0 12 12" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round">
			<path d="M6 2.3v4.6M6 9.4v.1" />
		</svg>
	),
	skip: null,
}

export function App() {
	const now = today()
	const todayKey = isoDay(now)
	const [cursor, setCursor] = useState(new Date(now.getFullYear(), now.getMonth(), 1))
	const [view, setView] = useState<"month" | "list">("month")
	const [filter, setFilter] = useState<"all" | Exclude<S, "skip">>("all")
	const [off, setOff] = useState<Record<string, boolean>>({})
	const [adding, setAdding] = useState(false)
	const [dayOpen, setDayOpen] = useState<string | null>(null)
	const { flash, toastView } = useFlash()

	// The month grid starts on the Sunday on or before the 1st.
	const gridStart = new Date(cursor.getFullYear(), cursor.getMonth(), 1 - cursor.getDay())
	const monthEnd = new Date(cursor.getFullYear(), cursor.getMonth() + 1, 0)
	const weeks = Math.ceil((cursor.getDay() + monthEnd.getDate()) / 7)
	const gridEnd = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + weeks * 7 - 1)
	const from = isoDay(gridStart)
	const to = isoDay(gridEnd)

	const s = useMonth(social, "social", from, to)
	const e = useMonth(email, "email", from, to)
	const b = useMonth(blog, "blog", from, to)

	const posts: Post[] = useMemo(() => {
		const make = (kind: Post["kind"], channelOf: (data: NotionPageData) => string) => (item: { page: Post["page"]; data: NotionPageData }) => {
			const date = spanOf(item.data, "date")
			if (!date) return null
			const day = isoDay(date.start)
			const statusLabel = nameOf(item.data, "status") ?? "No status"
			return {
				page: item.page,
				id: pageKey(item.page),
				title: textOf(item.data, "name") || "Untitled",
				channel: channelOf(item.data),
				day,
				s: statusOf(statusLabel, day, todayKey),
				statusLabel,
				kind,
			} satisfies Post
		}
		const socialChannel = (data: NotionPageData) => (multiOf(data, "platform")[0] ?? "other").toLowerCase()
		return [
			...s.items.map(make("Social", socialChannel)),
			...e.items.map(make("Email", () => "email")),
			...b.items.map(make("Blog", () => "blog")),
		]
			.filter((p): p is Post => !!p)
			.sort((x, y) => x.day.localeCompare(y.day) || x.title.localeCompare(y.title))
	}, [s.items, e.items, b.items, todayKey])

	const shownChannel = posts.filter(p => !off[p.channel])
	const monthKey = `${cursor.getFullYear()}-${pad(cursor.getMonth() + 1)}`
	const inMonth = shownChannel.filter(p => p.day.startsWith(monthKey) && p.s !== "skip")
	const count = (x: S) => inMonth.filter(p => p.s === x).length
	const nPub = count("pub")
	const nSch = count("sch")
	const visible = (p: Post) => filter === "all" || p.s === filter
	const byDay = new Map<string, Post[]>()
	for (const p of shownChannel) byDay.set(p.day, [...(byDay.get(p.day) ?? []), p])

	const errors = [s, e, b].filter(r => r.status === "error")

	const go = (delta: number) => {
		setDayOpen(null)
		setCursor(new Date(cursor.getFullYear(), cursor.getMonth() + delta, 1))
	}

	const bar = (p: Post) => {
		const c = chan(p.channel)
		const label = p.s === "skip" ? "Skipped" : p.s === "draft" ? p.statusLabel : STATUS_LABEL[p.s]
		return (
			<button key={p.id} className={`ev c-${p.s}`} title={`${c.label}: ${p.title} (${label})`} onClick={() => void openPage(p.page, { mode: "side_peek" })}>
				<span className="lg">
					<img src={c.logo} alt="" />
				</span>
				<span className="ttl">{p.title}</span>
				<span className="st">{GLYPH[p.s]}</span>
			</button>
		)
	}

	const dayMeta = (list: Post[]) => {
		const real = list.filter(p => p.s !== "skip")
		if (!real.length) return null
		const ready = real.filter(p => p.s === "pub" || p.s === "sch").length
		const late = real.some(p => p.s === "late")
		const all = ready === real.length
		return <span className={late ? "meta bad" : all ? "meta ok" : "meta"}>{all ? GLYPH.pub : `${ready}/${real.length}`}</span>
	}

	const MAX = 3
	const cells = []
	for (let i = 0; i < weeks * 7; i++) {
		const d = new Date(gridStart.getFullYear(), gridStart.getMonth(), gridStart.getDate() + i)
		const k = isoDay(d)
		const list = byDay.get(k) ?? []
		const shown = list.filter(visible)
		const expanded = dayOpen === k
		const fits = expanded || shown.length <= MAX ? shown : shown.slice(0, MAX - 1)
		const more = shown.length - fits.length
		const cls = ["cell", d.getMonth() !== cursor.getMonth() && "out", d.getDay() % 6 === 0 && "wknd"].filter(Boolean).join(" ")
		cells.push(
			<div className={cls} key={k}>
				<div className="dhead">
					<span className={k === todayKey ? "num today" : "num"}>{d.getDate() === 1 ? d.toLocaleDateString("en-US", { month: "short", day: "numeric" }) : d.getDate()}</span>
					{dayMeta(list)}
				</div>
				<div className="evs">
					{fits.map(bar)}
					{more > 0 && (
						<button className="more-day" onClick={() => setDayOpen(k)}>
							+{more} more
						</button>
					)}
					{expanded && shown.length > MAX && (
						<button className="more-day" onClick={() => setDayOpen(null)}>
							Show fewer
						</button>
					)}
				</div>
			</div>,
		)
	}

	// List: this month's days that have posts, plus overdue from the last 30 days on top.
	const listDays = [...byDay.entries()]
		.filter(([k]) => k.startsWith(monthKey))
		.map(([k, list]) => [k, list.filter(visible)] as const)
		.filter(([, list]) => list.length)
		.sort(([a], [z]) => a.localeCompare(z))

	return (
		<div className="mk">
			<header className="top">
				<div className="title-group">
					<div className="title">
						<div className="eyebrow">Marketing calendar</div>
						<h1>{monthName(cursor)}</h1>
					</div>
					<div className="nav">
						<button className="btn icon-btn" onClick={() => go(-1)} aria-label="Previous month">
							<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
								<path d="M10 3.5 5.5 8l4.5 4.5" />
							</svg>
						</button>
						<button className="btn" onClick={() => setCursor(new Date(now.getFullYear(), now.getMonth(), 1))}>
							Today
						</button>
						<button className="btn icon-btn" onClick={() => go(1)} aria-label="Next month">
							<svg width="16" height="16" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round">
								<path d="M6 3.5 10.5 8 6 12.5" />
							</svg>
						</button>
					</div>
				</div>
				<div className="actions">
					<div className="seg" role="tablist" aria-label="View">
						{(["month", "list"] as const).map(v => (
							<button key={v} role="tab" aria-selected={view === v} onClick={() => setView(v)}>
								{v === "month" ? "Month" : "List"}
							</button>
						))}
					</div>
					<button className="btn primary" onClick={() => setAdding(!adding)} aria-expanded={adding}>
						<svg width="14" height="14" viewBox="0 0 16 16" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round">
							<path d="M8 3v10M3 8h10" />
						</svg>
						New post
					</button>
				</div>
			</header>

			{adding && <NewPost defaultDay={todayKey} onDone={() => setAdding(false)} flash={flash} />}

			<div className="stats">
				<div className="stat">
					<div className="k">Planned this month</div>
					<div className="v">{inMonth.length}</div>
				</div>
				<div className="stat">
					<div className="k">Ready</div>
					<div className="v">
						{nPub + nSch} <small>of {inMonth.length}</small>
					</div>
					<div className="track">
						<span className="p-pub" style={{ width: `${(nPub / (inMonth.length || 1)) * 100}%` }} />
						<span className="p-sch" style={{ width: `${(nSch / (inMonth.length || 1)) * 100}%` }} />
					</div>
				</div>
				<div className="stat">
					<div className="k">Still to make</div>
					<div className="v">{count("draft")}</div>
				</div>
				<div className="stat">
					<div className="k">Overdue</div>
					<div className="v" style={count("late") ? { color: "var(--late)" } : undefined}>
						{count("late")}
					</div>
				</div>
			</div>

			<div className="fbar">
				<div className="filters" aria-label="Status">
					{(
						[
							["all", "All", inMonth.length],
							["pub", "Published", nPub],
							["sch", "Scheduled", nSch],
							["draft", "Not ready", count("draft")],
							["late", "Overdue", count("late")],
						] as const
					).map(([k, l, n]) => (
						<button key={k} className="sf" aria-pressed={filter === k} onClick={() => setFilter(k)}>
							<span className={`sw sw-${k}`} />
							{l}
							<span className="n">{n}</span>
						</button>
					))}
				</div>
				<div className="channels" aria-label="Channels">
					{CHANNELS.map(c => (
						<button
							key={c.key}
							className="ct"
							aria-pressed={!off[c.key]}
							title={`${off[c.key] ? "Show" : "Hide"} ${c.label}`}
							onClick={() => setOff({ ...off, [c.key]: !off[c.key] })}
						>
							<img src={c.logo} alt={c.label} />
						</button>
					))}
				</div>
			</div>

			{errors.map((r, i) => (
				<div className="notice" key={i}>
					Couldn't load some posts: {r.status === "error" ? r.error.message : ""}
				</div>
			))}

			{view === "month" ? (
				<div className="board">
					<div className="month">
						<div className="dow">
							{["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map(d => (
								<div key={d}>{d}</div>
							))}
						</div>
						<div className="grid">{cells}</div>
					</div>
				</div>
			) : (
				<div className="list">
					{listDays.length === 0 && <div className="lempty">Nothing matches these filters this month.</div>}
					{listDays.map(([k, list]) => {
						const [y, m, d] = k.split("-").map(Number)
						const date = new Date(y, m - 1, d)
						return (
							<section className="lday" key={k}>
								<h3>
									<span>
										{k === todayKey && <span className="td">Today · </span>}
										{date.toLocaleDateString("en-US", { weekday: "long", month: "short", day: "numeric" })}
									</span>
									{dayMeta(byDay.get(k) ?? [])}
								</h3>
								{list.map(p => (
									<div className="lrow" key={p.id}>
										<span className="tm">{p.kind}</span>
										{bar(p)}
									</div>
								))}
							</section>
						)
					})}
				</div>
			)}

			{toastView}
		</div>
	)
}

function NewPost({ defaultDay, onDone, flash }: { defaultDay: string; onDone: () => void; flash: (m: string) => void }) {
	const [kind, setKind] = useState<"Social" | "Email" | "Blog">("Social")
	const [title, setTitle] = useState("")
	const [day, setDay] = useState(defaultDay)
	const [platforms, setPlatforms] = useState<string[]>(["Instagram"])
	const [busy, setBusy] = useState(false)

	async function save() {
		const name = title.trim()
		if (!name || !day) return
		setBusy(true)
		const properties: NotionPagePropertyWrites = {
			name: writeTitle(name),
			status: writeStatusValue("Idea"),
			date: writeDate(day),
		}
		if (kind === "Social" && platforms.length) properties.platform = writeMulti(platforms)
		const parent = kind === "Social" ? social : kind === "Email" ? email : blog
		const made = await createPage({ parent, properties })
		if (made.status === "error") {
			setBusy(false)
			flash(`Couldn't add: ${made.error.message}`)
			return
		}
		// The making of it goes on the task list too.
		const task = await addTask({ name: `Make: ${name}`, lane: "Marketing", area: "Marketing", due: day })
		setBusy(false)
		flash(task.status === "error" ? `Added the post, but not the task: ${task.error.message}` : `Added ${name}, plus a task to make it`)
		onDone()
	}

	return (
		<div className="newpost">
			<div className="seg" role="tablist" aria-label="Type">
				{(["Social", "Email", "Blog"] as const).map(k => (
					<button key={k} role="tab" aria-selected={kind === k} onClick={() => setKind(k)}>
						{k}
					</button>
				))}
			</div>
			<input
				autoFocus
				className="np-title"
				placeholder={kind === "Email" ? "Subject line" : "Title"}
				value={title}
				disabled={busy}
				onChange={ev => setTitle(ev.target.value)}
				onKeyDown={ev => {
					if (ev.key === "Enter") void save()
					if (ev.key === "Escape") onDone()
				}}
			/>
			<input className="np-date" type="date" value={day} disabled={busy} onChange={ev => setDay(ev.target.value)} aria-label="Date" />
			{kind === "Social" && (
				<div className="np-plat">
					{PLATFORMS.map(p => {
						const on = platforms.includes(p)
						return (
							<button
								key={p}
								className="ct"
								aria-pressed={on}
								title={p}
								onClick={() => setPlatforms(on ? platforms.filter(x => x !== p) : [...platforms, p])}
							>
								<img src={chan(p.toLowerCase()).logo} alt={p} />
							</button>
						)
					})}
				</div>
			)}
			<div className="np-actions">
				<button className="btn" onClick={onDone} disabled={busy}>
					Cancel
				</button>
				<button className="btn primary" onClick={() => void save()} disabled={busy || !title.trim()}>
					{busy ? "Adding…" : "Add"}
				</button>
			</div>
		</div>
	)
}
