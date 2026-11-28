import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { Kit } from "./kit"

// ?style=<name> picks the stylesheet to inspect. Every style package must render this page.
const styles = {
  micrographics: () => import("@micro/style-micrographics"),
  post: () => import("@micro/style-post"),
} as const

const requested = new URLSearchParams(location.search).get("style")
const load = requested && requested in styles ? styles[requested as keyof typeof styles] : styles.micrographics
await load()
await Promise.race([
  Promise.all([...document.fonts].map((face) => face.load())),
  new Promise((resolve) => setTimeout(resolve, 1500)),
])

const root = document.getElementById("root")
if (!root) throw new Error("No #root element in index.html")

createRoot(root).render(
  <StrictMode>
    <Kit />
  </StrictMode>,
)
