import { Worker } from "@notionhq/workers"

const worker = new Worker()
export default worker

// My Task Tracker. Every block reads and writes tasks here, so launch work,
// goal milestones and marketing to-dos all land in the one task list.
// Subtasks use the database's own Parent task / Sub-task relation.
const tasks = {
	name: "My Task Tracker",
	description: "Your tasks",
	properties: {
		name: { name: "Task name", type: "title" },
		status: { name: "Status", type: "status" },
		due: { name: "Due date", type: "date" },
		owner: { name: "Owner", type: "select" },
		area: { name: "Area", type: "select" },
		lane: { name: "Lane", type: "select" },
		window: { name: "Window", type: "select" },
		project: { name: "Related Project", type: "relation" },
		parent: { name: "Parent task", type: "relation" },
		subtasks: { name: "Sub-task", type: "relation" },
		goal: { name: "Goal", type: "relation" },
	},
} as const

const projects = {
	name: "Projects",
	description: "Your projects and launches",
	properties: {
		name: { name: "Project Name", type: "title" },
		status: { name: "Status", type: "status" },
		launch: { name: "Launch?", type: "checkbox" },
		area: { name: "Area", type: "select" },
		start: { name: "Start", type: "date" },
		opens: { name: "Opens", type: "date" },
		closes: { name: "Closes", type: "date" },
		delivery: { name: "Delivery starts", type: "date" },
		due: { name: "Due Date", type: "date" },
		sold: { name: "Sold", type: "number" },
		capacity: { name: "Capacity max", type: "number" },
		waitlist: { name: "Waitlist", type: "number" },
	},
} as const

const goals = {
	name: "Goals",
	description: "Yearly goals with a number to hit",
	properties: {
		name: { name: "Goal", type: "title" },
		done: { name: "Number Done", type: "number" },
		total: { name: "Total", type: "number" },
		year: { name: "Year", type: "select" },
		color: { name: "Color", type: "select" },
		note: { name: "Description", type: "rich_text" },
	},
} as const

const build = { command: "npx vite build", output: "dist" }

// Launch page: put it on a launch's own page in Projects. It shows that
// launch's tasks by lane (Marketing, Sales, Ops, Delivery) and window
// (Warm-up, Selling, Deliver), with subtasks under each task.
worker.customBlock("launch", {
	version: 1,
	name: "Launch plan",
	description: "Everything to do for this launch, by lane, with subtasks",
	icon: { type: "emoji", emoji: "🚀" },
	slashCommand: "launch-plan",
	path: "./blocks/launch",
	...build,
	dataSources: { tasks, projects },
	grants: [
		{ action: "page.read", resource: ["data_source:tasks", "data_source:projects", "containing_page"] },
		{ action: "page.update", resource: "data_source:tasks" },
		{ action: "page.insert", resource: "data_source:tasks" },
	],
})

// Launches tab: the year's launches on a timeline, then each upcoming
// launch with its next task in every lane.
worker.customBlock("launches", {
	version: 1,
	name: "Launches",
	description: "Your launches for the year on a timeline, with what's next in each",
	icon: { type: "emoji", emoji: "🗓️" },
	slashCommand: "launches",
	path: "./blocks/launches",
	...build,
	dataSources: { tasks, projects },
	grants: [{ action: "page.read", resource: ["data_source:tasks", "data_source:projects"] }],
})

// Goals: the year's big goals with progress, then milestones by quarter
// and month. Milestones are tasks linked to a goal; their subtasks show
// under them.
worker.customBlock("goals", {
	version: 1,
	name: "Year goals",
	description: "Your big goals for the year and the milestones that get you there",
	icon: { type: "emoji", emoji: "🎯" },
	slashCommand: "year-goals",
	path: "./blocks/goals",
	...build,
	dataSources: { tasks, goals },
	grants: [
		{ action: "page.read", resource: ["data_source:tasks", "data_source:goals"] },
		{ action: "page.update", resource: ["data_source:tasks", "data_source:goals"] },
		{ action: "page.insert", resource: "data_source:tasks" },
	],
})

// Marketing: social, email and blog content on one calendar. New posts
// also add a task to My Task Tracker.
worker.customBlock("marketing", {
	version: 1,
	name: "Marketing calendar",
	description: "Social, email and blog content on one calendar",
	icon: { type: "emoji", emoji: "📣" },
	slashCommand: "marketing-calendar",
	path: "./blocks/marketing",
	...build,
	dataSources: {
		tasks,
		social: {
			name: "Social Content",
			description: "Social posts",
			properties: {
				name: { name: "Post", type: "title" },
				status: { name: "Status", type: "status" },
				date: { name: "Publish Date", type: "date" },
				platform: { name: "Platform", type: "multi_select" },
				format: { name: "Format", type: "select" },
			},
		},
		email: {
			name: "Email Content",
			description: "Emails",
			properties: {
				name: { name: "Subject Line", type: "title" },
				status: { name: "Status", type: "status" },
				date: { name: "Send Date", type: "date" },
				type: { name: "Type", type: "select" },
			},
		},
		blog: {
			name: "Blog Content",
			description: "Blog posts",
			properties: {
				name: { name: "Title", type: "title" },
				status: { name: "Status", type: "status" },
				date: { name: "Publish Date", type: "date" },
			},
		},
	},
	grants: [
		{
			action: "page.read",
			resource: ["data_source:tasks", "data_source:social", "data_source:email", "data_source:blog"],
		},
		{
			action: "page.insert",
			resource: ["data_source:tasks", "data_source:social", "data_source:email", "data_source:blog"],
		},
	],
})
