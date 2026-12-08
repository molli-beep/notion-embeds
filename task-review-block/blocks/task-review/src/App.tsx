import { NotionDataSource } from "@notionhq/custom-blocks/data-sources"
import { openExternalUrl, openPage } from "@notionhq/custom-blocks/navigation"
import type { NotionPageData, NotionPagePropertyWrites } from "@notionhq/custom-blocks/pages"
import { useQuerySubscription, useTheme } from "@notionhq/custom-blocks/react"
import { useEffect, useMemo, useRef, useState } from "react"

const drafts = NotionDataSource.fromKey("drafts")
type DraftPage = ReturnType<typeof drafts.page>

type Tab = "Proposed" | "Needs fix"

const toReview = drafts.createQuery({
	filter: { key: "status", select: { equals: "Proposed" } },
	sorts: [{ key: "created", direction: "descending" }],
})
const needsFix = drafts.createQuery({
	filter: { key: "status", select: { equals: "Needs fix" } },
	sorts: [{ key: "created", direction: "descending" }],
})

// Fallback option lists, used if the binding doesn't report the column's options.
const FALLBACK_OPTIONS: Record<string, string[]> = {
	goesTo: ["Moxie", "Notion"],
	owner: ["Molli", "VA", "Client"],
	effort: ["XS (<10m)", "S (10-30m)", "M (30-90m)", "L (2-4h)", "XL (project)"],
}

// ---------- reading property values ----------

type Loose = { type?: string; restricted?: boolean; [k: string]: unknown }

function prop(data: NotionPageData, key: string): Loose | null {
	const value = data.getPropertyByKey(key) as Loose | null
	if (!value || value.restricted) return null
	return value
}

function textOf(data: NotionPageData, key: string): string {
	const value = prop(data, key)
	const items = (value?.type === "title" ? value.title : value?.richText) as
		| { plainText?: string }[]
		| null
		| undefined
	return (items ?? []).map(item => item.plainText ?? "").join("")
}

function selectOf(data: NotionPageData, key: string): string | null {
	const value = prop(data, key)
	const option = value?.select as { name?: string } | null | undefined
	return option?.name ?? null
}

function dateOf(data: NotionPageData, key: string): string | null {
	const value = prop(data, key)
	const date = value?.date as { start?: string } | null | undefined
	return date?.start ? date.start.slice(0, 10) : null
}

function urlOf(data: NotionPageData, key: string): string | null {
	const value = prop(data, key)
	return typeof value?.url === "string" && value.url ? value.url : null
}

function readDraft(data: NotionPageData) {
	return {
		task: textOf(data, "task"),
		details: textOf(data, "details").replace(/<br\s*\/?>/gi, "\n").trim(),
		goesTo: selectOf(data, "goesTo"),
		client: textOf(data, "client"),
		moxieProject: textOf(data, "moxieProject"),
		owner: selectOf(data, "owner"),
		effort: selectOf(data, "effort"),
		due: dateOf(data, "due"),
		source: selectOf(data, "source"),
		sourceLink: urlOf(data, "sourceLink"),
		created: data.createdTime,
	}
}

type Draft = ReturnType<typeof readDraft>

// ---------- writing ----------

function richText(value: string) {
	return [{ type: "text", text: { content: value }, plainText: value }]
}

const write = {
	text: (key: string, value: string) =>
		({ [key]: { type: key === "task" ? "title" : "rich_text", ...(key === "task" ? { title: richText(value) } : { richText: richText(value) }) } }) as NotionPagePropertyWrites,
	select: (key: string, value: string | null) =>
		({ [key]: { type: "select", select: value ? { name: value } : null } }) as NotionPagePropertyWrites,
	date: (key: string, value: string | null) =>
		({ [key]: { type: "date", date: value ? { start: value } : null } }) as NotionPagePropertyWrites,
}

// ---------- small helpers ----------

