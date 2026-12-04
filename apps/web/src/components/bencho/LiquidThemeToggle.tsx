import { Toggle } from "./liq-toggle/Toggle";
import { useTheme } from "../../hooks/useTheme";

/** Bencho liquid toggle wired to CodeCall light/dark theme. */
export function LiquidThemeToggle() {
  const { theme, setTheme } = useTheme();

  return (
    <Toggle
      stretch={36}
      speed={55}
      checked={theme === "dark"}
      onCheckedChange={(on) => setTheme(on ? "dark" : "light")}
      label={theme === "dark" ? "Switch to light mode" : "Switch to dark mode"}
    />
  );
}
