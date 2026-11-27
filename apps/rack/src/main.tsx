import "@micro/ui/micro.css"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./app"

// Render once the face is ready, so text never reflows from a fallback font. Give up after 1.5 s.
await Promise.race([
  document.fonts.load('14px "Departure Mono"'),
  new Promise((resolve) => setTimeout(resolve, 1500)),
])

const root = document.getElementById("root")
if (!root) throw new Error("No #root element in index.html")

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
