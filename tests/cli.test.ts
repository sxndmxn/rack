import { afterEach, expect, test } from "bun:test"
import { execFile } from "node:child_process"
import { cpSync, mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs"
import { tmpdir } from "node:os"
import { dirname, join, resolve } from "node:path"
import { promisify } from "node:util"
import { piecesFromText } from "../packages/recommender/src/catalog/exchange.ts"
import { piece } from "../packages/recommender/src/catalog/piece.ts"
import { writeCatalog } from "../packages/recommender/src/catalog/notes.ts"

const exec = promisify(execFile)
const project = resolve(import.meta.dir, "..")
const scratch: string[] = []
afterEach(() => {
  for (const dir of scratch.splice(0)) rmSync(dir, { recursive: true, force: true })
})

// The CLI resolves paths from its source directory. Copy only source and public defaults.
function workspace() {
  const dir = mkdtempSync(join(tmpdir(), "micro cli "))
  scratch.push(dir)
  const engine = "packages/recommender"
  cpSync(join(project, engine, "src"), join(dir, engine, "src"), { recursive: true })
  symlinkSync(join(project, engine, "node_modules"), join(dir, engine, "node_modules"), "dir")
  cpSync(join(project, "profile.example.json"), join(dir, "profile.example.json"))
  mkdirSync(join(dir, "apps/rack"), { recursive: true })
  const write = (path: string, value: unknown) => {
    mkdirSync(dirname(join(dir, path)), { recursive: true })
    writeFileSync(join(dir, path), JSON.stringify(value))
  }
  const read = (path: string) => JSON.parse(readFileSync(join(dir, path), "utf8"))
  const profile = {
    ...read("profile.example.json"),
    gender: "women",
    vault: join(dir, "notes"),
    skip: "",
    sizes: { tee: "^M$" },
    garment: {},
  }
  write("profile.json", profile)
  const rack = (args: string[], port = 1) =>
    exec("node", [join(dir, engine, "src/bin/rack.ts"), ...args], {
      cwd: dir,
      env: { ...process.env, RACK_PROFILE: join(dir, "profile.json"), CDP_PORT: String(port) },
      timeout: 8000,
    })
  return { dir, profile, write, read, rack }
}

test("manual setup replaces old references offline and preserves settings", async () => {
  const w = workspace()
  const kept = {
    chart: { venus: "aries" },
    body: { shoulder: 42 },
    ease: { shirt: { chest: 8 } },
    block: { colors: ["red"], designers: [], origins: [] },
  }
  w.write("profile.json", { ...w.profile, ...kept })
  w.write("apps/rack/picks.json", {
    refs: { bottoms: { path: "old/123", size: "S", sections: ["bottoms"] } },
    items: [],
  })
  await w.rack([
    "setup",
    "--replace",
    "--gender",
    "women",
    "--vault",
    w.profile.vault,
    "--pants-cm",
    "waist=38",
    "--top-cm",
    "chest=48",
  ])
  expect(w.read("profile.json")).toMatchObject(kept)
  const refs = w.read("apps/rack/picks.json").refs
  for (const ref of [refs.tops, refs.bottoms]) {
    expect(ref.path).toBeUndefined()
    expect(ref.size).toBeUndefined()
  }
  expect(w.read("apps/rack/src/data/items.json").refs.bottoms.m).toEqual({ waist: 38 })
  // A previous version could leave a URL on a manual reference.
  refs.tops.path = "old/456"
  w.write("apps/rack/picks.json", { refs, items: [] })
  await w.rack(["pull"])
  await w.rack(["block", "add", "color", "black", "BLACK"])
  expect(w.read("profile.json").block.colors).toEqual(["red", "black"])
})

test("ranking distinguishes candidates by color, material and origin", async () => {
  const w = workspace()
  writeCatalog(w.profile.vault, [
    { piece: piece({ brand: "Sample", name: "Tee", color: "Red", fabric: "cotton", origin: "Italy" }) },
  ])
  const item = {
    brand: "Sample",
    name: "Tee",
    now: 100,
    regular: 100,
    slug: "sample",
    sizes: [{ size: "M", stock: 1, m: {} }],
  }
  w.write("packages/recommender/data/candidates.json", {
    checkedAt: "2026-01-01",
    candidates: [
      { ...item, sku: "001", url: "https://example.org/other", color: "Black", composition: "wool", origin: "Spain" },
      { ...item, sku: "002", url: "https://example.org/match", color: "Red", composition: "cotton", origin: "Italy" },
    ],
  })
  await w.rack(["rank"])
  expect(w.read("apps/rack/public/data/foryou.json").items.map((i: { url: string }) => i.url)).toEqual([
    "https://example.org/match",
    "https://example.org/other",
  ])
})

test("order imports and local photos survive a catalog export and import", async () => {
  const w = workspace()
  const url = "https://www.ssense.com/en-us/women/product/sample/shirt/123"
  w.write("packages/recommender/data/orders.json", {
    returned: [],
    orders: [
      {
        id: "sample",
        date: "Date unknown",
        items: [{ brand: "Sample", name: "Shirt", sku: "123456", size: "M", price: 80, regular: 120, url }],
      },
    ],
  })
  await w.rack(["catalog", "import", "orders", "--write"])
  const photo = join(w.dir, "photo.jpg")
  writeFileSync(photo, "sample")
  writeCatalog(w.profile.vault, [{ piece: piece({ brand: "Sample", name: "Coat", photo, notes: "My note" }) }])
  await w.rack(["catalog", "build"])
  for (const format of ["json", "csv"] as const) {
    const output = await w.rack(["catalog", "export", `--${format}`])
    const catalog = piecesFromText(output.stdout, format)
    const shirt = catalog.find((p) => p.name === "Shirt")
    expect(shirt?.url).toBe(url)
    expect(shirt?.acquired).toBeUndefined()
    const coat = catalog.find((p) => p.name === "Coat")
    expect(coat?.notes).toBe("My note")
    expect(coat?.photo).toStartWith("/data/photos/")
    expect(readFileSync(join(w.dir, "apps/rack/public", coat?.photo ?? ""), "utf8")).toBe("sample")
  }
})

test("failed designer reads preserve the cache only in the same department", async () => {
  const w = workspace()
  writeCatalog(w.profile.vault, [{ piece: piece({ brand: "Sample", name: "Tee" }) }])
  const path = "packages/recommender/data/brands-cache.json"
  const old = {
    name: "Sample",
    firstSeen: "2020-01-01",
    scannedAt: "2020-02-01",
    listings: Array.from({ length: 5 }, () => ({ name: "Tee", price: 100 })),
  }
  w.write(path, { gender: "women", designers: { sample: old, removed: old } })
  // A local browser double returns the designer index and a temporary listing error.
  const browser = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req, server) {
      if (server.upgrade(req)) return
      return Response.json([
        {
          type: "page",
          url: "https://www.ssense.com/#rack",
          webSocketDebuggerUrl: `ws://127.0.0.1:${server.port}/tab`,
        },
      ])
    },
    websocket: {
      message(socket, message) {
        const request = JSON.parse(String(message))
        const index = request.params.expression.includes("function readDesigners(")
        const value = index
          ? { status: 200, designers: [{ name: "Sample", slug: "sample" }] }
          : { items: [], about: {}, perSlug: { sample: "HTTP 429" } }
        socket.send(JSON.stringify({ id: request.id, result: { result: { value: JSON.stringify(value) } } }))
      },
    },
  })
  try {
    await w.rack(["brands"], browser.port)
    expect(w.read(path).designers).toEqual({ sample: old })
    expect(w.read("apps/rack/public/data/brands.json").brands.map((b: { slug: string }) => b.slug)).toEqual(["sample"])
    w.write("profile.json", { ...w.profile, gender: "men" })
    await w.rack(["brands"], browser.port)
    expect(w.read(path)).toMatchObject({ gender: "men", designers: { sample: { listings: [] } } })
    expect(w.read(path).designers.sample.scannedAt).toBeUndefined()
  } finally {
    await browser.stop(true)
  }
})
