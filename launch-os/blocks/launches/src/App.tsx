import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { openPage } from "@notionhq/custom-blocks/navigation"
import { useCachedQuery } from "../../../shared/cache"
import { useMemo, useState } from "react"
import { DAY, LANE_COLOR, LANES, isDone, nameOf, pageKey, short, spanOf, textOf, today, tone } from "../../../shared/lib"
import { Chevron, byDue, tasksSource, toTask } from "../../../shared/tasks"

const projects = NotionDataSource.fromKey("projects")
type ProjectPage = ReturnType<typeof projects.page>

const launchQuery = projects.createQuery({
	filter: { key: "launch", checkbox: { equals: true } },
	sorts: [{ key: "opens", direction: "ascending" }],
})

// Top-level launch tasks (those with a lane), for each launch's next steps.
const laneTasks = tasksSource.createQuery({
	filter: {
		and: [
			{ key: "lane", select: { isNotEmpty: true } },
			{ key: "project", relation: { isNotEmpty: true } },
			{ key: "parent", relation: { isEmpty: true } },
			{ key: "status", status: { groupDoesNotEqual: "Complete" } },
		],
	},
	sorts: [{ key: "due", direction: "ascending" }],
})

// Shop launches sit on their own row. Everything else is Virtually Molli.
const SHOP_AREA = "Product"

type Launch = {
	page: ProjectPage
	id: string
	name: string
	row: "VM" | "Shop"
	warm: Date | null
	opens: Date | null
	closes: Date | null
	deliver: Date | null
	end: Date | null
	status: string | null
}

const MONTHS = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"]

const COLORS = {
	VM: { warm: "#DBEDDB", warmText: "#2B593F", sell: "#448361" },
	Shop: { warm: "#D3E5EF", warmText: "#28456C", sell: "#337EA9" },
}

