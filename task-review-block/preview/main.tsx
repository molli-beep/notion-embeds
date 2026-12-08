import "@fontsource/montserrat/700.css"
import "@fontsource/montserrat/800.css"
import "@fontsource/figtree/400.css"
import "@fontsource/figtree/600.css"
import { createRoot } from "react-dom/client"
import { App } from "../blocks/task-review/src/App"
import "../blocks/task-review/src/style.css"
if (new URLSearchParams(location.search).get("theme") === "dark") document.body.style.background = "#191919"
createRoot(document.getElementById("root")!).render(<App />)
