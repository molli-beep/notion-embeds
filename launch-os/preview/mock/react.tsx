import { useEffect, useState, type ReactNode } from "react"
import { store, SORTED } from "./store"
export function NotionCustomBlock(p: { children: ReactNode }) { return <>{p.children}</> }
function useTick() { const [, t] = useState(0); useEffect(() => store.listen(() => t(n => n + 1)), []) }
export function useQuerySubscription(q: any) {
	useTick()
	return { status: "success", hasMore: false, items: store.query(q.key, q.filter, q.sorts) }
}
export function useContainingPage() { return { status: "success", type: "page", page: { target: { pageId: "here" } } } }
export function usePage(page: any) {
	useTick()
	if (page.target.pageId === "here") return { status: "success", url: `https://www.notion.so/Sorted-${SORTED}` }
	const item = store.find(page.target.pageId)
	return item ? { status: "success", url: "", ...item.data } : { status: "error", error: { message: "nope" } }
}
