import { useEffect, useState, type ReactNode } from "react"
import { store } from "./store"
export function NotionCustomBlock(p: { children: ReactNode }) { return <>{p.children}</> }
export function useTheme() { return (new URLSearchParams(location.search).get("theme") ?? "light") as "light" | "dark" }
export function useQuerySubscription(q: { status: string }) {
	const [, tick] = useState(0)
	useEffect(() => store.listen(() => tick(n => n + 1)), [])
	return { status: "success", hasMore: false, items: store.rows.filter(r => r.status === q.status).map(r => store.item(r)) }
}
