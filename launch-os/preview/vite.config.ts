import react from "@vitejs/plugin-react"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
const m = (f: string) => fileURLToPath(new URL(`./mock/${f}`, import.meta.url))
// Look-only preview with sample rows (?block=launch|launches|goals|marketing). Not part of the real build.
export default defineConfig({
	root: fileURLToPath(new URL(".", import.meta.url)),
	publicDir: fileURLToPath(new URL("../blocks/marketing/public", import.meta.url)),
	plugins: [react()],
	resolve: {
		alias: {
			"@notionhq/custom-blocks/react": m("react.tsx"),
			"@notionhq/custom-blocks/data-sources": m("data-sources.ts"),
			"@notionhq/custom-blocks/navigation": m("navigation.ts"),
			"@notionhq/custom-blocks/pages": m("pages.ts"),
		},
	},
})
