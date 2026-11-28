import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./app"

// One stylesheet styles the whole app. Change the default to restyle Rack.
// ?style=<name> loads another one for side-by-side tests.
const styles = {
  micrographics: () => import("@micro/style-micrographics"),
  post: () => import("@micro/style-post"),
} as const

const requested = new URLSearchParams(location.search).get("style")
const load = requested && requested in styles ? styles[requested as keyof typeof styles] : styles.micrographics
await load()

// Render once the stylesheet's fonts are ready, so text never reflows from a fallback font. Give up after 1.5 s.
await Promise.race([
  Promise.all([...document.fonts].map((face) => face.load())),
  new Promise((resolve) => setTimeout(resolve, 1500)),
])

const root = document.getElementById("root")
if (!root) throw new Error("No #root element in index.html")

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
