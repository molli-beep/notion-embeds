import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { openPage } from "@notionhq/custom-blocks/navigation"
import { createPage, type NotionPageData, type NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription } from "@notionhq/custom-blocks/react"
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react"
import {
	isDone,
	nameOf,
	pageKey,
	relationIds,
	short,
	spanLabel,
	spanOf,
	textOf,
	today,
	writeRelation,
	writeSelect,
	writeStatus,
	writeStatusValue,
	writeTitle,
	type Span,
} from "./lib"

export const tasksSource = NotionDataSource.fromKey("tasks")
export type TaskPage = ReturnType<typeof tasksSource.page>

export type Task = {
	page: TaskPage
	id: string
	name: string
	status: string | null
	due: Span | null
	lane: string | null
	window: string | null
	projectIds: string[]
	goalIds: string[]
	parentIds: string[]
	subIds: string[]
}

export function toTask({ page, data }: { page: TaskPage; data: NotionPageData }): Task {
	return {
		page,
		id: pageKey(page),
		name: textOf(data, "name") || "Untitled",
		status: nameOf(data, "status"),
		due: spanOf(data, "due"),
		lane: nameOf(data, "lane"),
		window: nameOf(data, "window"),
		projectIds: relationIds(data, "project"),
		goalIds: relationIds(data, "goal"),
		parentIds: relationIds(data, "parent"),
		subIds: relationIds(data, "subtasks"),
	}
}

export const byDue = (a: Task, b: Task) =>
	(a.due?.start.getTime() ?? Infinity) - (b.due?.start.getTime() ?? Infinity) || a.name.localeCompare(b.name)

// Subtasks of one task, live.
function useSubtasksOf(parentId: string) {
	const query = useMemo(
		() =>
			tasksSource.createQuery({
				filter: { key: "parent", relation: { contains: parentId } },
				sorts: [{ key: "due", direction: "ascending" }],
			}),
		[parentId],
	)
	const result = useQuerySubscription(query, { limit: 50 })
	return useMemo(() => result.items.map(toTask), [result.items])
}

// Saving

export type Flash = (message: string, undo?: () => void) => void

export function useFlash() {
	const [toast, setToast] = useState<{ message: string; undo?: () => void } | null>(null)
	const timer = useRef<number | undefined>(undefined)
	const flash: Flash = (message, undo) => {
		window.clearTimeout(timer.current)
		setToast({ message, undo })
		timer.current = window.setTimeout(() => setToast(null), 6000)
	}
	const view = toast && (
		<div className="toast" role="status">
			<span>{toast.message}</span>
			{toast.undo && (
				<button
					onClick={() => {
						toast.undo?.()
						setToast(null)
					}}
				>
					Undo
				</button>
			)}
		</div>
	)
	return { flash, toastView: view }
}

// Ticks show at once; Notion catches up a moment later.
export function useDoneToggle(flash: Flash) {
	const [pending, setPending] = useState<Record<string, boolean>>({})
	const doneOf = (t: Task) => pending[t.id] ?? isDone(t.status)
	async function toggle(t: Task) {
		const next = !doneOf(t)
		const previous = t.status ?? "To Do"
		setPending(p => ({ ...p, [t.id]: next }))
		const result = await t.page.updateByKey({ properties: writeStatus(next ? "Done" : previous === "Done" ? "To Do" : previous) })
		if (result.status === "error") {
			setPending(p => ({ ...p, [t.id]: !next }))
			flash(`Couldn't save: ${result.error.message}`)
			return
		}
		if (next)
			flash(`Done: ${t.name}`, async () => {
				setPending(p => ({ ...p, [t.id]: false }))
				await t.page.updateByKey({ properties: writeStatus(previous) })
			})
	}
	return { doneOf, toggle }
}

export async function addTask(fields: {
	name: string
	lane?: string
	window?: string
	area?: string
	projectId?: string
	goalId?: string
	parentId?: string
	due?: string
}) {
	const properties: NotionPagePropertyWrites = {
		name: writeTitle(fields.name),
		status: writeStatusValue("To Do"),
		owner: writeSelect("Molli"),
	}
	if (fields.lane) properties.lane = writeSelect(fields.lane)
	if (fields.window) properties.window = writeSelect(fields.window)
	if (fields.area) properties.area = writeSelect(fields.area)
	if (fields.projectId) properties.project = writeRelation([fields.projectId])
	if (fields.goalId) properties.goal = writeRelation([fields.goalId])
	if (fields.parentId) properties.parent = writeRelation([fields.parentId])
	if (fields.due) properties.due = { type: "date", date: { start: fields.due } } as NotionPagePropertyWrites[string]
	return createPage({ parent: tasksSource, properties })
}

// Pieces

export function Check({ done, onClick, label }: { done: boolean; onClick: () => void; label: string }) {
	return (
		<button className={done ? "check on" : "check"} onClick={onClick} aria-label={label} aria-pressed={done}>
			{done && (
				<svg viewBox="0 0 12 12" aria-hidden="true">
					<path d="M2.5 6.2 5 8.6l4.6-5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
				</svg>
			)}
		</button>
	)
}

