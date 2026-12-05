const KEY = "codecall-admin-token";

export function getAdminToken(): string {
  try {
    return sessionStorage.getItem(KEY) ?? "";
  } catch {
    return "";
  }
}

export function setAdminToken(token: string) {
  try {
    if (token.trim()) sessionStorage.setItem(KEY, token.trim());
    else sessionStorage.removeItem(KEY);
  } catch {
    /* ignore */
  }
}

export function clearAdminToken() {
  setAdminToken("");
}
