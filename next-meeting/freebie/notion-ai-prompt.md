# Next meeting block: the Notion AI prompt

Copy everything below the line into Notion AI (in a chat, on the page where you want the block). Notion AI will ask you a few quick questions, then build the block in your workspace.

You'll need Notion Business or Enterprise, with Workers turned on, and permission to create Workers. Because the code is already written, Notion AI only has to fill in your answers, so it barely touches your AI credits.

Two prompts will pop up along the way, and both are expected:

- **"Allow the agent to use the internet?"** in the AI chat. Notion AI needs this to build the block. Pick Allow.
- **"Allow Next meeting to..."** on the block itself, once it's on your page. Click **Review access**, then **Allow**. It asks to read your Meetings database and to load the font from Google Fonts.

The build takes a few minutes. You can leave the chat open and come back.

---

I'd like you to build a custom block for me called "Next meeting". It shows the next meeting from a meetings database as a solid color card (date, title, time, a Join call button and an agenda toggle), with a short list of what's coming up after it. The full source code is below. Please use it exactly as written and only change the SETTINGS section at the top of App.tsx, the database property names in index.ts, and the grants, based on my answers.

Before you build anything, ask me these questions one at a time and wait for each answer:

1. What colors do you want? I need one main color for the card (a hex code like #9B5B5C, or describe it and suggest a hex). Optionally, a text color for the "after that" list under the card.
2. Do you want a serif or sans serif font, or is there a specific Google Font you'd like? For serif, use Literata (style "serif"). For sans serif, keep Figtree. If I name a font, check which weights it has on Google Fonts and set SETTINGS.font.weights to ones it actually has.
3. Which database should the block use? If I already have one, find it and tell me which of its properties you'll use for the meeting title, the date and time, the join link, the attendees (a text property with emails or names) and the agenda. If a property is missing, offer to add it. If I don't have one, create a database called "Meetings" on this page with these properties: Meeting (title), When (date, with time), Join link (URL), Attendees (text), Agenda (text).
4. Should the block show every meeting, or filter by who's invited? The options are:
   - Every meeting in the database (SETTINGS.filter.mode = "all")
   - Only meetings that include certain emails or names, which I'll give you (mode = "list", put them in SETTINGS.filter.match)
   - Each person sees only the meetings they're invited to, matched by the email of whoever is viewing the page. This is the one for a client portal shared with several clients. (mode = "viewer")
   If I don't pick "viewer", remove the two user.read grants from index.ts so nobody is asked to share their email.
5. Is there a booking link (Calendly, TidyCal, Moxie and so on) the block should show when nothing is scheduled? It's fine to skip this one.

Then build the block, add it to this page, and connect it to the database. Keep the data source key "meetings" and the property keys name, when, link, attendees and agenda, since the code reads them by those keys. When you're done, tell me what you set for each answer.

## index.ts (the Worker)

```ts
import { Worker } from "@notionhq/workers"

const worker = new Worker()
export default worker

// The meetings database. Zapier adds a row here every time an event lands on
// the calendar. When you add the block, Notion asks you to match each key
// below to a property in your own database.
const meetings = {
	name: "Meetings",
	description: "One row per calendar event",
	properties: {
		name: { name: "Meeting", type: "title" },
		when: { name: "When", type: "date" },
		link: { name: "Join link", type: "url" },
		attendees: { name: "Attendees", type: "rich_text" },
		agenda: { name: "Agenda", type: "rich_text" },
	},
} as const

worker.customBlock("next-meeting", {
	version: 1,
	name: "Next meeting",
	description: "Shows the next meeting on the calendar, with a join button",
	icon: { type: "emoji", emoji: "📅" },
	slashCommand: "next-meeting",
	path: "./block",
	command: "npx vite build",
	output: "dist",
	dataSources: { meetings },
	grants: [
		{ action: "page.read", resource: "data_source:meetings" },
		// Only needed when FILTER.mode is "viewer" (each person sees the
		// meetings they're invited to). Remove both lines otherwise, so
		// viewers aren't asked to share their email.
		{ action: "user.read", resource: "current_user" },
		{ action: "user.read_email", resource: "current_user" },
	],
})
```

## block/src/App.tsx (the block)

```tsx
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
```

## block/src/index.tsx

```tsx
import { NotionCustomBlock } from "@notionhq/custom-blocks/react"
import { createRoot } from "react-dom/client"
import { App } from "./App"

createRoot(document.getElementById("root")!).render(
	<NotionCustomBlock fallback={null}>
		<App />
	</NotionCustomBlock>,
)
```

## block/index.html

```html
<!doctype html>
<html lang="en">
<head><meta charset="UTF-8" /><meta name="viewport" content="width=device-width, initial-scale=1" /><title>Next meeting</title></head>
<body><div id="root"></div><script type="module" src="./src/index.tsx"></script></body>
</html>
```
