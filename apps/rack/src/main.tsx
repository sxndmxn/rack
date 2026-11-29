// The one stylesheet. Import another style package here to restyle Rack.
import "@micro/style-micrographics"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./app"

// Render once the stylesheet's fonts are ready, so text never reflows from a fallback font. Give up after 1.5 s.
await Promise.race([
  Promise.all([...document.fonts].map((face) => face.load())),
  new Promise((resolve) => {
    setTimeout(resolve, 1500)
  }),
])

const root = document.getElementById("root")
if (!root) throw new Error("No #root element in index.html")

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
