// The one stylesheet. Import another style package here to restyle Rack.
import "@micro/style-micrographics"
import { StrictMode } from "react"
import { createRoot } from "react-dom/client"
import { App } from "./app"

const root = document.getElementById("root")
if (!root) throw new Error("No #root element in index.html")

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
)
