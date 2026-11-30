import { money } from "./format"

// Price contract: the current price in <data>, then the struck regular price and the discount.
function Price({ now, regular }: { now: number | null; regular: number | null }) {
  if (now == null) return <>Price unavailable</>
  const full = regular ?? now
  const off = full > now ? Math.round((1 - now / full) * 100) : 0
  return (
    <>
      <data value={now}>{money(now)}</data>
      {off ? (
        <>
          {" "}
          <s>{money(full)}</s> -{off}%
        </>
      ) : null}
    </>
  )
}

export { Price }
