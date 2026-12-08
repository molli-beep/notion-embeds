type Row = Record<string, any>
const day = (n: number) => { const d = new Date(); d.setDate(d.getDate() + n); return d.toISOString().slice(0, 10) }
const ago = (h: number) => new Date(Date.now() - h * 3600_000).toISOString()
const listeners = new Set<() => void>()
export const store = {
	rows: [
		{ id: "1", task: "Check the Zap behind the Circle member tags in ActiveCampaign (Ezgi's ask)", details: "Ezgi asked on Dec 8 (not urgent) to look at what adds the \"Circle: Cathy's Circle\" and \"Cancelled\" tags, whether it is on and erroring, and what triggers it.\n\nShe asked that nothing be changed yet: report back with findings and a suggestion first.\n\nList: Client Requests | Status: to do", status: "Proposed", goesTo: "Moxie", client: "Community by Design", moxieProject: "OBM Retainer", owner: "Molli", effort: "S (10-30m)", due: day(3), source: "ClickUp", sourceLink: "https://app.clickup.com/t/1", created: ago(9) },
		{ id: "2", task: "Send Danielle the onboarding form walkthrough", details: "From the kickoff call: she wants the Loom before Friday so she can fill it in over the weekend.", status: "Proposed", goesTo: "Moxie", client: "", moxieProject: "", owner: "Molli", effort: "XS (<10m)", due: day(0), source: "Meeting", sourceLink: null, created: ago(2) },
		{ id: "3", task: "Draft the January ops session outline", details: "", status: "Proposed", goesTo: "Notion", client: "", moxieProject: "", owner: "Molli", effort: "M (30-90m)", due: day(-1), source: "Meeting", sourceLink: null, created: ago(30) },
		{ id: "4", task: "Fix the Moxie project name on the RISE task", details: "Project name didn't match.", status: "Needs fix", goesTo: "Moxie", client: "Community by Design", moxieProject: "RISE", owner: "VA", effort: "XS (<10m)", due: null, source: "ClickUp", sourceLink: "https://app.clickup.com/t/2", created: ago(50) },
	] as Row[],
	listen(f: () => void) { listeners.add(f); return () => listeners.delete(f) },
	item(r: Row) {
		const props: Record<string, unknown> = {
			task: { type: "title", title: [{ plainText: r.task }] },
			details: { type: "rich_text", richText: [{ plainText: r.details }] },
			client: { type: "rich_text", richText: [{ plainText: r.client }] },
			moxieProject: { type: "rich_text", richText: [{ plainText: r.moxieProject }] },
			goesTo: { type: "select", select: r.goesTo ? { name: r.goesTo } : null },
			owner: { type: "select", select: r.owner ? { name: r.owner } : null },
			effort: { type: "select", select: r.effort ? { name: r.effort } : null },
			source: { type: "select", select: { name: r.source } },
			due: { type: "date", date: r.due ? { start: r.due } : null },
			sourceLink: { type: "url", url: r.sourceLink },
		}
		return {
			page: {
				target: { pageId: r.id },
				async updateByKey({ properties }: { properties: Record<string, any> }) {
					for (const [k, v] of Object.entries(properties)) {
						r[k] = v.type === "select" ? v.select?.name ?? null : v.type === "date" ? v.date?.start ?? null : (v.title ?? v.richText)[0].plainText
					}
					listeners.forEach(f => f())
					return { status: "success" }
				},
			},
			data: { createdTime: r.created, getPropertyByKey: (k: string) => props[k] ?? null },
		}
	},
}
