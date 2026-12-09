// Sample rows shaped like the SDK's property values. Look-only.
type V = Record<string, any>
type Row = { id: string; source: string; props: V }
const listeners = new Set<() => void>()
let n = 0
const id = () => (++n).toString(16).padStart(32, "0")
export const SORTED = "5032a1b2c3d4e5f60718293a4b5c6d7e"

const t = (s: string) => ({ type: "title", title: [{ plainText: s }] })
const rt = (s: string) => ({ type: "rich_text", richText: [{ plainText: s }] })
const sel = (s: string | null) => ({ type: "select", select: s ? { name: s } : null })
const color = (name: string, c: string) => ({ type: "select", select: { name, color: c } })
const st = (s: string) => ({ type: "status", status: { name: s } })
const d = (s: string | null) => ({ type: "date", date: s ? { start: s } : null })
const rel = (ids: string[]) => ({ type: "relation", relation: ids.map(i => ({ id: i })) })
const num = (x: number | null) => ({ type: "number", number: x })
const cb = (b: boolean) => ({ type: "checkbox", checkbox: b })
const ms = (xs: string[]) => ({ type: "multi_select", multiSelect: xs.map(name => ({ name })) })

const rows: Row[] = []
const add = (source: string, props: V, rid = id()) => (rows.push({ id: rid, source, props }), rid)

function project(name: string, area: string, start: string | null, opens: string, closes: string, delivery: string | null, due: string | null, rid?: string) {
	return add("projects", { name: t(name), status: st("Planning"), launch: cb(true), area: sel(area), start: d(start), opens: d(opens), closes: d(closes), delivery: d(delivery), due: d(due), sold: num(2), capacity: num(10), waitlist: num(14) }, rid)
}
project("Sorted, round 1", "Services", "2026-12-28", "2027-02-08", "2027-02-21", "2027-03-02", "2027-04-13", SORTED)
project("Shop spring relaunch", "Product", "2027-03-01", "2027-03-22", "2027-03-26", null, null)
const builds = project("Builds sprint", "Services", "2027-04-05", "2027-05-03", "2027-05-14", "2027-05-24", "2027-06-30")
project("Shop: Notion + AI", "Product", "2027-05-24", "2027-06-07", "2027-06-11", null, null)
project("Sorted, round 2", "Services", "2027-08-02", "2027-09-13", "2027-09-26", "2027-10-05", "2027-11-16")
project("Shop fall drop", "Product", "2027-10-04", "2027-10-25", "2027-10-29", null, null)
project("Shop Black Friday", "Product", "2027-11-08", "2027-11-22", "2027-11-29", null, null)
project("Builds, Sorted grads first", "Services", null, "2027-12-06", "2027-12-17", null, null)

function task(name: string, lane: string | null, win: string | null, due: string | null, status = "To Do", extra: V = {}) {
	return add("tasks", { name: t(name), status: st(status), due: d(due), owner: sel("Molli"), area: sel(null), lane: sel(lane), window: sel(win), project: rel([SORTED]), parent: rel([]), subtasks: rel([]), goal: rel([]), ...extra })
}
task("Write the warm-up email series", "Marketing", "Warm-up", "2026-12-30", "Done")
const reel = task("Film 3 behind-the-scenes reels", "Marketing", "Warm-up", "2027-01-08")
task("Free workshop: Sort your systems", "Marketing", "Warm-up", "2027-01-26")
task("Cart-open announcement", "Marketing", "Selling", "2027-02-08")
task("Last-call emails", "Marketing", "Selling", "2027-02-19")
task("Waitlist early access offer", "Sales", "Warm-up", "2027-01-30")
task("Book 10 discovery calls", "Sales", "Selling", "2027-02-14")
task("Follow up with every call", "Sales", "Selling", "2027-02-21")
task("Set up checkout and payment plan", "Ops", "Warm-up", "2027-01-20", "In Progress")
task("Welcome automation in Kit", "Ops", "Selling", "2027-02-06")
task("Cohort Circle space", "Ops", "Deliver", "2027-02-26")
task("Session 1: Map your week", "Delivery", "Deliver", "2027-03-02")
task("Workbook for week 1", "Delivery", "Deliver", "2027-02-28")
task("Ask for testimonials", "Delivery", "Deliver", "2027-04-13")
task("Decide on bonus", null, null, null)
const subs = [task("Outline shots", null, null, "2027-01-04", "Done", { project: rel([]), parent: rel([reel]) }), task("Film on Tuesday", null, null, "2027-01-06", "To Do", { project: rel([]), parent: rel([reel]) })]
rows.find(r => r.id === reel)!.props.subtasks = rel(subs)
add("tasks", { name: t("Builds sales page"), status: st("To Do"), due: d("2027-04-10"), lane: sel("Marketing"), window: sel("Warm-up"), project: rel([builds]), parent: rel([]), subtasks: rel([]), goal: rel([]) })

