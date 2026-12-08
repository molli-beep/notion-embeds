import { useEffect, useState } from "react"
import { store } from "./store"
export function useQuerySubscription(q: { key: string }) {
	const [, tick] = useState(0)
	useEffect(() => store.listen(() => tick(n => n + 1)), [])
	return { status: "success", items: store.items(q.key), hasMore: false } as any
}
