import { afterEach, expect, spyOn, test } from "bun:test"
import { readFacts, type Facts } from "../packages/recommender/src/ssense.ts"

const product = {
  productCode: "123456",
  fields: { productName: 'A "sample" shirt' },
  descriptionByLanguage: { en: 'A "sample" shirt\n· Long sleeves' },
  variants: [{ size: { name: '32"', conversion: "" }, stock: 1 }],
}
const body = JSON.stringify(product)
afterEach(() => {
  fetchMock.mockRestore()
})
let fetchMock: ReturnType<typeof spyOn<typeof globalThis, "fetch">>

test.each([
  ["plain JSON", body],
  ["embedded JSON", `<script>self.__next_f.push([1,${JSON.stringify(body)}])</script>`],
])("%s keeps quotes in product names and size labels", async (_format, html) => {
  fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(new Response(html))
  const read = async () => (JSON.parse(await readFacts(["sample/123"], "women")) as Record<string, Facts>)["sample/123"]
  const facts = await read().catch(() => undefined)
  expect(facts?.name).toBe(product.fields.productName)
  expect(facts?.sizes?.[0]?.size).toBe('32"')
  expect(facts?.features).toEqual(["Long sleeves"])
})

test("a missing regular price stays unknown", async () => {
  fetchMock = spyOn(globalThis, "fetch").mockResolvedValue(new Response('{"productCode":"123456"}'))
  const facts = JSON.parse(await readFacts(["sample/123"], "women"))
  expect(facts["sample/123"].regular ?? null).toBeNull()
})