function goal(name: string, done: number, total: number, c: string, note: string) {
	return add("goals", { name: t(name), done: num(done), total: num(total), year: sel("2027"), color: color(c[0].toUpperCase() + c.slice(1), c), note: rt(note) })
}
const g1 = goal("Newsletter list", 290, 1500, "green", "1,500 subscribers by Dec 31")
const g2 = goal("Sell out Sorted", 0, 10, "pink", "One round, 10 spots")
const g3 = goal("YouTube", 0, 12, "blue", "One video a month")
const g4 = goal("LinkedIn", 0, 52, "purple", "A post every week")
const g5 = goal("Shortcut Shop", 0, 4, "orange", "Four shop launches")
function milestone(name: string, g: string, due: string, status = "To Do") {
	return add("tasks", { name: t(name), status: st(status), due: d(due), lane: sel(null), window: sel(null), project: rel([]), parent: rel([]), subtasks: rel([]), goal: rel([g]) })
}
milestone("350 subscribers", g1, "2027-02-07")
milestone("Sell 5 Sorted spots", g2, "2027-02-21")
milestone("First YouTube video", g3, "2027-01-29", "Done")
milestone("425 subscribers", g1, "2027-03-31")
milestone("3 testimonials from round 1", g2, "2027-03-31")
milestone("Shop relaunch", g5, "2027-03-26")
milestone("3 videos this quarter", g3, "2027-06-30")
milestone("750 subscribers", g1, "2027-06-30")
milestone("25 on Sorted waitlist", g2, "2027-06-30")
milestone("Platform upgrades", g4, "2027-08-28")
milestone("1,000 subscribers", g1, "2027-09-30")
milestone("Case study", g2, "2027-11-15")
milestone("1,500 subscribers", g1, "2027-12-31")

const post = (src: string, name: string, status: string, date: string, plat?: string[]) =>
	add(src, { name: t(name), status: st(status), date: d(date), ...(plat ? { platform: ms(plat) } : {}) })
post("social", "3 signs your systems are holding you back", "Published", "2026-12-01", ["Instagram"])
post("social", "My Notion home tour", "Published", "2026-12-03", ["YouTube"])
post("social", "What a VA actually does", "Scheduled", "2026-12-10", ["LinkedIn"])
post("social", "Weekly reset routine", "Drafting", "2026-12-08", ["Threads"])
post("social", "Holiday hours", "Ready", "2026-12-15", ["Instagram"])
post("social", "Year in review carousel", "Idea", "2026-12-29", ["Instagram"])
post("social", "Desk setup", "Didn't Post/Canceled/Skipped", "2026-12-05", ["Facebook"])
post("social", "Systems before scale", "Scheduled", "2026-12-10", ["Threads"])
post("social", "Client win: onboarding in a day", "Idea", "2026-12-10", ["Instagram"])
post("social", "Q&A Friday", "Idea", "2026-12-10", ["LinkedIn"])
post("email", "The one system I'd keep", "Sent", "2026-12-02")
post("email", "Sorted is coming", "Editing", "2026-12-16")
post("email", "Your 2027 planning kit", "Idea", "2026-12-30")
post("blog", "How I plan a launch in Notion", "Drafting", "2026-12-18")

const DONE = new Set(["Done", "Delivered", "Cancelled"])
const bare = (s: string) => String(s).replace(/-/g, "")
function match(v: any, f: any): boolean {
	if (f.and) return f.and.every((x: any) => match(v, x))
	const p = v[f.key]
	if (f.relation) {
		const ids = (p?.relation ?? []).map((r: any) => bare(r.id))
		if (f.relation.contains) return ids.includes(bare(f.relation.contains))
		if (f.relation.isEmpty) return ids.length === 0
		if (f.relation.isNotEmpty) return ids.length > 0
	}
	if (f.select) {
		const name = p?.select?.name ?? null
		if ("equals" in f.select) return name === f.select.equals
		if (f.select.isNotEmpty) return !!name
	}
	if (f.checkbox) return (p?.checkbox ?? false) === f.checkbox.equals
	if (f.status?.groupDoesNotEqual) return !DONE.has(p?.status?.name)
	if (f.date) {
		const s = p?.date?.start
		if (!s) return false
		if (f.date.onOrAfter) return s >= f.date.onOrAfter
		if (f.date.onOrBefore) return s <= f.date.onOrBefore
	}
	return true
}
const notify = () => listeners.forEach(f => f())
function item(r: Row) {
	return {
		page: {
			target: { pageId: r.id },
			async updateByKey({ properties }: { properties: V }) {
				Object.assign(r.props, properties)
				notify()
				return { status: "success" }
			},
		},
		data: { getPropertyByKey: (k: string) => r.props[k] ?? null },
	}
}
export const store = {
	listen(f: () => void) { listeners.add(f); return () => listeners.delete(f) },
	query(source: string, filter: any, sorts?: any[]) {
		let list = rows.filter(r => r.source === source && (!filter || match(r.props, filter)))
		const s = sorts?.[0]
		if (s) list = [...list].sort((a, b) => (a.props[s.key]?.date?.start ?? "9").localeCompare(b.props[s.key]?.date?.start ?? "9"))
		return list.map(item)
	},
	find(rid: string) { const r = rows.find(x => x.id === bare(rid)); return r && item(r) },
	insert(source: string, props: V) { add(source, { parent: rel([]), subtasks: rel([]), goal: rel([]), project: rel([]), ...props }); notify() },
}
