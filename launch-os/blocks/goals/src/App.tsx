import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { openPage } from "@notionhq/custom-blocks/navigation"
import { useCachedQuery } from "../../../shared/cache"
import { useMemo, useState } from "react"
import { isoDay, numberOf, optionOf, pageKey, plural, short, textOf, today, tone, writeNumber } from "../../../shared/lib"
import { Chevron, Progress, TaskRow, addTask, byDue, tasksSource, toTask, useDoneToggle, useFlash, type Task } from "../../../shared/tasks"

const goalsSource = NotionDataSource.fromKey("goals")
type GoalPage = ReturnType<typeof goalsSource.page>

type Goal = {
	page: GoalPage
	id: string
	name: string
	done: number
	total: number | null
	color: string
	note: string
}

// Milestones: top-level tasks linked to a goal. Subtasks load under each one.
// Two small queries instead of every milestone ever: this year's dated ones,
// plus undated ones (Notion queries can't do "or").
const milestonesIn = (year: number) =>
	tasksSource.createQuery({
		filter: {
			and: [
				{ key: "goal", relation: { isNotEmpty: true } },
				{ key: "parent", relation: { isEmpty: true } },
				{ key: "due", date: { onOrAfter: `${year}-01-01` } },
				{ key: "due", date: { onOrBefore: `${year}-12-31` } },
			],
		},
		sorts: [{ key: "due", direction: "ascending" }],
	})
const undatedQuery = tasksSource.createQuery({
	filter: {
		and: [
			{ key: "goal", relation: { isNotEmpty: true } },
			{ key: "parent", relation: { isEmpty: true } },
			{ key: "due", date: { isEmpty: true } },
		],
	},
})

const MONTHS = ["January", "February", "March", "April", "May", "June", "July", "August", "September", "October", "November", "December"]

function colorOf(option: { name?: string; color?: string } | null) {
	const name = option?.name?.toLowerCase()
	if (name && tone(name) !== tone("default")) return name
	return option?.color ?? "default"
}

