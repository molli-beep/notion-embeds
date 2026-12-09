import { Worker } from "@notionhq/workers"

const worker = new Worker()
export default worker

// The meetings database. Zapier adds a row here every time an event lands on
// the calendar. When you add the block, Notion asks you to match each key
// below to a property in your own database.
const meetings = {
	name: "Meetings",
	description: "One row per calendar event",
	properties: {
		name: { name: "Meeting", type: "title" },
		when: { name: "When", type: "date" },
		link: { name: "Join link", type: "url" },
		attendees: { name: "Attendees", type: "rich_text" },
		agenda: { name: "Agenda", type: "rich_text" },
	},
} as const

worker.customBlock("next-meeting", {
	version: 1,
	name: "Next meeting",
	description: "Shows the next meeting on the calendar, with a join button",
	icon: { type: "emoji", emoji: "📅" },
	slashCommand: "next-meeting",
	path: "./block",
	command: "npx vite build",
	output: "dist",
	dataSources: { meetings },
	grants: [
		{ action: "page.read", resource: "data_source:meetings" },
		// Only needed when FILTER.mode is "viewer" (each person sees the
		// meetings they're invited to). Remove both lines otherwise, so
		// viewers aren't asked to share their email.
		{ action: "user.read", resource: "current_user" },
		{ action: "user.read_email", resource: "current_user" },
	],
})
