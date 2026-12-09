import { NotionCustomBlock } from "@notionhq/custom-blocks/react"
import { createRoot } from "react-dom/client"
import { App } from "./App"

createRoot(document.getElementById("root")!).render(
	<NotionCustomBlock fallback={null}>
		<App />
	</NotionCustomBlock>,
)