export function App() {
	const now = today()
	// In December the coming year is the one to plan.
	const [year, setYear] = useState(now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear())
	const goalQuery = useMemo(
		() => goalsSource.createQuery({ filter: { key: "year", select: { equals: String(year) } } }),
		[year],
	)
	const goalResult = useCachedQuery(goalsSource, goalQuery, `goals-${year}`, { limit: 50 })
	const milestoneQuery = useMemo(() => milestonesIn(year), [year])
	const taskResult = useCachedQuery(tasksSource, milestoneQuery, `milestones-${year}`, { limit: 400 })
	const undatedResult = useCachedQuery(tasksSource, undatedQuery, "milestones-undated", { limit: 100 })
	const { flash, toastView } = useFlash()
	const { doneOf, toggle } = useDoneToggle(flash)

	const goals: Goal[] = useMemo(
		() =>
			goalResult.items.map(({ page, data }) => ({
				page,
				id: pageKey(page),
				name: textOf(data, "name") || "Untitled goal",
				done: numberOf(data, "done") ?? 0,
				total: numberOf(data, "total"),
				color: colorOf(optionOf(data, "color")),
				note: textOf(data, "note"),
			})),
		[goalResult.items],
	)
	const goalById = new Map(goals.map(g => [g.id, g]))

	const milestones = useMemo(
		() =>
			taskResult.items
				.map(toTask)
				.filter(t => t.due && t.due.start.getFullYear() === year && t.goalIds.some(id => goalById.has(id)))
				.sort(byDue),
		// goalById changes with goals
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[taskResult.items, goals, year],
	)
	const undated = useMemo(
		() => undatedResult.items.map(toTask).filter(t => !t.due && t.goalIds.some(id => goalById.has(id))),
		// eslint-disable-next-line react-hooks/exhaustive-deps
		[undatedResult.items, goals],
	)

	const doneAll = milestones.filter(doneOf).length

	// The quarter we're in opens by default (or Q1 when planning next year).
	const currentQ = now.getFullYear() === year ? Math.floor(now.getMonth() / 3) : 0
	const [open, setOpen] = useState<Record<number, boolean>>({ [currentQ]: true })

	const goalTag = (t: Task) => {
		const g = t.goalIds.map(id => goalById.get(id)).find(Boolean)
		if (!g) return null
		const c = tone(g.color)
		return (
			<span className="tag" style={{ background: c.bg, color: c.text }}>
				{g.name}
			</span>
		)
	}

	async function add(name: string, goalId: string, month: number) {
		const due = isoDay(new Date(year, month + 1, 0))
		const result = await addTask({ name, goalId, due })
		if (result.status === "error") {
			flash(`Couldn't add: ${result.error.message}`)
			return false
		}
		flash(`Added to ${MONTHS[month]}: ${name}`)
		return true
	}

	return (
		<div className="wrap">
			<div className="head">
				<div>
					<h1>{year} Goals</h1>
					<div className="yearnav">
						<button className="linkbtn" onClick={() => setYear(year - 1)}>
							‹ {year - 1}
						</button>
						<button className="linkbtn" onClick={() => setYear(year + 1)}>
							{year + 1} ›
						</button>
					</div>
				</div>
				<div className="tally">
					<b>
						{doneAll} of {milestones.length}
					</b>
					<span>milestones done</span>
				</div>
			</div>

			{goalResult.status === "error" && <p className="note">Couldn't load goals: {goalResult.error.message}</p>}
			{goalResult.status === "success" && goals.length === 0 && (
				<p className="note">No goals for {year} yet. Add a row to your Goals database with Year set to {year}.</p>
			)}

			<div className="stats goals">
				{goals.map(g => (
					<GoalCard key={g.id} goal={g} milestones={milestones.filter(t => t.goalIds.includes(g.id))} doneOf={doneOf} flash={flash} />
				))}
			</div>

			<div className="sectionhead">
				<div className="lbl">Milestones, by quarter</div>
				<div className="actions">
					<button className="linkbtn" onClick={() => setOpen({ 0: true, 1: true, 2: true, 3: true })}>
						Open all
					</button>
					<button className="linkbtn" onClick={() => setOpen({})}>
						Close all
					</button>
				</div>
			</div>

			<div className="cards">
				{[0, 1, 2, 3].map(q => {
					const inQ = milestones.filter(t => Math.floor(t.due!.start.getMonth() / 3) === q)
					const qDone = inQ.filter(doneOf).length
					const next = inQ.find(t => !doneOf(t))
					const isOpen = !!open[q]
					return (
						<div className="card" key={q}>
							<button className="tg" onClick={() => setOpen({ ...open, [q]: !isOpen })} aria-expanded={isOpen}>
								<Chevron open={isOpen} />
								<span className="name">Q{q + 1}</span>
								<span className="next">
									{next ? `Next: ${next.name} · ${short(next.due!.start)}` : inQ.length ? "All done" : "Nothing planned yet"}
								</span>
								<Progress value={qDone} total={inQ.length} color="#2383e2" />
								<span className="count">
									{qDone} of {inQ.length}
								</span>
							</button>
							{isOpen && (
								<div className="cols" style={{ ["--n" as string]: 3 }}>
									{[0, 1, 2].map(i => {
										const month = q * 3 + i
										const list = inQ.filter(t => t.due!.start.getMonth() === month)
										const isNow = now.getFullYear() === year && now.getMonth() === month
										return (
											<div className={isNow ? "col now" : "col"} key={month}>
												<h4>
													{MONTHS[month]}
													{isNow && <span>now</span>}
												</h4>
												{list.length === 0 && <div className="empty">Nothing this month</div>}
												<ul className="tasks">
													{list.map(t => (
														<TaskRow
															key={t.id}
															task={t}
															done={doneOf}
															toggle={toggle}
															flash={flash}
															extra={goalTag(t)}
															childDefaults={{ goalId: t.goalIds[0] }}
														/>
													))}
												</ul>
												{goals.length > 0 && <AddMilestone goals={goals} onAdd={(name, goalId) => add(name, goalId, month)} />}
											</div>
										)
									})}
								</div>
							)}
						</div>
					)
				})}
			</div>

			{undated.length > 0 && (
				<div className="unsorted">
					<div className="lbl">No date yet</div>
					<ul className="tasks">
						{undated.map(t => (
							<TaskRow key={t.id} task={t} done={doneOf} toggle={toggle} flash={flash} extra={goalTag(t)} />
						))}
					</ul>
				</div>
			)}

			{toastView}
		</div>
	)
}

function GoalCard({
	goal,
	milestones,
	doneOf,
	flash,
}: {
	goal: Goal
	milestones: Task[]
	doneOf: (t: Task) => boolean
	flash: (m: string) => void
}) {
	const [editing, setEditing] = useState(false)
	const [value, setValue] = useState("")
	const [shown, setShown] = useState<number | null>(null)
	const done = shown ?? goal.done
	const c = tone(goal.color)
	const mDone = milestones.filter(doneOf).length

	async function save() {
		setEditing(false)
		const n = Number(value)
		if (value.trim() === "" || Number.isNaN(n) || n === goal.done) return
		setShown(n)
		const result = await goal.page.updateByKey({ properties: { done: writeNumber(n) } })
		if (result.status === "error") flash(`Couldn't save: ${result.error.message}`)
		setShown(null)
	}

	return (
		<div className="stat goal">
			<button className="k goalname" onClick={() => void openPage(goal.page, { mode: "side_peek" })}>
				{goal.name}
			</button>
			<div className="v">
				{editing ? (
					<input
						className="numedit"
						autoFocus
						inputMode="numeric"
						value={value}
						onChange={e => setValue(e.target.value)}
						onBlur={() => void save()}
						onKeyDown={e => {
							if (e.key === "Enter") void save()
							if (e.key === "Escape") setEditing(false)
						}}
					/>
				) : (
					<button
						className="numbtn"
						title="Update the number"
						onClick={() => {
							setValue(String(done))
							setEditing(true)
						}}
					>
						{done.toLocaleString()}
					</button>
				)}
				{goal.total !== null && <small> of {goal.total.toLocaleString()}</small>}
			</div>
			{goal.total !== null && <Progress value={done} total={goal.total} color={c.bar} />}
			<div className="goalfoot">
				{goal.note && <span>{goal.note}</span>}
				<span>
					{mDone} of {plural(milestones.length, "milestone")} done
				</span>
			</div>
		</div>
	)
}

function AddMilestone({ goals, onAdd }: { goals: Goal[]; onAdd: (name: string, goalId: string) => Promise<boolean> }) {
	const [open, setOpen] = useState(false)
	const [text, setText] = useState("")
	const [goalId, setGoalId] = useState(goals[0].id)
	const [busy, setBusy] = useState(false)
	async function submit() {
		const name = text.trim()
		if (!name) return
		setBusy(true)
		const ok = await onAdd(name, goalId)
		setBusy(false)
		if (ok) {
			setText("")
			setOpen(false)
		}
	}
	if (!open)
		return (
			<button className="add" onClick={() => setOpen(true)}>
				<span aria-hidden="true">+</span> Add milestone
			</button>
		)
	return (
		<div className="addbox">
			<input
				autoFocus
				value={text}
				disabled={busy}
				placeholder="Milestone, then Enter"
				onChange={e => setText(e.target.value)}
				onKeyDown={e => {
					if (e.key === "Enter") void submit()
					if (e.key === "Escape") setOpen(false)
				}}
			/>
			<select value={goalId} disabled={busy} onChange={e => setGoalId(e.target.value)} aria-label="Goal">
				{goals.map(g => (
					<option key={g.id} value={g.id}>
						{g.name}
					</option>
				))}
			</select>
		</div>
	)
}
