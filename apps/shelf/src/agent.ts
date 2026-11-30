// UI SDK agent bridge: a browser agent (through WebMCP) can read Shelf and set its filter.
// Shelf only filters a list, so every step is allowed. To remove the bridge, delete this file and its import in main.tsx.
import { createAgent, registerTools } from "@ui-sdk/react/agent"

const agent = createAgent()
const unregister = registerTools(agent, { allow: () => true })

if (import.meta.hot) import.meta.hot.dispose(unregister)

export { agent }
