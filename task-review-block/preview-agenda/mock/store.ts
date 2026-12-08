type Row = Record<string, any>
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const listeners = new Set<() => void>()
const tasks: Row[] = [
	{ id: "t1", name: "Ask Kristen for copy: WITS Cover Reveal email", status: "To Do", due: day(0), project: ["p1"] },
	{ id: "t2", name: "Send Tina handoff doc and setup report", status: "In progress", due: day(-4), project: ["p2"] },
	{ id: "t3", name: "Wrap-up & handoff", status: "To Do", due: day(-4), project: ["p2"] },
	{ id: "t4", name: "Deal Week Debrief + handoff to the AI Team Hub", status: "To Do", due: day(-4), project: ["p3"] },
	{ id: "t5", name: "Weekly Social Loop (Friday)", status: "To Do", due: day(-4), project: [] },
	{ id: "t6", name: "December community book + events", status: "To Do", due: day(-13), project: ["p4"] },
	{ id: "t7", name: "Review Danielle's systems plan form answers", status: "Waiting on Client", due: day(-20), project: ["p5"] },
]
const projects: Row[] = [
	{ id: "p1", name: "KP/NK Recurring Emails", due: null },
	{ id: "p2", name: "Backend Cleanup and Systems Reset", due: day(-46) },
	{ id: "p3", name: "5 Days of Deals · Black Friday 2026", due: day(-4) },
	{ id: "p4", name: "Kristen Proby Community", due: null },
	{ id: "p5", name: "The Build — four payments", due: day(17) },
	{ id: "p6", name: "OBM Retainer", due: null },
]
export const store = {
	listen(f: () => void) { listeners.add(f); return () => listeners.delete(f) },
	items(key: string) {
		const rows = key === "tasks" ? tasks.filter(t => t.status !== "Done") : projects
		return rows.map(r => {
			const props: Record<string, unknown> = {
				name: { type: "title", title: [{ plainText: r.name }] },
				status: { type: "status", status: { name: r.status } },
				due: { type: "date", date: r.due ? { start: r.due } : null },
				project: { type: "relation", relation: (r.project ?? []).map((id: string) => ({ id })) },
			}
			return {
				page: {
					target: { pageId: r.id },
					async updateByKey({ properties }: any) {
						r.status = properties.status.status.name
						listeners.forEach(f => f())
						return { status: "success" }
					},
				},
				data: { getPropertyByKey: (k: string) => props[k] ?? null },
			}
		})
	},
}
