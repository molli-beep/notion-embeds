import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { useQuerySubscription, useUserEmail, useViewer } from "@notionhq/custom-blocks/react"
import { useEffect, useMemo, useState, type CSSProperties } from "react"

/* ───────────────────────── SETTINGS ─────────────────────────
   Everything you'd want to change lives here. The rest of the file
   can stay exactly as it is. */

export const SETTINGS = {
	// The solid color of the meeting card. Text on it turns white or dark
	// on its own, depending on how light this color is.
	accent: "#9B5B5C",
	// Color for the small "coming up" list under the card.
	text: "#37352F",

	// Font. Any Google Font works: put its name here, exactly as Google
	// Fonts spells it. "style" is the backup if the font can't load.
	// "weights" must be ones the font has on Google Fonts.
	// Easy-to-read picks: Figtree (sans serif), Literata (serif).
	font: { name: "Figtree", style: "sans-serif" as "sans-serif" | "serif", weights: "400;500;600;700" },

	// Which meetings to show.
	//   "all"     every meeting in the database
	//   "list"    only meetings that include one of the emails or names below
	//   "viewer"  each person sees only meetings they're invited to
	//             (great for a client portal shared with several clients)
	filter: { mode: "all" as "all" | "list" | "viewer", match: [] as string[] },

	// How many more meetings to list under the card. 0 hides the list.
	upcoming: 3,

	// Shown when nothing is booked. Leave empty to hide the button.
	bookingLink: "",

	// Words on the block.
	label: "Your next meeting",
	empty: "Nothing on the calendar yet.",
	bookLabel: "Book a time",
	joinLabel: "Join call",
}

/* ─────────────────────────────────────────────────────────── */

const meetings = NotionDataSource.fromKey("meetings")

// Anything that hasn't ended yet. Meetings from earlier today are dropped
// below, once we know their end time.
const query = meetings.createQuery({
	filter: { key: "when", date: { onOrAfter: "today" } },
	sorts: [{ key: "when", direction: "ascending" }],
})

type Meeting = {
	id: string
	title: string
	start: Date
	end: Date | null
	allDay: boolean
	link: string | null
	attendees: string
	agenda: string
}

type Loose = { [k: string]: unknown } | null

function text(value: Loose) {
	const items = (value?.title ?? value?.richText) as { plainText?: string }[] | undefined
	return (items ?? []).map(i => i.plainText ?? "").join("").trim()
}

function toMeeting(id: string, get: (key: string) => Loose): Meeting | null {
	const date = get("when")?.date as { start?: string; end?: string | null } | undefined
	if (!date?.start) return null
	const allDay = date.start.length <= 10
	const start = allDay ? localDay(date.start) : new Date(date.start)
	const end = date.end ? (allDay ? localDay(date.end) : new Date(date.end)) : null
	return {
		id,
		title: text(get("name")) || "Meeting",
		start,
		end,
		allDay,
		link: (get("link")?.url as string | null) ?? null,
		attendees: text(get("attendees")),
		agenda: text(get("agenda")),
	}
}

function localDay(iso: string) {
	const [y, m, d] = iso.slice(0, 10).split("-").map(Number)
	return new Date(y, m - 1, d)
}

// Zapier sends attendees as one line of emails. Names work too.
function invited(attendees: string, wanted: string[]) {
	const hay = attendees.toLowerCase()
	return wanted.some(w => w.trim() && hay.includes(w.trim().toLowerCase()))
}

function endOf(m: Meeting) {
	if (m.end) return m.allDay ? new Date(m.end.getTime() + 86_400_000) : m.end
	return m.allDay ? new Date(m.start.getTime() + 86_400_000) : new Date(m.start.getTime() + 60 * 60_000)
}

export function App() {
	useFont(SETTINGS.font.name, SETTINGS.font.weights)
	const result = useQuerySubscription(query, { limit: 50 })
	const now = useNow()

	const all = useMemo(
		() =>
			result.items
				.map(({ page, data }) =>
					toMeeting(String((page.target as { pageId?: string }).pageId ?? ""), k => data.getPropertyByKey(k) as Loose),
				)
				.filter((m): m is Meeting => !!m && endOf(m) > now),
		[result.items, now],
	)

	if (SETTINGS.filter.mode === "viewer") return <ViewerFilter all={all} now={now} loading={result.status === "loading"} />
	const list = SETTINGS.filter.mode === "list" ? all.filter(m => invited(m.attendees, SETTINGS.filter.match)) : all
	return <Block list={list} now={now} loading={result.status === "loading"} />
}

