export type Theme = "light" | "dark";

const STORAGE_KEY = "codecall-theme";

export function readTheme(): Theme {
  if (typeof document === "undefined") return "light";
  const attr = document.documentElement.dataset.theme;
  if (attr === "light" || attr === "dark") return attr;
  return "light";
}

/** Apply theme before paint; suppress transitions for one frame to avoid flicker. */
export function applyTheme(theme: Theme): void {
  const root = document.documentElement;
  const switching = "theme-switching";
  root.classList.add(switching);
  root.dataset.theme = theme;

  const meta = document.querySelector('meta[name="theme-color"]');
  if (meta) {
    meta.setAttribute("content", theme === "dark" ? "#0c0c0c" : "#ffffff");
  }

  try {
    localStorage.setItem(STORAGE_KEY, theme);
  } catch {
    /* ignore */
  }

  // Drop the suppress flag after styles have committed.
  requestAnimationFrame(() => {
    requestAnimationFrame(() => {
      root.classList.remove(switching);
    });
  });
}

export function toggleTheme(current: Theme): Theme {
  const next = current === "dark" ? "light" : "dark";
  applyTheme(next);
  return next;
}