function useSelectOptions() {
	const [options, setOptions] = useState(FALLBACK_OPTIONS)
	useEffect(
		() =>
			drafts.subscribe(state => {
				if (state.status !== "success" || state.type !== "available") return
				const next: Record<string, string[]> = { ...FALLBACK_OPTIONS }
				for (const key of Object.keys(FALLBACK_OPTIONS)) {
					const schema = state.getPropertyByKey(key) as unknown as
						| { options?: { name: string }[]; select?: { options?: { name: string }[] } }
						| null
					const list = schema?.options ?? schema?.select?.options
					if (list?.length) next[key] = list.map(option => option.name)
				}
				setOptions(next)
			}),
		[],
	)
	return options
}

function formatDue(due: string | null) {
	if (!due) return null
	const [y, m, d] = due.split("-").map(Number)
	const date = new Date(y, m - 1, d)
	const today = new Date()
	today.setHours(0, 0, 0, 0)
	const days = Math.round((date.getTime() - today.getTime()) / 86_400_000)
	const label = date.toLocaleDateString(undefined, { month: "short", day: "numeric" })
	if (days < 0) return { label: `Was due ${label}`, tone: "late" }
	if (days === 0) return { label: "Due today", tone: "soon" }
	if (days === 1) return { label: "Due tomorrow", tone: "soon" }
	if (days <= 7) return { label: `Due ${label}`, tone: "soon" }
	return { label: `Due ${label}`, tone: "later" }
}

function timeAgo(iso: string | null) {
	if (!iso) return ""
	const minutes = Math.round((Date.now() - new Date(iso).getTime()) / 60_000)
	if (minutes < 60) return `${Math.max(minutes, 1)}m ago`
	const hours = Math.round(minutes / 60)
	if (hours < 24) return `${hours}h ago`
	const days = Math.round(hours / 24)
	return days === 1 ? "yesterday" : `${days}d ago`
}

// ---------- app ----------

type Toast = { message: string; undo?: () => void }

