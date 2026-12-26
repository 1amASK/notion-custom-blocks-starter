import "@notionhq/custom-blocks/nds.css"
import "@notionhq/custom-blocks/scrollbars.css"
import "../../../shared/theme.css"
import "./work.css"
import { NotionCustomBlock } from "@notionhq/custom-blocks/react"
import ReactDOM from "react-dom/client"
import { App } from "./App"

const root = document.getElementById("root")
if (!root) throw new Error("Missing #root element")

ReactDOM.createRoot(root).render(
  <NotionCustomBlock
    fallback={<div className="app"><div className="skeleton hero-skel" /></div>}
  >
    <App />
  </NotionCustomBlock>,
)
