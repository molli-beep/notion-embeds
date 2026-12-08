import { openPage } from "@notionhq/custom-blocks/navigation"
import { NotionPage } from "@notionhq/custom-blocks/pages"
import { usePage } from "@notionhq/custom-blocks/react"

const LINKS = Array.from({ length: 8 }, (_, i) => NotionPage.fromKey(`link${i + 1}`))

type Icon = { type?: string; emoji?: string; customEmoji?: { url?: string }; file?: { url?: string }; external?: { url?: string } } | null

function IconView({ icon }: { icon: Icon }) {
	const url = icon?.customEmoji?.url ?? icon?.file?.url ?? icon?.external?.url
	if (url) return <img className="icon" src={url} alt="" />
	if (icon?.type === "emoji" && icon.emoji) return <span className="icon">{icon.emoji}</span>
	return <span className="icon dot" aria-hidden="true" />
}

function titleOf(data: { getPropertyById: (id: string) => unknown }) {
	const value = data.getPropertyById("title") as { title?: { plainText?: string }[]; restricted?: boolean } | null
	if (!value || value.restricted) return ""
	return (value.title ?? []).map(item => item.plainText ?? "").join("").trim()
}

function MenuItem({ page }: { page: (typeof LINKS)[number] }) {
	const result = usePage(page)
	// Unbound or unreadable slots are simply left out.
	if (result.status !== "success" || result.isArchived || result.inTrash) return null
	return (
		<li>
			<button className="link" onClick={() => void openPage(page, { mode: "center_peek" })}>
				<IconView icon={result.icon as Icon} />
				<span className="label">{titleOf(result) || "Untitled"}</span>
			</button>
		</li>
	)
}

export function App() {
	return (
		<nav className="menu">
			<ul>
				{LINKS.map(page => (
					<MenuItem key={(page.target as { pageKey: string }).pageKey} page={page} />
				))}
			</ul>
		</nav>
	)
}
