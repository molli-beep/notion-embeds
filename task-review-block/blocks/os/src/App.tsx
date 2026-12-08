import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useState } from "react"
import { Inbox, toReview } from "./Inbox"
import { Menu } from "./Menu"
import { Today } from "./Today"

type Tab = "today" | "inbox" | "menu"

export function App() {
	const [tab, setTab] = useState<Tab>("today")
	const inbox = useQuerySubscription(toReview)
	const waiting = inbox.items.length

	const tabButton = (id: Tab, label: string, count?: number) => (
		<button className={tab === id ? "tab on" : "tab"} onClick={() => setTab(id)} aria-pressed={tab === id}>
			{label}
			{!!count && <span className="count">{inbox.hasMore ? `${count}+` : count}</span>}
		</button>
	)

	return (
		<div className="os">
			<nav className="tabs">
				{tabButton("today", "Today")}
				{tabButton("inbox", "Inbox", waiting)}
				{tabButton("menu", "Menu")}
			</nav>
			{tab === "today" && <Today />}
			{tab === "inbox" && <Inbox />}
			{tab === "menu" && <Menu />}
		</div>
	)
}
