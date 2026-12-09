import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { useContainingPage, usePage } from "@notionhq/custom-blocks/react"
import { useCachedQuery } from "../../../shared/cache"
import { useMemo, useState } from "react"
import {
	LANE_COLOR,
	LANES,
	WINDOWS,
	daysBetween,
	numberOf,
	plural,
	short,
	spanLabel,
	spanOf,
	textOf,
	today,
	tone,
	type Span,
} from "../../../shared/lib"
import {
	AddInline,
	Chevron,
	Progress,
	TaskRow,
	addTask,
	byDue,
	tasksSource,
	toTask,
	useDoneToggle,
	useFlash,
	type Task,
} from "../../../shared/tasks"

const projects = NotionDataSource.fromKey("projects")

// The page id sits at the end of a Notion URL.
const idFromUrl = (url: string | null | undefined) => url?.replace(/-/g, "").match(/([0-9a-f]{32})(?:\?|$)/i)?.[1] ?? null

const PUT_IT = <p className="note">Put this block on a launch's page in Projects.</p>

export function App() {
	const containing = useContainingPage()
	if (containing.status === "loading") return <p className="note">Loading…</p>
	if (containing.status === "error") return <p className="note">Couldn't find this page: {containing.error.message}</p>
	if (containing.type !== "page") return PUT_IT
	return <Here page={containing.page} />
}

function Here({ page }: { page: Parameters<typeof usePage>[0] }) {
	const here = usePage(page)
	if (here.status === "loading") return <p className="note">Loading…</p>
	const projectId = here.status === "success" ? idFromUrl(here.url) : null
	if (!projectId) return PUT_IT
	return <Launch projectId={projectId} />
}

