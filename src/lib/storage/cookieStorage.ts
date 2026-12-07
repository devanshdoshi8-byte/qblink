export interface SavedCustomerDetails {
  name?: string;
  phone?: string;
  email?: string;
}

const STORAGE_KEY = "qblink:saved_customer_details";

export function getSavedCustomerDetails(): SavedCustomerDetails {
  try {
    if (typeof localStorage === "undefined") return {};
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveCustomerDetails(details: SavedCustomerDetails): void {
  try {
    if (typeof localStorage === "undefined") return;
    const current = getSavedCustomerDetails();
    const merged: SavedCustomerDetails = {
      ...current,
      ...(details.name ? { name: details.name } : {}),
      ...(details.phone ? { phone: details.phone } : {}),
      ...(details.email ? { email: details.email } : {}),
    };
    localStorage.setItem(STORAGE_KEY, JSON.stringify(merged));
  } catch {
    // ignore storage errors
  }
}
