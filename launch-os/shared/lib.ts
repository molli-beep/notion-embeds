import type { NotionPageData, NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"

// Reading values from rows. Every block maps the same keys (see src/index.ts).

type Loose = { type?: string; restricted?: boolean; [k: string]: unknown }

export function prop(data: NotionPageData, key: string): Loose | null {
	const value = data.getPropertyByKey(key) as Loose | null
	return value && !value.restricted ? value : null
}

export function textOf(data: NotionPageData, key: string) {
	const value = prop(data, key)
	const items = (value?.type === "title" ? value.title : value?.richText) as { plainText?: string }[] | null | undefined
	return (items ?? []).map(item => item.plainText ?? "").join("").trim()
}

export function optionOf(data: NotionPageData, key: string) {
	const value = prop(data, key)
	return ((value?.status ?? value?.select) as { name?: string; color?: string } | null | undefined) ?? null
}

export const nameOf = (data: NotionPageData, key: string) => optionOf(data, key)?.name ?? null

export function multiOf(data: NotionPageData, key: string) {
	const items = prop(data, key)?.multiSelect as { name?: string }[] | null | undefined
	return (items ?? []).map(item => item.name ?? "").filter(Boolean)
}

export function numberOf(data: NotionPageData, key: string) {
	const n = prop(data, key)?.number
	return typeof n === "number" ? n : null
}

export const checked = (data: NotionPageData, key: string) => prop(data, key)?.checkbox === true

export const bare = (id: string) => id.replace(/-/g, "")

export function relationIds(data: NotionPageData, key: string) {
	const items = prop(data, key)?.relation as { id: string }[] | null | undefined
	return (items ?? []).map(item => bare(item.id))
}

export function localDay(iso: string) {
	const [y, m, d] = iso.slice(0, 10).split("-").map(Number)
	return new Date(y, m - 1, d)
}

export type Span = { start: Date; end: Date | null }

export function spanOf(data: NotionPageData, key: string): Span | null {
	const date = prop(data, key)?.date as { start?: string; end?: string | null } | null | undefined
	if (!date?.start) return null
	return { start: localDay(date.start), end: date.end ? localDay(date.end) : null }
}

export const dateOf = (data: NotionPageData, key: string) => spanOf(data, key)?.start ?? null

export const pageKey = (page: { target: unknown }) => bare(String((page.target as { pageId?: string }).pageId ?? ""))

// Dates

export function today() {
	const d = new Date()
	d.setHours(0, 0, 0, 0)
	return d
}

export const DAY = 86_400_000

export const daysBetween = (a: Date, b: Date) => Math.round((b.getTime() - a.getTime()) / DAY)

export const short = (date: Date) => date.toLocaleDateString("en-US", { month: "short", day: "numeric" })

export function spanLabel(span: Span | null) {
	if (!span) return ""
	if (!span.end || span.end.getTime() === span.start.getTime()) return short(span.start)
	const sameMonth = span.start.getMonth() === span.end.getMonth()
	return `${short(span.start)} to ${sameMonth ? span.end.getDate() : short(span.end)}`
}

export const isoDay = (d: Date) =>
	`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`

// Status

export const DONE = new Set(["Done", "Delivered", "Cancelled"])
export const isDone = (status: string | null) => !!status && DONE.has(status)

// Writes

export const writeStatus = (name: string) => ({ status: { type: "status", status: { name } } }) as NotionPagePropertyWrites

export const writeTitle = (text: string) => ({ type: "title", title: [{ plainText: text }] }) as unknown as NotionPagePropertyWrites[string]
export const writeSelect = (name: string) => ({ type: "select", select: { name } }) as NotionPagePropertyWrites[string]
export const writeMulti = (names: string[]) =>
	({ type: "multi_select", multiSelect: names.map(name => ({ name })) }) as unknown as NotionPagePropertyWrites[string]
export const writeStatusValue = (name: string) => ({ type: "status", status: { name } }) as NotionPagePropertyWrites[string]
export const writeDate = (start: string) => ({ type: "date", date: { start } }) as NotionPagePropertyWrites[string]
export const writeRelation = (ids: string[]) => ({ type: "relation", relation: ids.map(id => ({ id })) }) as NotionPagePropertyWrites[string]
export const writeNumber = (n: number) => ({ type: "number", number: n }) as NotionPagePropertyWrites[string]

// Notion's own palette, so colored bits match the rest of the page.

export const NOTION: Record<string, { text: string; bg: string; bar: string }> = {
	default: { text: "#787774", bg: "#F1F1EF", bar: "#9B9A97" },
	gray: { text: "#787774", bg: "#F1F1EF", bar: "#9B9A97" },
	brown: { text: "#9F6B53", bg: "#F4EEEE", bar: "#9F6B53" },
	orange: { text: "#D9730D", bg: "#FADEC9", bar: "#D9730D" },
	yellow: { text: "#CB912F", bg: "#FBF3DB", bar: "#CB912F" },
	green: { text: "#448361", bg: "#DBEDDB", bar: "#448361" },
	blue: { text: "#337EA9", bg: "#D3E5EF", bar: "#337EA9" },
	purple: { text: "#9065B0", bg: "#E8DEEE", bar: "#9065B0" },
	pink: { text: "#C14C8A", bg: "#F5E0E9", bar: "#C14C8A" },
	red: { text: "#D44C47", bg: "#FFE2DD", bar: "#D44C47" },
}

export const tone = (color?: string | null) => NOTION[color ?? "default"] ?? NOTION.default

export const LANES = ["Marketing", "Sales", "Ops", "Delivery"] as const
export const LANE_COLOR: Record<string, string> = { Marketing: "pink", Sales: "orange", Ops: "blue", Delivery: "gray" }
export const WINDOWS = ["Warm-up", "Selling", "Deliver"] as const

export const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`
