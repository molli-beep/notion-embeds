import "@notionhq/custom-blocks/nds.css"
import "@notionhq/custom-blocks/scrollbars.css"
import "@fontsource/montserrat/700.css"
import "@fontsource/montserrat/800.css"
import "@fontsource/figtree/400.css"
import "@fontsource/figtree/600.css"
import { NotionCustomBlock } from "@notionhq/custom-blocks/react"
import { createRoot } from "react-dom/client"
import { App } from "./App"
import "./style.css"

const root = document.getElementById("root")
if (!root) throw new Error("The root element is missing.")

createRoot(root).render(
	<NotionCustomBlock fallback={<p className="state">Loading your drafts…</p>}>
		<App />
	</NotionCustomBlock>,
)
