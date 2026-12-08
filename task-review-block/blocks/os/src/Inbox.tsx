import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { openPage } from "@notionhq/custom-blocks/navigation"
import type { NotionPageData, NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useMemo, useRef, useState } from "react"

const drafts = NotionDataSource.fromKey("drafts")
type DraftPage = ReturnType<typeof drafts.page>

export const toReview = drafts.createQuery({
	filter: { key: "status", select: { equals: "Proposed" } },
	sorts: [{ key: "created", direction: "descending" }],
})

type Loose = { type?: string; restricted?: boolean; [k: string]: unknown }

function prop(data: NotionPageData, key: string): Loose | null {
	const value = data.getPropertyByKey(key) as Loose | null
	return value && !value.restricted ? value : null
}

function textOf(data: NotionPageData, key: string) {
	const value = prop(data, key)
	const items = (value?.type === "title" ? value.title : value?.richText) as { plainText?: string }[] | null | undefined
	return (items ?? []).map(item => item.plainText ?? "").join("").trim()
}

function selectOf(data: NotionPageData, key: string) {
	return ((prop(data, key)?.select as { name?: string } | null | undefined)?.name ?? null) as string | null
}

function dueOf(data: NotionPageData) {
	const start = (prop(data, "due")?.date as { start?: string } | null | undefined)?.start
	if (!start) return null
	const [y, m, d] = start.slice(0, 10).split("-").map(Number)
	const date = new Date(y, m - 1, d)
	const today = new Date()
	today.setHours(0, 0, 0, 0)
	const days = Math.round((date.getTime() - today.getTime()) / 86_400_000)
	const label = date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
	if (days < 0) return { label: `Overdue · ${label}`, late: true }
	if (days === 0) return { label: "Today", late: false }
	if (days === 1) return { label: "Tomorrow", late: false }
	return { label, late: false }
}

const setStatusTo = (status: string) =>
	({ status: { type: "select", select: { name: status } } }) as NotionPagePropertyWrites

type Toast = { message: string; undo?: () => void }

export function Inbox() {
	const results = useQuerySubscription(toReview)
	const [hidden, setHidden] = useState<Set<string>>(new Set())
	const [toast, setToast] = useState<Toast | null>(null)
	const timer = useRef<number | undefined>(undefined)

	const rows = useMemo(
		() =>
			results.items
				.filter(item => !hidden.has(item.page.target.pageId))
				.map(({ page, data }) => {
					const client = textOf(data, "client")
					const goesTo = selectOf(data, "goesTo")
					return {
						page,
						task: textOf(data, "task") || "Untitled task",
						source: selectOf(data, "source"),
						where: goesTo === "Moxie" ? client || "Moxie" : goesTo === "Notion" ? "My tasks" : null,
						due: dueOf(data),
					}
				}),
		[results.items, hidden],
	)

	function flash(next: Toast) {
		window.clearTimeout(timer.current)
		setToast(next)
		timer.current = window.setTimeout(() => setToast(null), 6000)
	}

	function show(id: string, visible: boolean) {
		setHidden(prev => {
			const next = new Set(prev)
			if (visible) next.delete(id)
			else next.add(id)
			return next
		})
	}

	async function decide(page: DraftPage, task: string, status: "Approved" | "Skipped") {
		const id = page.target.pageId
		show(id, false)
		const result = await page.updateByKey({ properties: setStatusTo(status) })
		if (result.status === "error") {
			show(id, true)
			flash({ message: `Couldn't save: ${result.error.message}` })
			return
		}
		flash({
			message: `${status === "Approved" ? "Approved" : "Skipped"}: ${task}`,
			undo: async () => {
				setToast(null)
				await page.updateByKey({ properties: setStatusTo("Proposed") })
				show(id, true)
			},
		})
	}

	return (
		<div className="review">
			{results.status === "error" && <p className="note">Couldn't load drafts: {results.error.message}</p>}
			{results.status === "loading" && rows.length === 0 && <p className="note">Loading…</p>}
			{results.status === "success" && rows.length === 0 && <p className="note">Nothing to review.</p>}

			<ul className="rows">
				{rows.map(row => (
					<li key={row.page.target.pageId} className="row">
						<button
							className="task"
							title="Open draft"
							onClick={() => void openPage(row.page, { mode: "side_peek" })}
						>
							<span className="name">{row.task}</span>
							<span className="meta">
								{[row.source, row.where].filter(Boolean).join(" · ")}
								{row.due && <span className={row.due.late ? "due late" : "due"}>{row.due.label}</span>}
							</span>
						</button>
						<div className="actions">
							<button className="btn approve" onClick={() => void decide(row.page, row.task, "Approved")}>
								Approve
							</button>
							<button className="btn skip" onClick={() => void decide(row.page, row.task, "Skipped")}>
								Skip
							</button>
						</div>
					</li>
				))}
			</ul>

			{results.hasMore && <p className="note">Showing the newest drafts.</p>}

			{toast && (
				<div className="toast" role="status">
					<span>{toast.message}</span>
					{toast.undo && <button onClick={() => void toast.undo?.()}>Undo</button>}
				</div>
			)}
		</div>
	)
}
