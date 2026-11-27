import { money } from "./format"

// Price contract: the current price in <data>, then the struck regular price and the discount.
function Price({ now, regular }: { now: number; regular: number }) {
  const off = regular > now ? Math.round((1 - now / regular) * 100) : 0
  return (
    <>
      <data value={now}>{money(now)}</data>
      {off ? (
        <>
          {" "}
          <s>{money(regular)}</s> -{off}%
        </>
      ) : null}
    </>
  )
}

export { Price }
