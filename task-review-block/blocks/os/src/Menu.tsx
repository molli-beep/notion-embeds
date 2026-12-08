import { openPage } from "@notionhq/custom-blocks/navigation"
import { NotionPage } from "@notionhq/custom-blocks/pages"
import { usePage } from "@notionhq/custom-blocks/react"

// Your Main Menu pages, in order. Edit this list to change the menu.
const LINKS = [
	"2b150460d03a80b097aef68a51287a2d", // Home
	"3b90fa5fc165803b97a1f45c8280c373", // Client Hub
	"3b90fa5fc165800d813ad84ede8bfd2a", // Operations
	"3b90fa5fc16580a0a90be55d69889c08", // Products & Services
	"3df50460d03a8039bf32ec3c78130f00", // Marketing
	"25c50460d03a802281a6fca933af8d71", // Master Task List
].map(id => NotionPage.fromId(id))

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

export function Menu() {
	return (
		<nav className="menu">
			<ul>
				{LINKS.map(page => (
					<MenuItem key={(page.target as { pageId: string }).pageId} page={page} />
				))}
			</ul>
		</nav>
	)
}