export function App() {
	const theme = useTheme()
	const [tab, setTab] = useState<Tab>("Proposed")
	const [sourceFilter, setSourceFilter] = useState<"All" | "Meeting" | "ClickUp">("All")
	const [hidden, setHidden] = useState<Set<string>>(new Set())
	const [toast, setToast] = useState<Toast | null>(null)
	const toastTimer = useRef<number | undefined>(undefined)
	const options = useSelectOptions()

	const review = useQuerySubscription(toReview)
	const fix = useQuerySubscription(needsFix)
	const results = tab === "Proposed" ? review : fix

	const items = useMemo(
		() =>
			results.items
				.filter(item => !hidden.has(item.page.target.pageId))
				.map(item => ({ ...item, draft: readDraft(item.data) }))
				.filter(item => sourceFilter === "All" || item.draft.source === sourceFilter),
		[results.items, hidden, sourceFilter],
	)

	function showToast(next: Toast) {
		window.clearTimeout(toastTimer.current)
		setToast(next)
		toastTimer.current = window.setTimeout(() => setToast(null), 6000)
	}

	async function setStatus(page: DraftPage, task: string, status: string, from: Tab) {
		const id = page.target.pageId
		setHidden(prev => new Set(prev).add(id))
		const result = await page.updateByKey({ properties: write.select("status", status) })
		if (result.status === "error") {
			setHidden(prev => {
				const next = new Set(prev)
				next.delete(id)
				return next
			})
			showToast({ message: `Couldn't save that: ${result.error.message}` })
			return
		}
		const verb =
			{ Approved: "Approved", Skipped: "Skipped", "Needs fix": "Moved to Needs fix", Proposed: "Moved back to review" }[
				status
			] ?? "Saved"
		showToast({
			message: `${verb}: ${task || "Untitled task"}`,
			undo: async () => {
				setToast(null)
				await page.updateByKey({ properties: write.select("status", from) })
				setHidden(prev => {
					const next = new Set(prev)
					next.delete(id)
					return next
				})
			},
		})
	}

	const counts = {
		Proposed: review.items.filter(item => !hidden.has(item.page.target.pageId)).length,
		"Needs fix": fix.items.filter(item => !hidden.has(item.page.target.pageId)).length,
	}

	return (
		<div className={`board theme-${theme}`}>
			<header className="board-head">
				<div>
					<p className="eyebrow">Task drafts</p>
					<h1>
						{counts.Proposed === 0 ? "You're all caught up" : `${counts.Proposed} to review`}
					</h1>
				</div>
				<div className="tabs" role="tablist">
					{(["Proposed", "Needs fix"] as Tab[]).map(name => (
						<button
							key={name}
							role="tab"
							aria-selected={tab === name}
							className={`tab ${tab === name ? "is-on" : ""}`}
							onClick={() => setTab(name)}
						>
							{name === "Proposed" ? "To review" : "Needs fix"}
							<span className="count">{counts[name]}</span>
						</button>
					))}
				</div>
			</header>

			<div className="filters" aria-label="Filter by source">
				{(["All", "Meeting", "ClickUp"] as const).map(name => (
					<button
						key={name}
						className={`chip ${sourceFilter === name ? "is-on" : ""}`}
						aria-pressed={sourceFilter === name}
						onClick={() => setSourceFilter(name)}
					>
						{name === "Meeting" ? "From meetings" : name === "ClickUp" ? "From ClickUp" : "All sources"}
					</button>
				))}
			</div>

			{results.status === "loading" && results.items.length === 0 && (
				<p className="state" role="status">Loading your drafts…</p>
			)}
			{results.status === "error" && (
				<p className="state state-error" role="alert">
					I couldn't load the drafts: {results.error.message}. Check that the block is connected to Task
					Drafts in its Data access settings.
				</p>
			)}
			{results.status === "success" && items.length === 0 && (
				<div className="empty">
					<div className="note">
						{tab === "Proposed" ? "Nothing waiting on you here." : "Nothing needs fixing."}
					</div>
				</div>
			)}

			<ul className="cards">
				{items.map(({ page, draft }) => (
					<DraftCard
						key={page.target.pageId}
						page={page}
						draft={draft}
						tab={tab}
						options={options}
						onStatus={(status: string) => void setStatus(page, draft.task, status, tab)}
						onError={message => showToast({ message })}
					/>
				))}
			</ul>

			{results.hasMore && <p className="more">Showing the newest drafts. Clear a few to see the rest.</p>}

			{toast && (
				<div className="toast" role="status">
					<span>{toast.message}</span>
					{toast.undo && (
						<button className="toast-undo" onClick={() => void toast.undo?.()}>
							Undo
						</button>
					)}
				</div>
			)}
		</div>
	)
}

// ---------- card ----------