function Launch({ projectId }: { projectId: string }) {
	const project = usePage(projects.page(projectId))
	const query = useMemo(
		() =>
			tasksSource.createQuery({
				filter: {
					and: [
						{ key: "project", relation: { contains: projectId } },
						{ key: "parent", relation: { isEmpty: true } },
					],
				},
				sorts: [{ key: "due", direction: "ascending" }],
			}),
		[projectId],
	)
	const result = useCachedQuery(tasksSource, query, `tasks-${projectId}`, { limit: 200 })
	const tasks = useMemo(() => result.items.map(toTask), [result.items])
	const { flash, toastView } = useFlash()
	const { doneOf, toggle } = useDoneToggle(flash)
	const [closed, setClosed] = useState<Record<string, boolean>>({})

	if (project.status === "loading") return <p className="note">Loading…</p>
	if (project.status === "error")
		return <p className="note">This page isn't in the Projects database the block is set up with.</p>

	const name = textOf(project, "name") || "Launch"
	const start = spanOf(project, "start")?.start ?? null
	const opens = spanOf(project, "opens")?.start ?? null
	const closes = spanOf(project, "closes")?.start ?? null
	const delivery = spanOf(project, "delivery")?.start ?? null
	const end = spanOf(project, "due")?.start ?? null
	const sold = numberOf(project, "sold") ?? 0
	const capacity = numberOf(project, "capacity")
	const waitlist = numberOf(project, "waitlist") ?? 0

	const doneCount = tasks.filter(doneOf).length
	const now = today()

	const phases: { name: string; span: Span | null; color: string }[] = [
		{ name: "Warm-up", span: start && opens ? { start, end: new Date(opens.getTime() - 86_400_000) } : null, color: "#FADEC9" },
		{ name: "Selling", span: opens ? { start: opens, end: closes } : null, color: "#C14C8A" },
		{ name: "Deliver", span: delivery || end ? { start: delivery ?? closes ?? end!, end } : null, color: "#D3E5EF" },
	]
	const shown = phases.filter(p => p.span)
	const weight = (s: Span) => Math.max(1, s.end ? daysBetween(s.start, s.end) + 1 : 7)
	const grid = shown.map(p => `${weight(p.span!)}fr`).join(" ")

	const countdown = (() => {
		if (opens && now < opens) return { k: "Cart opens", v: `${daysBetween(now, opens)}`, sub: `days · ${short(opens)}` }
		if (closes && now <= closes) return { k: "Cart closes", v: `${daysBetween(now, closes)}`, sub: `days · ${short(closes)}` }
		if (end && now <= end) return { k: "Delivery ends", v: `${daysBetween(now, end)}`, sub: `days · ${short(end)}` }
		return null
	})()

	const unsorted = tasks.filter(t => !t.lane || !LANES.includes(t.lane as (typeof LANES)[number]))
	const lanes = [...LANES].map(lane => {
		const list = tasks.filter(t => t.lane === lane)
		const open = list.filter(t => !doneOf(t)).sort(byDue)
		return { lane, list, open, done: list.length - open.length }
	})
	const allOpen = (lane: string) => !closed[lane]

	const add = (lane: string, window?: string) => async (taskName: string) => {
		const r = await addTask({ name: taskName, lane, window, projectId })
		if (r.status === "error") {
			flash(`Couldn't add: ${r.error.message}`)
			return false
		}
		return true
	}

	return (
		<div className="wrap">
			<div className="head">
				<div>
					<h1>{name}</h1>
					{opens && (
						<div className="sub">
							Selling {short(opens)}
							{closes ? ` to ${short(closes)}` : ""}
							{delivery ? `. Delivery starts ${short(delivery)}.` : "."}
						</div>
					)}
				</div>
				<div className="tally">
					<b>
						{doneCount} of {tasks.length}
					</b>
					<span>tasks done</span>
				</div>
			</div>

			{shown.length > 0 && (
				<div className="phases">
					<div className="phasebar" style={{ gridTemplateColumns: grid }}>
						{shown.map(p => {
							const s = p.span!
							const span = (s.end ?? s.start).getTime() - s.start.getTime()
							const at = now < s.start ? null : now > (s.end ?? s.start) ? null : span ? (now.getTime() - s.start.getTime()) / span : 0
							return (
								<div key={p.name} style={{ background: p.color }}>
									{at !== null && <i style={{ left: `${at * 100}%` }} title="Today" />}
								</div>
							)
						})}
					</div>
					<div className="phaselabels" style={{ gridTemplateColumns: grid }}>
						{shown.map(p => (
							<span key={p.name} title={`${p.name} · ${spanLabel(p.span!)}`}>
								{p.name} · {spanLabel(p.span!)}
							</span>
						))}
					</div>
				</div>
			)}

			<div className="stats">
				<div className="stat">
					<div className="k">Spots sold</div>
					<div className="v">
						{sold} {capacity ? <small>of {capacity}</small> : null}
					</div>
					{capacity ? <Progress value={sold} total={capacity} color="#C14C8A" /> : null}
				</div>
				<div className="stat">
					<div className="k">Waitlist</div>
					<div className="v">{waitlist}</div>
				</div>
				{countdown ? (
					<div className="stat">
						<div className="k">{countdown.k}</div>
						<div className="v">
							{countdown.v} <small>{countdown.sub}</small>
						</div>
					</div>
				) : (
					<div className="stat">
						<div className="k">Tasks left</div>
						<div className="v">{tasks.length - doneCount}</div>
					</div>
				)}
			</div>

			<div className="sectionhead">
				<div className="lbl">The plan, by lane</div>
				<div className="actions">
					<button className="linkbtn" onClick={() => setClosed({})}>
						Open all
					</button>
					<button className="linkbtn" onClick={() => setClosed(Object.fromEntries(LANES.map(l => [l, true])))}>
						Close all
					</button>
				</div>
			</div>

			{result.status === "error" && <p className="note">Couldn't load tasks: {result.error.message}</p>}
			{result.status === "loading" && tasks.length === 0 && <p className="note">Loading tasks…</p>}

			<div className="cards">
				{lanes.map(({ lane, list, open, done }) => {
					const color = tone(LANE_COLOR[lane]).bar
					const isOpen = allOpen(lane)
					const next = open[0]
					return (
						<div className="card" key={lane}>
							<button className="tg" onClick={() => setClosed(c => ({ ...c, [lane]: isOpen }))} aria-expanded={isOpen}>
								<Chevron open={isOpen} />
								<span className="swatch" style={{ background: color }} />
								<span className="name">{lane}</span>
								<span className="next">
									{next ? `Next: ${next.name}${next.due ? ` · ${short(next.due.start)}` : ""}` : list.length ? "All done" : "No tasks yet"}
								</span>
								<Progress value={done} total={list.length} color={color} />
								<span className="count">
									{done} of {list.length}
								</span>
							</button>
							{isOpen && (
								<div className="cols" style={{ ["--n" as string]: 3 }}>
									{WINDOWS.map(window => {
										const inCol = list.filter(t => t.window === window).sort(byDue)
										const phase = phases.find(p => p.name === window)?.span
										const current = !!phase && now >= phase.start && now <= (phase.end ?? phase.start)
										return (
											<div className={current ? "col now" : "col"} key={window}>
												<h4>
													{window}
													{current && <span>now</span>}
												</h4>
												<ul className="tasks">
													{inCol.map(t => (
														<TaskRow
															key={t.id}
															task={t}
															done={doneOf}
															toggle={toggle}
															flash={flash}
															childDefaults={{ lane, window, projectId }}
														/>
													))}
												</ul>
												<AddInline label="Add task" onAdd={add(lane, window)} />
											</div>
										)
									})}
								</div>
							)}
							{isOpen && list.some(t => !t.window) && (
								<NoWindow tasks={list.filter(t => !t.window)} rest={{ doneOf, toggle, flash, lane, projectId }} />
							)}
						</div>
					)
				})}
			</div>

			{unsorted.length > 0 && (
				<div className="unsorted">
					<div className="lbl">No lane yet · {plural(unsorted.length, "task")}</div>
					<p className="note">Give these a Lane and Window in the task to place them above.</p>
					<ul className="tasks">
						{unsorted.sort(byDue).map(t => (
							<TaskRow key={t.id} task={t} done={doneOf} toggle={toggle} flash={flash} childDefaults={{ projectId }} />
						))}
					</ul>
				</div>
			)}
			{toastView}
		</div>
	)
}

function NoWindow({
	tasks,
	rest,
}: {
	tasks: Task[]
	rest: {
		doneOf: (t: Task) => boolean
		toggle: (t: Task) => void
		flash: (m: string) => void
		lane: string
		projectId: string
	}
}) {
	return (
		<div className="col nowindow">
			<h4>No window set</h4>
			<ul className="tasks">
				{tasks.sort(byDue).map(t => (
					<TaskRow
						key={t.id}
						task={t}
						done={rest.doneOf}
						toggle={rest.toggle}
						flash={rest.flash}
						childDefaults={{ lane: rest.lane, projectId: rest.projectId }}
					/>
				))}
			</ul>
		</div>
	)
}
