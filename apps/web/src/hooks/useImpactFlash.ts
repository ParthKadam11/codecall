import { useCallback, useState } from "react";
import { IMPACT_MS } from "../lib/feel";

export function useImpactFlash() {
  const [flash, setFlash] = useState(false);

  const triggerImpact = useCallback(() => {
    setFlash(true);
    window.setTimeout(() => setFlash(false), IMPACT_MS);
  }, []);

  return { flash, triggerImpact };
}
