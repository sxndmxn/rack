// Runs JavaScript in the signed-in SSENSE tab of a Chromium started with
// --remote-debugging-port. Reads only: it never clicks, because the bag is live.

const port = process.env.CDP_PORT ?? "9223"

async function ssenseTab() {
  let list
  try {
    list = await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()
  } catch {
    throw new Error(
      `No Chromium on port ${port}. Start it with --remote-debugging-port=${port} and open ssense.com.`,
    )
  }
  const tab = list.find((t) => t.type === "page" && t.url.includes("ssense.com"))
  if (!tab) throw new Error(`No ssense.com tab in the Chromium on port ${port}.`)
  return tab
}

export async function evaluate(expression) {
  const tab = await ssenseTab()
  const ws = new WebSocket(tab.webSocketDebuggerUrl)
  await new Promise((resolve, reject) => {
    ws.addEventListener("open", resolve, { once: true })
    ws.addEventListener("error", reject, { once: true })
  })
  try {
    return await new Promise((resolve, reject) => {
      ws.addEventListener("message", (event) => {
        const msg = JSON.parse(event.data)
        if (msg.id !== 1) return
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
