import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { openPage } from "@notionhq/custom-blocks/navigation"
import type { NotionPageData, NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useMemo, useRef, useState } from "react"

const tasks = NotionDataSource.fromKey("tasks")
const projects = NotionDataSource.fromKey("projects")
type TaskPage = ReturnType<typeof tasks.page>
type ProjectPage = ReturnType<typeof projects.page>

// Your open tasks due today or earlier, oldest first.
const openTasks = tasks.createQuery({
	filter: {
		and: [
			{ key: "owner", select: { equals: "Molli" } },
			{ key: "status", status: { groupDoesNotEqual: "Complete" } },
			{ key: "due", date: { onOrBefore: "today" } },
		],
	},
	sorts: [{ key: "due", direction: "ascending" }],
})

const activeProjects = projects.createQuery({
	filter: { key: "status", status: { equals: "Active" } },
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

function statusOf(data: NotionPageData) {
	const value = prop(data, "status")
	return ((value?.status ?? value?.select) as { name?: string } | null | undefined)?.name ?? null
}

function relationIds(data: NotionPageData, key: string) {
	const items = prop(data, key)?.relation as { id: string }[] | null | undefined
	return (items ?? []).map(item => item.id.replace(/-/g, ""))
}

function localDay(iso: string) {
	const [y, m, d] = iso.slice(0, 10).split("-").map(Number)
	return new Date(y, m - 1, d)
}

function dateOf(data: NotionPageData, key: string) {
	const start = (prop(data, key)?.date as { start?: string } | null | undefined)?.start
	return start ? localDay(start) : null
}

const short = (date: Date) => date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
const pageKey = (page: { target: unknown }) => String((page.target as { pageId?: string }).pageId ?? "").replace(/-/g, "")

const setStatus = (name: string) => ({ status: { type: "status", status: { name } } }) as NotionPagePropertyWrites

const OVERDUE_PREVIEW = 8

type Toast = { message: string; undo?: () => void }

export function Today() {
	const taskResults = useQuerySubscription(openTasks, { limit: 300 })
	const projectResults = useQuerySubscription(activeProjects, { limit: 100 })
	const [hidden, setHidden] = useState<Set<string>>(new Set())
	const [showAll, setShowAll] = useState(false)
	const [toast, setToast] = useState<Toast | null>(null)
	const timer = useRef<number | undefined>(undefined)

	const today = new Date()
	today.setHours(0, 0, 0, 0)

	const { dueToday, overdue } = useMemo(() => {
		const rows = taskResults.items
			.filter(item => !hidden.has(pageKey(item.page)))
			.map(({ page, data }) => ({
				page,
				name: textOf(data, "name") || "Untitled task",
				status: statusOf(data),
				due: dateOf(data, "due"),
				projectIds: relationIds(data, "project"),
			}))
		return {
			dueToday: rows.filter(row => row.due && row.due.getTime() >= today.getTime()),
			overdue: rows.filter(row => row.due && row.due.getTime() < today.getTime()),
		}
	}, [taskResults.items, hidden, today.getTime()])

	// A project needs attention when its due date has passed or it has overdue tasks.
	const slipping = useMemo(() => {
		const lateCount = new Map<string, number>()
		for (const task of overdue) for (const id of task.projectIds) lateCount.set(id, (lateCount.get(id) ?? 0) + 1)
		return projectResults.items
			.map(({ page, data }) => {
				const due = dateOf(data, "due")
				const late = lateCount.get(pageKey(page)) ?? 0
				const pastDue = !!due && due.getTime() < today.getTime()
				const reasons = [
					pastDue && due ? `Due ${short(due)}` : null,
					late ? `${late} overdue ${late === 1 ? "task" : "tasks"}` : null,
				].filter(Boolean) as string[]
				return { page, name: textOf(data, "name") || "Untitled project", reasons, late, pastDue }
			})
			.filter(project => project.reasons.length > 0)
			.sort((a, b) => b.late - a.late || Number(b.pastDue) - Number(a.pastDue))
	}, [projectResults.items, overdue, today.getTime()])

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

	async function complete(page: TaskPage, name: string, previous: string | null) {
		const id = pageKey(page)
		show(id, false)
		const result = await page.updateByKey({ properties: setStatus("Done") })
		if (result.status === "error") {
			show(id, true)
			flash({ message: `Couldn't save: ${result.error.message}` })
			return
		}
		flash({
			message: `Done: ${name}`,
			undo: async () => {
				setToast(null)
				await page.updateByKey({ properties: setStatus(previous ?? "To Do") })
				show(id, true)
			},
		})
	}

	const loading = taskResults.status === "loading" && taskResults.items.length === 0
	const visibleOverdue = showAll ? overdue : overdue.slice(0, OVERDUE_PREVIEW)
	const dateLabel = today.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })

	const taskRow = (row: (typeof overdue)[number], late: boolean) => (
		<li key={pageKey(row.page)} className="row">
			<button
				className="check"
				title="Mark done"
				aria-label={`Mark ${row.name} done`}
				onClick={() => void complete(row.page, row.name, row.status)}
			/>
			<button className="item" onClick={() => void openPage(row.page, { mode: "side_peek" })}>
				{late && row.due && <span className="chip">{short(row.due)}</span>}
				<span className="name">{row.name}</span>
				{row.status && row.status !== "To Do" && <span className="status">{row.status}</span>}
			</button>
		</li>
	)

	return (
		<div className="agenda">
			<header className="head">
				<h2>{dateLabel}</h2>
				<p className="summary">
					{dueToday.length} due today
					{overdue.length > 0 && (
						<>
							{" · "}
							<span className="late">{overdue.length} overdue</span>
						</>
					)}
				</p>
			</header>

			{taskResults.status === "error" && <p className="note">Couldn't load tasks: {taskResults.error.message}</p>}
			{loading && <p className="note">Loading…</p>}

			<section>
				<h3>Today</h3>
				{!loading && dueToday.length === 0 && <p className="note">Nothing due today.</p>}
				<ul className="rows">{dueToday.map(row => taskRow(row, false))}</ul>
			</section>

			{overdue.length > 0 && (
				<section>
					<h3>Overdue</h3>
					<ul className="rows">{visibleOverdue.map(row => taskRow(row, true))}</ul>
					{overdue.length > OVERDUE_PREVIEW && (
						<button className="more" onClick={() => setShowAll(!showAll)}>
							{showAll ? "Show fewer" : `Show all ${overdue.length}`}
						</button>
					)}
				</section>
			)}

			<section>
				<h3>Projects</h3>
				{projectResults.status === "error" && (
					<p className="note">Couldn't load projects: {projectResults.error.message}</p>
				)}
				{projectResults.status === "success" && slipping.length === 0 && (
					<p className="ok">Everything on track</p>
				)}
				<ul className="rows">
					{slipping.map(project => (
						<li key={pageKey(project.page)} className="row">
							<button
								className="item"
								onClick={() => void openPage(project.page as ProjectPage, { mode: "side_peek" })}
							>
								<span className="name">{project.name}</span>
								<span className="reason">{project.reasons.join(" · ")}</span>
							</button>
						</li>
					))}
				</ul>
			</section>

			{toast && (
				<div className="toast" role="status">
					<span>{toast.message}</span>
					{toast.undo && <button onClick={() => void toast.undo?.()}>Undo</button>}
				</div>
			)}
		</div>
	)
}
