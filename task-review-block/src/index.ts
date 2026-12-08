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

// Today's agenda: what's due today, what's overdue, and which active projects
// are slipping. Bind "tasks" to My Task Tracker and "projects" to Projects.
worker.customBlock("agenda", {
	version: 1,
	name: "Agenda",
	description: "Today's tasks, overdue work and projects that need attention",
	icon: { type: "emoji", emoji: "🌟" },
	slashCommand: "agenda",
	path: "./blocks/agenda",
	command: "npx vite build",
	output: "dist",
	dataSources: {
		tasks: {
			name: "My Task Tracker",
			description: "Your tasks",
			properties: {
				name: { name: "Task name", type: "title" },
				status: { name: "Status", type: "status" },
				due: { name: "Due date", type: "date" },
				owner: { name: "Owner", type: "select" },
				project: { name: "Related Project", type: "relation" },
			},
		},
		projects: {
			name: "Projects",
			description: "Your projects",
			properties: {
				name: { name: "Project Name", type: "title" },
				status: { name: "Status", type: "status" },
				due: { name: "Due Date", type: "date" },
				nextStep: { name: "Next step", type: "rich_text" },
			},
		},
	},
	grants: [
		{ action: "page.read", resource: "data_source:tasks" },
		{ action: "page.update", resource: "data_source:tasks" },
		{ action: "page.read", resource: "data_source:projects" },
	],
})
