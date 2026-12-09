import react from "@vitejs/plugin-react"
import { fileURLToPath } from "node:url"
import { defineConfig } from "vite"
const m = (f: string) => fileURLToPath(new URL(`./mock/${f}`, import.meta.url))
// Look-only preview with sample meetings. Not part of the real build.
// ?state=soon|later|now|empty  &accent=%23...  &font=Name&serif=1  &mode=list
export default defineConfig({
	root: fileURLToPath(new URL(".", import.meta.url)),
	plugins: [react()],
	resolve: { alias: { "@notionhq/custom-blocks/react": m("react.tsx"), "@notionhq/custom-blocks/data-sources": m("data-sources.ts") } },
})
