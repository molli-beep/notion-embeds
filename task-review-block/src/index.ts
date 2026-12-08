import { Worker } from "@notionhq/workers"

const worker = new Worker()
export default worker

// Task Drafts approval view. Bind "drafts" to the Task Drafts data source in
// Virtually Molli OS and map each property below to the column of the same name.
worker.customBlock("taskReview", {
	version: 1,
	name: "Task review",
	description: "Review task drafts from meetings and ClickUp, then approve or skip them",
	icon: { type: "emoji", emoji: "✅" },
	slashCommand: "task-review",
	path: "./blocks/task-review",
	command: "npx vite build",
	output: "dist",
	dataSources: {
		drafts: {
			name: "Task Drafts",
			description: "Drafted tasks waiting for review",
			properties: {
				task: { name: "Task", type: "title" },
				details: { name: "Details", type: "rich_text" },
				status: { name: "Status", type: "select" },
				goesTo: { name: "Goes To", type: "select" },
				client: { name: "Client", type: "rich_text" },
				moxieProject: { name: "Moxie Project", type: "rich_text" },
				owner: { name: "Owner", type: "select" },
				effort: { name: "Effort", type: "select" },
				due: { name: "Due", type: "date" },
				source: { name: "Source", type: "select" },
				sourceLink: { name: "Source Link", type: "url" },
				created: { name: "Created", type: "created_time" },
			},
		},
	},
	grants: [
		{ action: "page.read", resource: "data_source:drafts" },
		{ action: "page.update", resource: "data_source:drafts" },
	],
})

// Navigation menu: bind up to eight pages and it lists them with their own
// icons and titles. Each copy of the block can point at different pages.
const menuLinks = Object.fromEntries(
	Array.from({ length: 8 }, (_, i) => [`link${i + 1}`, { name: `Link ${i + 1}` }]),
)

worker.customBlock("menu", {
	version: 1,
	name: "Menu",
	description: "A menu of links to your pages, with their icons",
	icon: { type: "emoji", emoji: "🧭" },
	slashCommand: "menu",
	path: "./blocks/menu",
	command: "npx vite build",
	output: "dist",
	pages: menuLinks,
	grants: [{ action: "page.read", resource: "pages" }],
})
