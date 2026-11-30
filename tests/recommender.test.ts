import { expect, test } from "bun:test"
import { delta } from "../apps/rack/src/format.ts"
import { fabricFamily, kind } from "../packages/recommender/src/classify.ts"
import { bestFit } from "../packages/recommender/src/fit.ts"
import type { Profile } from "../packages/recommender/src/profile.ts"
import { scoreBrands, vector } from "../packages/recommender/src/score.ts"

const profile: Profile = {
  gender: "women",
  vault: "",
  seasons: [],
  skip: "bags",
  sizes: {},
  garment: { tee: { chest: 50, shoulder: 40 } },
  brands: { include: [] },
  block: { designers: [], origins: [], colors: [] },
  weights: { attribute: 1, corec: 1 },
}

test.each([
  ["Coated Shirt", "shirt"],
  ["Coated Hoodie", "knit"],
  ["Landscape Tee", "tee"],
  ["Harvest Pants", "bottom"],
  ["Cargo Coat", "outer"],
  ["Cargo Hoodie", "knit"],
  ["Wrap Dress", "dress"],
  ["Leggings", "bottom"],
  ["Jumpsuit", "jumpsuit"],
  ["Bodysuit", "bodysuit"],
])("%s has kind %s", (name, expected) => expect(kind(name)).toBe(expected))

test.each([
  ["shearling", "leather"],
  ["triacetate", "cellulose"],
  ["spandex", "synthetic"],
])("%s belongs to the %s family", (name, expected) => expect(fabricFamily(name)).toBe(expected))

const row = (size: string, shoulder: number, stock = 1) => ({ size, conversion: "", stock, m: { chest: 52, shoulder } })

test("a shirt uses the shoulder of the reference tee", () => {
  const rows = [row("S", 33), row("M", 40)]
  expect(bestFit(rows, "shirt", profile).size).toBe("M")
  expect(bestFit(rows, "shirt", { ...profile, garment: { tee: { shoulder: 40 } } }).size).toBe("M")
})

test("an equal sold-out size has no better-fit warning", () => {
  expect(bestFit([row("S", 40, 0), row("M", 40)], "tee", profile).note ?? "").not.toContain("fits better")
})

test("Rack rounds the measurement difference once", () => expect(delta(50.6, 50.4)).toBe("0"))

test("proportional brand weights produce the same score", () => {
  const listings = [{ name: "Shirt" }]
  const score = (weight: number) =>
    scoreBrands({
      wardrobe: vector(listings),
      brands: [{ name: "Sample", slug: "sample", listings, firstSeen: "" }],
      owned: new Set(),
      corec: new Map([["sample", 1]]),
      minListings: 1,
      newSince: "",
      weights: { attribute: weight, corec: weight },
    })[0]?.score
  expect(score(2)).toBe(score(0.5))
})
