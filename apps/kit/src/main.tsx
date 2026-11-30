// Import the style package to inspect.
import "@micro/style-micrographics"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { Kit } from "./kit"

const root = document.getElementById("root")
if (!root) throw new Error("No #root element in index.html")

createRoot(root).render(
  <StrictMode>
    <Kit />
  </StrictMode>,
)
