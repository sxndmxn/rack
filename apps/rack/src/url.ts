// View state lives in the URL, so a link or a reload brings back the same view.
import { navigate } from "../../navigation"

const DEFAULTS = new Set(["all", "pick"])

function readParam<T extends string>(key: string, allowed: readonly T[]): T {
  const [first] = allowed
  if (first === undefined) throw new Error(`readParam("${key}") needs at least one allowed value`)
  const value = new URLSearchParams(location.search).get(key)
  return allowed.find((option) => option === value) ?? first
}

// Sets or clears parameters. A default value (all, pick) or null removes the parameter.
function writeParams(values: Record<string, string | null | undefined>, replace = false) {
  const params = new URLSearchParams(location.search)
  for (const [key, value] of Object.entries(values)) {
    if (value === undefined) continue
    if (value === null || DEFAULTS.has(value)) params.delete(key)
    else params.set(key, value)
  }
  const query = params.toString()
  navigate(query ? `?${query}` : location.pathname, replace)
}

export { readParam, writeParams }
