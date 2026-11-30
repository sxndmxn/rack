// React reads the query after a link, a filter change, or browser Back and Forward.
const search = () => location.search

function subscribe(listener: () => void) {
  window.addEventListener("popstate", listener)
  window.addEventListener("viewchange", listener)
  return () => {
    window.removeEventListener("popstate", listener)
    window.removeEventListener("viewchange", listener)
  }
}

function navigate(href: string, replace = false) {
  if (new URL(href, location.href).href === location.href) return
  if (replace) history.replaceState(null, "", href)
  else history.pushState(null, "", href)
  window.dispatchEvent(new Event("viewchange"))
}

export { navigate, search, subscribe }
