import { store } from "./store"
export type NotionPageData = { getPropertyByKey(k: string): unknown }
export type NotionPagePropertyWrites = Record<string, any>
export async function createPage({ parent, properties }: { parent: { key: string }; properties: Record<string, any> }) {
	store.insert(parent.key, properties)
	return { status: "success" }
}
