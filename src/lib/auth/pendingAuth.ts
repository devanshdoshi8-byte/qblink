const PREFIX = "qblink:pending:";

export function setPending(key: string, value: string): void {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.setItem(`${PREFIX}${key}`, value);
    }
  } catch {
    // ignore storage errors
  }
}

export function getPending(key: string): string | null {
  try {
    if (typeof sessionStorage !== "undefined") {
      return sessionStorage.getItem(`${PREFIX}${key}`);
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function clearPending(key: string): void {
  try {
    if (typeof sessionStorage !== "undefined") {
      sessionStorage.removeItem(`${PREFIX}${key}`);
    }
  } catch {
    // ignore storage errors
  }
}
