import { createRoot } from "react-dom/client"
import "../shared/style.css"
import "../blocks/marketing/src/marketing.css"
import { App as Launch } from "../blocks/launch/src/App"
import { App as Launches } from "../blocks/launches/src/App"
import { App as Goals } from "../blocks/goals/src/App"
import { App as Marketing } from "../blocks/marketing/src/App"
const Apps = { launch: Launch, launches: Launches, goals: Goals, marketing: Marketing }
const which = (new URLSearchParams(location.search).get("block") ?? "launch") as keyof typeof Apps
const App = Apps[which]
createRoot(document.getElementById("root")!).render(<App />)
