import { getInstance } from "@notionhq/custom-blocks"
import type { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import type { NotionPageData } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useEffect, useMemo } from "react"

// Live query with a local copy of the last rows it returned.
// On the next open the block paints the saved rows straight away, then swaps
// in the live rows the moment Notion sends them. Saved rows keep real page
// references, so ticking a box or opening a task still works while it loads.

type Query = Parameters<typeof useQuerySubscription>[0]
type Snapshot = ReturnType<typeof useQuerySubscription>
type Saved = { v: 1; at: number; rows: { id: string; props: Record<string, unknown> }[] }

const VERSION = 1
const MAX_AGE = 14 * 24 * 60 * 60 * 1000

function instanceKey() {
	try {
		const i = getInstance()
		return i.type === "view" ? `v:${i.viewId}` : `b:${i.blockId}`
	} catch {
		return "x"
	}
}

function read(key: string): Saved | null {
	try {
		const raw = localStorage.getItem(key)
		if (!raw) return null
		const saved = JSON.parse(raw) as Saved
		if (saved.v !== VERSION || Date.now() - saved.at > MAX_AGE) return null
		return saved
	} catch {
		return null
	}
}

function write(key: string, items: Snapshot["items"]) {
	try {
		const rows = items.map(({ page, data }) => ({
			id: String((page.target as { pageId?: string }).pageId ?? ""),
			props: { ...data.getPropertiesByKey() } as Record<string, unknown>,
		}))
		localStorage.setItem(key, JSON.stringify({ v: VERSION, at: Date.now(), rows } satisfies Saved))
	} catch {
		// Storage can be full or switched off. The block still works live.
	}
}

function revive(source: NotionDataSource, saved: Saved): Snapshot["items"] {
	return saved.rows
		.filter(r => r.id)
		.map(r => {
			const props = r.props
			const data = {
				object: "page",
				getPropertyByKey: (k: string) => (props[k] ?? null) as never,
				getPropertiesByKey: () => props as never,
				getPropertyById: () => null,
				getPropertiesById: () => ({}),
			} as unknown as NotionPageData
			return { page: source.page(r.id), data }
		}) as Snapshot["items"]
}

/**
 * Same as useQuerySubscription, plus `cached: true` while showing saved rows.
 * `name` must be unique per query within a block (e.g. "tasks-2027").
 */
export function useCachedQuery(source: NotionDataSource, query: Query, name: string, options?: { limit?: number }) {
	const live = useQuerySubscription(query, options)
	const key = useMemo(() => `vm:${instanceKey()}:${name}`, [name])
	const saved = useMemo(() => read(key), [key])
	const fallback = useMemo(() => (saved ? revive(source, saved) : null), [saved, source])

	useEffect(() => {
		if (live.status === "success") write(key, live.items)
	}, [live.status, live.items, key])

	if (live.status === "loading" && live.items.length === 0 && fallback) {
		return { ...live, items: fallback, cached: true as const }
	}
	return { ...live, cached: false as const }
}
