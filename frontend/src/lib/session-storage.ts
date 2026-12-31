const ACTIVE_BRANCH_STORAGE_KEY = "warka-active-branch";
const REMEMBERED_EMAIL_KEY = "warka_remembered_email";
const PENDING_TEMP_EMAIL_KEY = "warka_pending_temp_email";

export interface StoredBranchState {
  userKey: string | null;
  locationId: string | null;
}

export function readStoredBranch(): StoredBranchState | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.sessionStorage.getItem(ACTIVE_BRANCH_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredBranchState>;
    return {
      userKey: typeof parsed.userKey === "string" ? parsed.userKey : null,
      locationId:
        typeof parsed.locationId === "string" ? parsed.locationId : null,
    };
  } catch {
    return null;
  }
}

export function writeStoredBranch(state: StoredBranchState | null): void {
  if (typeof window === "undefined") return;
  try {
    if (!state || !state.locationId) {
      window.sessionStorage.removeItem(ACTIVE_BRANCH_STORAGE_KEY);
      return;
    }
    window.sessionStorage.setItem(
      ACTIVE_BRANCH_STORAGE_KEY,
      JSON.stringify(state),
    );
  } catch {
    // ignore storage errors
  }
}

export function setPendingTempEmail(email: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (email) {
      window.sessionStorage.setItem(
        PENDING_TEMP_EMAIL_KEY,
        email.trim().toLowerCase(),
      );
    } else {
      window.sessionStorage.removeItem(PENDING_TEMP_EMAIL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}

export function getPendingTempEmail(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.sessionStorage.getItem(PENDING_TEMP_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

/** The email kept on this device by "Remember my email". Passwords are never kept. */
export function readRememberedEmail(): string {
  if (typeof window === "undefined") return "";
  try {
    return window.localStorage.getItem(REMEMBERED_EMAIL_KEY) ?? "";
  } catch {
    return "";
  }
}

export function writeRememberedEmail(email: string | null): void {
  if (typeof window === "undefined") return;
  try {
    if (email) {
      window.localStorage.setItem(REMEMBERED_EMAIL_KEY, email);
    } else {
      window.localStorage.removeItem(REMEMBERED_EMAIL_KEY);
    }
  } catch {
    // ignore storage errors
  }
}