export function App() {
	const result = useCachedQuery(projects, launchQuery, "launches", { limit: 100 })
	const taskResult = useCachedQuery(tasksSource, laneTasks, "lane-tasks", { limit: 300 })
	const now = today()
	// In December the coming year is the one to plan.
	const [year, setYear] = useState(now.getMonth() === 11 ? now.getFullYear() + 1 : now.getFullYear())
	const [openId, setOpenId] = useState<string | null | undefined>(undefined)

	const launches: Launch[] = useMemo(
		() =>
			result.items.map(({ page, data }) => {
				const opens = spanOf(data, "opens")?.start ?? null
				const closes = spanOf(data, "closes")?.start ?? null
				return {
					page,
					id: pageKey(page),
					name: textOf(data, "name") || "Untitled launch",
					row: nameOf(data, "area") === SHOP_AREA ? "Shop" : "VM",
					warm: spanOf(data, "start")?.start ?? null,
					opens,
					closes,
					deliver: spanOf(data, "delivery")?.start ?? null,
					end: spanOf(data, "due")?.start ?? null,
					status: nameOf(data, "status"),
				}
			}),
		[result.items],
	)

	const tasks = useMemo(() => taskResult.items.map(toTask), [taskResult.items])

	const yearStart = new Date(year, 0, 1)
	const yearEnd = new Date(year + 1, 0, 1)
	const inYear = launches.filter(l => {
		const a = l.warm ?? l.opens
		const b = l.end ?? l.closes ?? l.opens
		return a && b && a < yearEnd && b >= yearStart
	})
	const finished = (l: Launch) => l.status === "Complete" || l.status === "Cancelled"
	const doneCount = inYear.filter(finished).length
	const upcoming = inYear.filter(l => !finished(l) && (l.end ?? l.closes ?? l.opens)! >= now)
	const firstOpen = openId === undefined ? upcoming[0]?.id ?? null : openId

	const pos = (d: Date) => Math.min(100, Math.max(0, ((d.getTime() - yearStart.getTime()) / (yearEnd.getTime() - yearStart.getTime())) * 100))
	const nowPos = now >= yearStart && now < yearEnd ? pos(now) : null

	const bars = (row: "VM" | "Shop") =>
		inYear
			.filter(l => l.row === row)
			.flatMap(l => {
				const c = COLORS[row]
				const parts: { key: string; from: Date; to: Date; bg: string; fg: string; label?: string; border?: string }[] = []
				const sellEnd = l.closes ?? (l.opens ? new Date(l.opens.getTime() + 6 * DAY) : null)
				if (l.warm && l.opens) parts.push({ key: "w", from: l.warm, to: l.opens, bg: c.warm, fg: c.warmText, label: l.name })
				if (l.opens && sellEnd)
					parts.push({ key: "s", from: l.opens, to: new Date(sellEnd.getTime() + DAY), bg: c.sell, fg: "#fff", label: l.warm ? undefined : l.name })
				const dStart = l.deliver ?? (l.end ? sellEnd : null)
				if (dStart && l.end && l.end > dStart) parts.push({ key: "d", from: dStart, to: new Date(l.end.getTime() + DAY), bg: "#fff", fg: c.warmText, border: `1px dashed ${c.sell}` })
				return parts.map(p => (
					<button
						key={l.id + p.key}
						className="tl-bar"
						title={`${l.name}`}
						onClick={() => void openPage(l.page, { mode: "side_peek" })}
						style={{
							left: `${pos(p.from)}%`,
							width: `${Math.max(0.6, pos(p.to) - pos(p.from))}%`,
							background: p.bg,
							border: p.border,
							color: p.fg,
							opacity: finished(l) ? 0.5 : 1,
						}}
					>
						{p.label && <span>{p.label}</span>}
					</button>
				))
			})

	return (
		<div className="wrap">
			<div className="head">
				<div>
					<h1>{year} Launches</h1>
					<div className="yearnav">
						<button className="linkbtn" onClick={() => setYear(year - 1)} aria-label="Previous year">
							‹ {year - 1}
						</button>
						<button className="linkbtn" onClick={() => setYear(year + 1)} aria-label="Next year">
							{year + 1} ›
						</button>
					</div>
				</div>
				<div className="tally">
					<b>
						{doneCount} of {inYear.length}
					</b>
					<span>launches done</span>
				</div>
			</div>

			{result.status === "error" && <p className="note">Couldn't load launches: {result.error.message}</p>}

			<div className="timeline">
				<div className="tl-months">
					<span />
					<div>
						{MONTHS.map(m => (
							<span key={m}>{m}</span>
						))}
					</div>
				</div>
				{(["VM", "Shop"] as const).map(row => (
					<div className="tl-row" key={row}>
						<span className="tl-name">{row === "VM" ? "Virtually Molli" : "Shortcut Shop"}</span>
						<div className="tl-track">
							{MONTHS.map((m, i) => (
								<i key={m} className="tl-grid" style={{ left: `${(i / 12) * 100}%` }} />
							))}
							{nowPos !== null && <i className="tl-now" style={{ left: `${nowPos}%` }} />}
							{bars(row)}
						</div>
					</div>
				))}
				<div className="legend">
					<span>
						<i style={{ background: COLORS.VM.warm }} />
						Warm-up
					</span>
					<span>
						<i style={{ background: COLORS.VM.sell }} />
						Selling
					</span>
					<span>
						<i style={{ background: "#fff", border: `1px dashed ${COLORS.VM.sell}` }} />
						Deliver
					</span>
					<span>
						<i style={{ background: COLORS.Shop.sell }} />
						Shop launch
					</span>
				</div>
			</div>

			<div className="sectionhead">
				<div className="lbl">Up next</div>
			</div>
			{result.status === "success" && upcoming.length === 0 && (
				<p className="note">No launches left this year. Tick "Launch?" on a project to add one.</p>
			)}
			<div className="cards">
				{upcoming.map(l => {
					const isOpen = firstOpen === l.id
					const mine = tasks.filter(t => t.projectIds.includes(l.id))
					const when = l.opens ? `Selling ${short(l.opens)}${l.closes ? ` to ${short(l.closes)}` : ""}` : "Dates not set"
					const c = COLORS[l.row]
					return (
						<div className="card" key={l.id}>
							<button className="tg" onClick={() => setOpenId(isOpen ? null : l.id)} aria-expanded={isOpen}>
								<Chevron open={isOpen} />
								<span className="swatch" style={{ background: c.sell }} />
								<span className="name">{l.name}</span>
								<span className="next">{when}</span>
								<span className="count">{mine.length ? `${mine.length} open` : "No tasks yet"}</span>
							</button>
							{isOpen && (
								<div className="launchbody">
									{mine.length === 0 ? (
										<p className="note">
											No tasks yet. Open the launch page and add the plan with the Launch plan block.
										</p>
									) : (
										<div className="lanegrid">
											{LANES.map(lane => {
												const list = mine.filter(t => t.lane === lane).sort(byDue)
												const next = list.find(t => !isDone(t.status))
												return (
													<div key={lane} className="lanecell">
														<div className="lanehead">
															<span className="swatch" style={{ background: tone(LANE_COLOR[lane]).bar }} />
															{lane}
															<span className="muted">{list.length} open</span>
														</div>
														{next ? (
															<button className="tname" onClick={() => void openPage(next.page, { mode: "side_peek" })}>
																{next.name}
																{next.due && <span className="due"> · {short(next.due.start)}</span>}
															</button>
														) : (
															<span className="muted">Nothing open</span>
														)}
													</div>
												)
											})}
										</div>
									)}
									<button className="linkbtn" onClick={() => void openPage(l.page, { mode: "center_peek" })}>
										Open launch page
									</button>
								</div>
							)}
						</div>
					)
				})}
			</div>
		</div>
	)
}
