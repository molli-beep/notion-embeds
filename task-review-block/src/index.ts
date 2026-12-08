import { Worker } from "@notionhq/workers"

const worker = new Worker()
export default worker

// Task Drafts approval view. Bind "drafts" to the Task Drafts data source in
// Virtually Molli OS and map each property below to the column of the same name.
worker.customBlock("taskReview", {
	version: 1,
	name: "Task review",
	description: "Review task drafts from meetings and ClickUp, then approve, fix or skip them",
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
		// Lets the "Open in ClickUp" link ask to open the original task.
		{ action: "network.fetch", resource: "https://app.clickup.com" },
	],
})
