// Type, sort and the open piece live in the URL, so a link or a reload brings back the same view.

type UrlState<V extends string, O extends string> = { view: V; order: O; piece: string | null }

const pick = <T extends string>(value: string | null, allowed: readonly T[], fallback: T): T =>
  allowed.find((option) => option === value) ?? fallback

export function readUrl<V extends string, O extends string>(views: readonly V[], orders: readonly O[]): UrlState<V, O> {
  const params = new URLSearchParams(location.search)
  const [firstView] = views
  const [firstOrder] = orders
  if (firstView === undefined || firstOrder === undefined) throw new Error("readUrl needs at least one view and one order")
  return {
    view: pick(params.get("type"), views, firstView),
    order: pick(params.get("sort"), orders, firstOrder),
    piece: params.get("piece"),
  }
}

export function writeUrl(state: { view?: string; order?: string; piece?: string | null }) {
  const params = new URLSearchParams(location.search)
  for (const [key, value] of [
    ["type", state.view],
    ["sort", state.order],
    ["piece", state.piece],
  ] as const) {
    if (value === undefined) continue
    if (value === null || value === "all" || value === "pick") params.delete(key)
    else params.set(key, value)
  }
  const query = params.toString()
  history.replaceState(null, "", query ? `?${query}` : location.pathname)
}
