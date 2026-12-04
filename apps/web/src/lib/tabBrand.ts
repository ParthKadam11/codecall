export type TabBrandMode = "idle" | "live";

const IDLE_HREF = "/favicon.svg";
const LIVE_HREF = "/favicon-live.svg";
const IDLE_TITLE = "CodeCall";
const LIVE_TITLE = "Listening · CodeCall";

function ensureIconLink(): HTMLLinkElement {
  let link = document.querySelector<HTMLLinkElement>("link[data-codecall-favicon]");
  if (!link) {
    link = document.createElement("link");
    link.rel = "icon";
    link.type = "image/svg+xml";
    link.dataset.codecallFavicon = "1";
    document.head.appendChild(link);
  }
  return link;
}

/** Swap browser tab icon + title for voice listening vs idle. */
export function setTabBrand(mode: TabBrandMode): void {
  const link = ensureIconLink();
  const href = mode === "live" ? LIVE_HREF : IDLE_HREF;
  // Cache-bust so Chrome actually redraws the tab icon
  link.href = `${href}?v=${mode}`;
  document.title = mode === "live" ? LIVE_TITLE : IDLE_TITLE;
}

export function resetTabBrand(): void {
  setTabBrand("idle");
}