function DraftCard(props: {
	page: DraftPage
	draft: Draft
	tab: Tab
	options: Record<string, string[]>
	onStatus: (status: string) => void
	onError: (message: string) => void
}) {
	const { page, draft, tab, options, onStatus, onError } = props
	const [open, setOpen] = useState(false)
	const [title, setTitle] = useState(draft.task)
	const [client, setClient] = useState(draft.client)
	const [project, setProject] = useState(draft.moxieProject)

	useEffect(() => setTitle(draft.task), [draft.task])
	useEffect(() => setClient(draft.client), [draft.client])
	useEffect(() => setProject(draft.moxieProject), [draft.moxieProject])

	async function save(properties: NotionPagePropertyWrites) {
		const result = await page.updateByKey({ properties })
		if (result.status === "error") onError(`Couldn't save that: ${result.error.message}`)
	}

	const due = formatDue(draft.due)
	const isMoxie = draft.goesTo === "Moxie"
	const missing = isMoxie && (!client.trim() || !project.trim())
	const longDetails = draft.details.length > 220 || draft.details.split("\n").length > 4

	return (
		<li className={`card source-${(draft.source ?? "other").toLowerCase()}`}>
			<div className="card-top">
				<span className="sticker">{draft.source === "ClickUp" ? "ClickUp" : draft.source === "Meeting" ? "Meeting" : "Draft"}</span>
				<span className="ago">{timeAgo(draft.created)}</span>
				{due && <span className={`due due-${due.tone}`}>{due.label}</span>}
			</div>

			<textarea
				className="title"
				aria-label="Task name"
				rows={1}
				value={title}
				onChange={event => setTitle(event.target.value)}
				onBlur={() => title !== draft.task && void save(write.text("task", title.trim()))}
			/>

			{draft.details && (
				<div className={`details ${open || !longDetails ? "is-open" : ""}`}>
					<p>{draft.details}</p>
					{longDetails && (
						<button className="link" onClick={() => setOpen(!open)}>
							{open ? "Show less" : "Show more"}
						</button>
					)}
				</div>
			)}

			<div className="fields">
				<label className="field">
					<span>Goes to</span>
					<div className="seg" role="radiogroup" aria-label="Goes to">
						{options.goesTo.map(name => (
							<button
								key={name}
								role="radio"
								aria-checked={draft.goesTo === name}
								className={draft.goesTo === name ? "is-on" : ""}
								onClick={() => void save(write.select("goesTo", name))}
							>
								{name}
							</button>
						))}
					</div>
				</label>

				{isMoxie && (
					<>
						<label className="field">
							<span>Client</span>
							<input
								value={client}
								placeholder="Exact Moxie client name"
								onChange={event => setClient(event.target.value)}
								onBlur={() => client !== draft.client && void save(write.text("client", client.trim()))}
							/>
						</label>
						<label className="field">
							<span>Moxie project</span>
							<input
								value={project}
								placeholder="Exact Moxie project name"
								onChange={event => setProject(event.target.value)}
								onBlur={() =>
									project !== draft.moxieProject && void save(write.text("moxieProject", project.trim()))
								}
							/>
						</label>
					</>
				)}

				<label className="field">
					<span>Owner</span>
					<select
						value={draft.owner ?? ""}
						onChange={event => void save(write.select("owner", event.target.value || null))}
					>
						<option value="">Not set</option>
						{options.owner.map(name => (
							<option key={name}>{name}</option>
						))}
					</select>
				</label>

				<label className="field">
					<span>Effort</span>
					<select
						value={draft.effort ?? ""}
						onChange={event => void save(write.select("effort", event.target.value || null))}
					>
						<option value="">Not set</option>
						{options.effort.map(name => (
							<option key={name}>{name}</option>
						))}
					</select>
				</label>

				<label className="field">
					<span>Due</span>
					<input
						type="date"
						value={draft.due ?? ""}
						onChange={event => void save(write.date("due", event.target.value || null))}
					/>
				</label>
			</div>

			{missing && <p className="hint">Moxie needs the exact client and project names before this can go over.</p>}

			<div className="actions">
				<button className="btn btn-primary" disabled={missing} onClick={() => onStatus("Approved")}>
					Approve
				</button>
				{tab === "Proposed" ? (
					<button className="btn btn-secondary" onClick={() => onStatus("Needs fix")}>
						Needs fix
					</button>
				) : (
					<button className="btn btn-secondary" onClick={() => onStatus("Proposed")}>
						Back to review
					</button>
				)}
				<button className="btn btn-ghost" onClick={() => onStatus("Skipped")}>
					Skip
				</button>
				<span className="spacer" />
				{draft.sourceLink?.startsWith("https://app.clickup.com") && (
					<button className="link" onClick={() => void openExternalUrl(draft.sourceLink!)}>
						Open in ClickUp
					</button>
				)}
				<button
					className="link"
					onClick={async () => {
						const result = await openPage(page, { mode: "side_peek" })
						if (result.status === "error") onError(result.error.message)
					}}
				>
					Open draft
				</button>
			</div>
		</li>
	)
}
