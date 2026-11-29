// Runs JavaScript in the signed-in SSENSE tab of a Chromium started with --remote-debugging-port.
// Read only: nothing here clicks, because the bag in that browser is live.

const port = process.env.CDP_PORT ?? "9223"

type Tab = { type: string; url: string; webSocketDebuggerUrl: string }
type Reply = {
  id: number
  error?: { message: string }
  result?: { result?: { value?: unknown }; exceptionDetails?: { text: string; exception?: { description?: string } } }
}

const MARK = "#rack"
const sleep = (ms: number) =>
  new Promise((resolve) => {
    setTimeout(resolve, ms)
  })

async function targets(): Promise<Tab[]> {
  try {
    return (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()) as Tab[]
  } catch {
    throw new Error(
      `No Chromium on port ${port}. Start it with: chromium --remote-debugging-port=${port} --user-data-dir=$HOME/.cache/chromium-ssense https://www.ssense.com`,
    )
  }
}

// The recommender works in its own tab (URL ending in #rack), so browsing in your tabs cannot interrupt a run.
async function ssenseTab(): Promise<Tab> {
  const own = (await targets()).find((t) => t.type === "page" && t.url.includes("ssense.com") && t.url.endsWith(MARK))
  if (own) return own
  await fetch(`http://127.0.0.1:${port}/json/new?${encodeURIComponent(`https://www.ssense.com/en-us/men${MARK}`)}`, {
    method: "PUT",
  })
  for (let i = 0; i < 40; i++) {
    await sleep(500)
    const tab = (await targets()).find((t) => t.type === "page" && t.url.endsWith(MARK))
    if (tab) {
      await sleep(3000)
      return tab
    }
  }
  throw new Error("Could not open the recommender's SSENSE tab.")
}
async function evaluate(expression: string): Promise<unknown> {
  const tab = await ssenseTab()
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true })
    ws.addEventListener("error", reject, { once: true })
  })
  try {
    return await new Promise((resolve, reject) => {
      ws.addEventListener("close", () =>
        reject(new Error("The SSENSE tab closed or navigated during the run. Run the command again.")),
      )
      ws.addEventListener("message", (event) => {
        const msg = JSON.parse(String(event.data)) as Reply
        if (msg.id !== 1) return
        if (msg.error) return reject(new Error(`DevTools: ${msg.error.message}`))
        const details = msg.result?.exceptionDetails
        if (details) reject(new Error(details.exception?.description ?? details.text))
        else resolve(msg.result?.result?.value)
      })
      ws.send(
        JSON.stringify({
          id: 1,
          method: "Runtime.evaluate",
          params: { expression, awaitPromise: true, returnByValue: true },
        }),
      )
    })
  } finally {
    ws.close()
  }
}

export { evaluate }
