type GisCredentialResponse = { credential: string };

type GisAccountsId = {
  initialize: (cfg: {
    client_id: string;
    callback: (res: GisCredentialResponse) => void;
    auto_select?: boolean;
    cancel_on_tap_outside?: boolean;
  }) => void;
  renderButton: (
    parent: HTMLElement,
    options: Record<string, string | number | boolean>,
  ) => void;
  prompt: () => void;
};

declare global {
  interface Window {
    google?: { accounts: { id: GisAccountsId } };
  }
}

let scriptPromise: Promise<void> | null = null;

export function loadGoogleGis(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (scriptPromise) return scriptPromise;
  scriptPromise = new Promise((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(
      'script[data-codecall-gis="1"]',
    );
    if (existing) {
      existing.addEventListener("load", () => resolve());
      existing.addEventListener("error", () =>
        reject(new Error("Google script failed")),
      );
      return;
    }
    const s = document.createElement("script");
    s.src = "https://accounts.google.com/gsi/client";
    s.async = true;
    s.defer = true;
    s.dataset.codecallGis = "1";
    s.onload = () => resolve();
    s.onerror = () => reject(new Error("Google script failed to load"));
    document.head.appendChild(s);
  });
  return scriptPromise;
}

/** GIS standard button width is clamped by Google (~200–400). */
export function gisButtonWidth(px: number): number {
  if (!Number.isFinite(px) || px <= 0) return 220;
  return Math.max(200, Math.min(400, Math.round(px)));
}

export async function renderGoogleButton(
  parent: HTMLElement,
  clientId: string,
  onCredential: (jwt: string) => void,
  options?: {
    theme?: "outline" | "filled_black" | "filled_blue";
    width?: number;
  },
): Promise<void> {
  await loadGoogleGis();
  const gis = window.google?.accounts?.id;
  if (!gis) throw new Error("Google Identity Services unavailable");
  parent.replaceChildren();
  gis.initialize({
    client_id: clientId,
    callback: (res) => {
      if (res?.credential) onCredential(res.credential);
    },
    auto_select: false,
    cancel_on_tap_outside: true,
  });
  const width = gisButtonWidth(
    options?.width ?? parent.getBoundingClientRect().width ?? 220,
  );
  gis.renderButton(parent, {
    type: "standard",
    theme: options?.theme ?? "outline",
    size: "large",
    text: "signin_with",
    shape: "rectangular",
    logo_alignment: "left",
    width,
  });
}
