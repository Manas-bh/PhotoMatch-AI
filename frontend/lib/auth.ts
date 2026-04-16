const AUTH_TOKEN_KEY = "facefind_token";

function canUseStorage(): boolean {
  return typeof window !== "undefined";
}

export function getStoredAuthToken(): string | null {
  if (!canUseStorage()) {
    return null;
  }
  return window.localStorage.getItem(AUTH_TOKEN_KEY);
}

export function setStoredAuthToken(token: string): void {
  if (!canUseStorage()) {
    return;
  }
  window.localStorage.setItem(AUTH_TOKEN_KEY, token);
}

export function clearStoredAuthToken(): void {
  if (!canUseStorage()) {
    return;
  }
  window.localStorage.removeItem(AUTH_TOKEN_KEY);
}
