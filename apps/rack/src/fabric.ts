// The Fabric filter: each piece's main cloth, as mainFabric in the recommender names it, with counts.

import { mainFabric } from "@micro/recommender/classify"
import { readParam } from "./url"

type Fabric = "cotton" | "denim" | "leather" | "wool" | "bast" | "cellulose" | "synthetic" | "other"
type FabricChoice = "all" | Fabric

const FABRICS: { value: FabricChoice; label: string }[] = [
  { value: "all", label: "All" },
  { value: "cotton", label: "Cotton" },
  { value: "denim", label: "Denim" },
  { value: "leather", label: "Leather" },
  { value: "wool", label: "Wool" },
  { value: "bast", label: "Linen" },
  { value: "cellulose", label: "Silk, viscose" },
  { value: "synthetic", label: "Synthetic" },
  { value: "other", label: "Other" },
]

const KNOWN = new Set<string>(FABRICS.map((f) => f.value))

// "other" holds pieces with no fabric listed, and metals and plastics.
function fabricOf(composition: string | null | undefined, name: string): Fabric {
  const family = mainFabric(composition, name)
  return family && KNOWN.has(family) ? (family as Fabric) : "other"
}

// The word for a card, or null when the cloth is not known.
const fabricLabel = (fabric: Fabric): string | null =>
  fabric === "other" ? null : (FABRICS.find((f) => f.value === fabric)?.label ?? null)

// All, then each fabric that is present, with its count.
const fabricOptions = (fabrics: Fabric[]) =>
  FABRICS.map((f) => ({
    ...f,
    count: f.value === "all" ? fabrics.length : fabrics.filter((x) => x === f.value).length,
  })).filter((f) => f.value === "all" || f.count)

const readFabric = (): FabricChoice =>
  readParam(
    "fabric",
    FABRICS.map((f) => f.value),
  )

export { type Fabric, type FabricChoice, fabricOf, fabricLabel, fabricOptions, readFabric }
