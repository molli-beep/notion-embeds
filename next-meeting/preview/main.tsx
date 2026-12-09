import { createRoot } from "react-dom/client"
import { App, SETTINGS } from "../block/src/App"
const q = new URLSearchParams(location.search)
if (q.get("accent")) SETTINGS.accent = q.get("accent")!
if (q.get("font")) SETTINGS.font = { name: q.get("font")!, style: q.get("serif") ? "serif" : "sans-serif", weights: q.get("weights") ?? "400;500;600;700" }
if (q.get("mode")) SETTINGS.filter = { mode: q.get("mode") as "list", match: ["client@studio.co"] }
if (q.get("book")) SETTINGS.bookingLink = "https://example.com/book"
document.body.style.maxWidth = (q.get("w") ?? "560") + "px"
createRoot(document.getElementById("root")!).render(<App />)
