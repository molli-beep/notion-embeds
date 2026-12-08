import { createRoot } from "react-dom/client"
import { App } from "../blocks/task-review/src/App"
import "../blocks/task-review/src/style.css"
if (new URLSearchParams(location.search).get("theme") === "dark") document.body.style.background = "#191919"
createRoot(document.getElementById("root")!).render(<App />)
