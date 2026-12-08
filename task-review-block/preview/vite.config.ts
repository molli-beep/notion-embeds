import react from "@vitejs/plugin-react"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
const m = (f: string) => fileURLToPath(new URL(`./mock/${f}`, import.meta.url))
// Local look-only preview with sample rows. Not used by the real block build.
export default defineConfig({
	root: fileURLToPath(new URL(".", import.meta.url)),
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