function ViewerFilter({ all, now, loading }: { all: Meeting[]; now: Date; loading: boolean }) {
	const viewer = useViewer()
	if (viewer.status === "success" && viewer.type === "user") return <WithEmail user={viewer.user} all={all} now={now} loading={loading} />
	return <Block list={[]} now={now} loading={loading || viewer.status === "loading"} />
}

function WithEmail(p: { user: Parameters<typeof useUserEmail>[0]; all: Meeting[]; now: Date; loading: boolean }) {
	const email = useUserEmail(p.user)
	const mine = email.status === "success" && email.email ? p.all.filter(m => invited(m.attendees, [email.email!])) : []
	return <Block list={mine} now={p.now} loading={p.loading || email.status === "loading"} />
}

/* ───────────────────────── Look ───────────────────────── */

function Block({ list, now, loading }: { list: Meeting[]; now: Date; loading: boolean }) {
	const [open, setOpen] = useState(false)
	const ink = readableOn(SETTINGS.accent)
	const font = `"${SETTINGS.font.name}", ${SETTINGS.font.style}`
	const next = list[0]
	const rest = list.slice(1, 1 + SETTINGS.upcoming)

	const card: CSSProperties = { background: SETTINGS.accent, color: ink, borderRadius: 14, padding: "24px 28px", display: "flex", flexDirection: "column", gap: 20 }
	const eyebrow: CSSProperties = { fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.85 }

	if (loading && !next) return <div style={{ ...card, fontFamily: font, minHeight: 120, opacity: 0.6 }} aria-busy="true" />

	if (!next) {
		return (
			<div style={{ fontFamily: font }}>
				<section style={{ ...card, flexDirection: "row", alignItems: "center", justifyContent: "space-between", flexWrap: "wrap" }}>
					<div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
						<span style={eyebrow}>{SETTINGS.label}</span>
						<span style={{ fontSize: 19, fontWeight: 500 }}>{SETTINGS.empty}</span>
					</div>
					{SETTINGS.bookingLink && (
						<a href={SETTINGS.bookingLink} target="_blank" rel="noreferrer" style={button(ink)}>
							{SETTINGS.bookLabel}
						</a>
					)}
				</section>
			</div>
		)
	}

	return (
		<div style={{ fontFamily: font, display: "flex", flexDirection: "column", gap: 14 }}>
			<section style={card}>
				<div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 12 }}>
					<span style={eyebrow}>{SETTINGS.label}</span>
					<span style={{ fontSize: 12, fontWeight: 600, padding: "4px 10px", borderRadius: 999, background: tint(ink, 0.18), whiteSpace: "nowrap" }}>
						{countdown(next, now)}
					</span>
				</div>

				<div style={{ display: "flex", gap: 18, alignItems: "center" }}>
					<div style={{ width: 62, height: 66, flex: "none", borderRadius: 10, background: ink, color: SETTINGS.accent, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
						<span style={{ fontSize: 11, fontWeight: 700, letterSpacing: "0.08em", textTransform: "uppercase" }}>{fmt(next.start, { month: "short" })}</span>
						<span style={{ fontSize: 27, fontWeight: 700, lineHeight: 1.05 }}>{next.start.getDate()}</span>
					</div>
					<div style={{ display: "flex", flexDirection: "column", gap: 4, minWidth: 0 }}>
						<div style={{ fontSize: 21, fontWeight: 600, lineHeight: 1.25, overflowWrap: "anywhere" }}>{next.title}</div>
						<div style={{ fontSize: 15, opacity: 0.9, display: "flex", flexWrap: "wrap", columnGap: 6 }}>
							{whenLine(next).map((part, i, arr) => (
								<span key={i} style={{ whiteSpace: "nowrap" }}>{i === 0 && arr.length > 1 ? `${part} ·` : part}</span>
							))}
						</div>
					</div>
				</div>

				{open && next.agenda && (
					<div style={{ paddingTop: 16, borderTop: `1px solid ${tint(ink, 0.25)}`, display: "flex", flexDirection: "column", gap: 6 }}>
						<span style={eyebrow}>Agenda</span>
						<span style={{ fontSize: 15, lineHeight: 1.55, whiteSpace: "pre-wrap" }}>{next.agenda}</span>
					</div>
				)}

				{(next.link || next.agenda) && (
					<div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
						{next.link && (
							<a href={next.link} target="_blank" rel="noreferrer" style={button(ink)}>
								<svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
									<rect x="3" y="6" width="13" height="12" rx="2" />
									<path d="M16 10l5-3v10l-5-3" />
								</svg>
								{SETTINGS.joinLabel}
							</a>
						)}
						{next.agenda && (
							<button
								type="button"
								onClick={() => setOpen(!open)}
								aria-expanded={open}
								style={{ height: 44, padding: "0 4px", marginLeft: "auto", border: "none", background: "none", color: ink, font: "inherit", fontSize: 15, fontWeight: 500, cursor: "pointer", display: "inline-flex", alignItems: "center", gap: 6 }}
							>
								{open ? "Hide agenda" : "Agenda"}
								<svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" aria-hidden="true" style={{ transform: open ? "rotate(180deg)" : "none" }}>
									<path d="M6 9l6 6 6-6" />
								</svg>
							</button>
						)}
					</div>
				)}
			</section>

			{rest.length > 0 && (
				<div style={{ color: SETTINGS.text, display: "flex", flexDirection: "column" }}>
					<span style={{ fontSize: 12, fontWeight: 600, letterSpacing: "0.08em", textTransform: "uppercase", opacity: 0.6, padding: "0 2px 6px" }}>After that</span>
					{rest.map(m => (
						<div key={m.id} style={{ display: "flex", justifyContent: "space-between", gap: 12, padding: "9px 2px", borderTop: "1px solid rgba(55,53,47,0.12)", fontSize: 14 }}>
							<span style={{ fontWeight: 500, minWidth: 0, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{m.title}</span>
							<span style={{ opacity: 0.7, whiteSpace: "nowrap" }}>{shortWhen(m)}</span>
						</div>
					))}
				</div>
			)}
		</div>
	)
}

function button(ink: string): CSSProperties {
	return { height: 44, padding: "0 20px", display: "inline-flex", alignItems: "center", gap: 8, borderRadius: 10, background: ink, color: SETTINGS.accent, fontSize: 15, fontWeight: 600, textDecoration: "none", flex: "none" }
}

/* ───────────────────────── Helpers ───────────────────────── */

const fmt = (d: Date, o: Intl.DateTimeFormatOptions) => d.toLocaleString(undefined, o)
const time = (d: Date) => fmt(d, { hour: "numeric", minute: "2-digit" })

function whenLine(m: Meeting) {
	const day = fmt(m.start, { weekday: "long" })
	if (m.allDay) return [day, "All day"]
	if (!m.end) return [day, time(m.start)]
	// "11:00 to 11:45 AM" when both times share AM or PM.
	const [a, b] = [time(m.start), time(m.end)]
	const suffix = (t: string) => t.match(/\s?[AP]M$/i)?.[0] ?? ""
	const sa = suffix(a)
	return [day, sa && sa === suffix(b) ? `${a.slice(0, -sa.length)} to ${b}` : `${a} to ${b}`]
}

function shortWhen(m: Meeting) {
	const day = fmt(m.start, { weekday: "short", month: "short", day: "numeric" })
	return m.allDay ? day : `${day}, ${time(m.start)}`
}

function countdown(m: Meeting, now: Date) {
	if (m.start <= now) return "Happening now"
	const mins = Math.round((m.start.getTime() - now.getTime()) / 60_000)
	if (!m.allDay && mins < 60) return `Starts in ${mins} min`
	const a = new Date(now.getFullYear(), now.getMonth(), now.getDate())
	const b = new Date(m.start.getFullYear(), m.start.getMonth(), m.start.getDate())
	const days = Math.round((b.getTime() - a.getTime()) / 86_400_000)
	if (days === 0) return `Today at ${time(m.start)}`
	if (days === 1) return "Tomorrow"
	return `In ${days} days`
}

// White text on dark colors, dark text on light ones.
function readableOn(hex: string) {
	const h = hex.replace("#", "")
	const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16) / 255).map(c => (c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4))
	const lum = 0.2126 * r + 0.7152 * g + 0.0722 * b
	return lum > 0.4 ? "#2B2A27" : "#FFFFFF"
}

function tint(hex: string, alpha: number) {
	const h = hex.replace("#", "")
	const [r, g, b] = [0, 2, 4].map(i => parseInt(h.slice(i, i + 2), 16))
	return `rgba(${r},${g},${b},${alpha})`
}

// Keeps the countdown fresh while the page is open.
function useNow() {
	const [now, setNow] = useState(() => new Date())
	useEffect(() => {
		const t = setInterval(() => setNow(new Date()), 30_000)
		return () => clearInterval(t)
	}, [])
	return now
}

// Loads the font from Google Fonts (custom blocks are allowed to).
function useFont(name: string, weights: string) {
	useEffect(() => {
		const id = "next-meeting-font"
		if (document.getElementById(id)) return
		const link = document.createElement("link")
		link.id = id
		link.rel = "stylesheet"
		link.href = `https://fonts.googleapis.com/css2?family=${encodeURIComponent(name)}:wght@${weights}&display=swap`
		document.head.appendChild(link)
	}, [name, weights])
}