export function Chevron({ open }: { open: boolean }) {
	return (
		<svg className={open ? "chev open" : "chev"} viewBox="0 0 12 12" aria-hidden="true">
			<path d="M4.5 2.5 8 6l-3.5 3.5" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
		</svg>
	)
}

export function AddInline({ label, onAdd, small }: { label: string; onAdd: (name: string) => Promise<boolean>; small?: boolean }) {
	const [open, setOpen] = useState(false)
	const [text, setText] = useState("")
	const [busy, setBusy] = useState(false)
	async function submit() {
		const name = text.trim()
		if (!name) return setOpen(false)
		setBusy(true)
		const ok = await onAdd(name)
		setBusy(false)
		if (ok) setText("")
	}
	if (!open)
		return (
			<button className={small ? "add small" : "add"} onClick={() => setOpen(true)}>
				<span aria-hidden="true">+</span> {label}
			</button>
		)
	return (
		<div className={small ? "addbox small" : "addbox"}>
			<input
				autoFocus
				value={text}
				disabled={busy}
				placeholder="Type a name, then Enter"
				onChange={e => setText(e.target.value)}
				onKeyDown={e => {
					if (e.key === "Enter") void submit()
					if (e.key === "Escape") setOpen(false)
				}}
				onBlur={() => !text.trim() && setOpen(false)}
			/>
		</div>
	)
}

type RowProps = {
	task: Task
	done: (t: Task) => boolean
	toggle: (t: Task) => void
	flash: Flash
	extra?: ReactNode
	childDefaults?: Partial<Parameters<typeof addTask>[0]>
}

// Subtasks load only when a task is opened, so a page with many tasks
// opens one live query per expanded task instead of one per task.
export function TaskRow({ task, done, toggle, flash, extra, childDefaults }: RowProps) {
	const [open, setOpen] = useState(false)
	const [seen, setSeen] = useState<{ done: number; total: number } | null>(null)
	const isDoneNow = done(task)
	const overdue = !isDoneNow && task.due && task.due.start.getTime() < today().getTime()
	const subCount = Math.max(task.subIds.length, seen?.total ?? 0)
	const badge = subCount ? (seen ? `${seen.done}/${subCount}` : `${subCount}`) : "+"
	return (
		<li className={isDoneNow ? "task done" : "task"}>
			<div className="taskline">
				<Check done={isDoneNow} onClick={() => toggle(task)} label={`Mark ${task.name} ${isDoneNow ? "not done" : "done"}`} />
				<button className="tname" onClick={() => void openPage(task.page, { mode: "side_peek" })}>
					{task.name}
				</button>
				{extra}
				{task.due && <span className={overdue ? "due late" : "due"}>{spanLabel(task.due)}</span>}
				<button
					className={subCount ? "subs has" : "subs"}
					onClick={() => setOpen(!open)}
					aria-expanded={open}
					title={subCount ? `${subCount} subtask${subCount === 1 ? "" : "s"}` : "Add subtasks"}
				>
					{badge}
				</button>
			</div>
			{open && (
				<SubList
					task={task}
					done={done}
					toggle={toggle}
					flash={flash}
					childDefaults={childDefaults}
					onCount={setSeen}
				/>
			)}
		</li>
	)
}

function SubList({
	task,
	done,
	toggle,
	flash,
	childDefaults,
	onCount,
}: Omit<RowProps, "extra"> & { onCount: (c: { done: number; total: number }) => void }) {
	const subList = useSubtasksOf(task.id)
	const doneCount = subList.filter(done).length
	useEffect(() => {
		if (task.subIds.length === 0 || subList.length > 0) onCount({ done: doneCount, total: subList.length })
	}, [doneCount, subList.length, task.subIds.length, onCount])
	return (
		<ul className="sublist">
			{subList.map(s => (
				<li key={s.id} className={done(s) ? "task sub done" : "task sub"}>
					<div className="taskline">
						<Check done={done(s)} onClick={() => toggle(s)} label={`Mark ${s.name} done`} />
						<button className="tname" onClick={() => void openPage(s.page, { mode: "side_peek" })}>
							{s.name}
						</button>
						{s.due && <span className="due">{short(s.due.start)}</span>}
					</div>
				</li>
			))}
			<li>
				<AddInline
					small
					label="Add subtask"
					onAdd={async name => {
						const result = await addTask({ ...childDefaults, name, parentId: task.id })
						if (result.status === "error") {
							flash(`Couldn't add: ${result.error.message}`)
							return false
						}
						return true
					}}
				/>
			</li>
		</ul>
	)
}

export function Progress({ value, total, color }: { value: number; total: number; color: string }) {
	const pct = total > 0 ? Math.min(100, Math.round((value / total) * 100)) : 0
	return (
		<div className="bar" role="progressbar" aria-valuenow={pct} aria-valuemin={0} aria-valuemax={100}>
			<div style={{ width: `${pct}%`, background: color }} />
		</div>
	)
}
