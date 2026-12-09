import type { ReactNode } from "react"
const q = new URLSearchParams(location.search)
const state = q.get("state") ?? "later"
const at = (days: number, h: number, m = 0) => { const d = new Date(); d.setDate(d.getDate() + days); d.setHours(h, m, 0, 0); return d }
const soon = () => new Date(Date.now() + 25 * 60_000)
const plus = (d: Date, mins: number) => new Date(d.getTime() + mins * 60_000)
const row = (id: string, name: string, start: Date, mins: number, attendees: string, agenda = "", link = "https://zoom.us/j/123") => ({
	page: { target: { pageId: id } },
	data: { getPropertyByKey: (k: string) => ({
		name: { title: [{ plainText: name }] },
		when: { date: { start: start.toISOString(), end: plus(start, mins).toISOString() } },
		link: { url: link },
		attendees: { richText: [{ plainText: attendees }] },
		agenda: { richText: [{ plainText: agenda }] },
	} as Record<string, unknown>)[k] ?? null },
})
const first = state === "soon" ? soon() : state === "now" ? plus(new Date(), -10) : at(2, 11)
const rows = state === "empty" ? [] : [
	row("1", "Build review: client portal", first, 45, "you@example.com, client@studio.co", "Walk through the new portal home\nYour edits on the welcome emails\nWhat goes live in January"),
	row("2", "Monthly check-in", at(9, 14), 30, "you@example.com, client@studio.co"),
	row("3", "Kickoff: email migration", at(14, 10), 60, "you@example.com, other@agency.com"),
	row("4", "Handoff call", at(21, 13), 45, "you@example.com, client@studio.co"),
]
export function NotionCustomBlock(p: { children: ReactNode }) { return <>{p.children}</> }
export function useQuerySubscription() { return { status: "success", hasMore: false, items: rows } }
export function useViewer() { return { status: "success", type: "user", user: {} } }
export function useUserEmail() { return { status: "success", email: "client@studio.co" } }
