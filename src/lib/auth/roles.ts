import { setChosenPortalRole, type PortalRole } from "./authService";

const LAST_MODE_KEY = "qblink:last_active_mode";

export function setLastActiveMode(mode: PortalRole): void {
  try {
    if (typeof localStorage !== "undefined") {
      localStorage.setItem(LAST_MODE_KEY, mode);
    }
  } catch {
    // ignore storage errors
  }
  setChosenPortalRole(mode);
}

export function getLastActiveMode(): PortalRole | null {
  try {
    if (typeof localStorage === "undefined") return null;
    const raw = localStorage.getItem(LAST_MODE_KEY);
    if (raw === "customer" || raw === "business" || raw === "admin") {
      return raw;
    }
  } catch {
    // ignore storage errors
  }
  return null;
}

export function resolveUserDashboard(roles: string[], isAdmin?: boolean): string {
  if (isAdmin || roles.includes("admin")) {
    return "/admin";
  }
  const hasBusiness = roles.includes("business");
  const hasCustomer = roles.includes("customer");
  if (hasBusiness && hasCustomer) {
    return getLastActiveMode() === "customer" ? "/customer-dashboard" : "/dashboard";
  }
  if (hasBusiness) return "/dashboard";
  if (hasCustomer) return "/customer-dashboard";
  return "/role-selection";
}
