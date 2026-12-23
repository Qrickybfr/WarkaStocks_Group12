export const ERROR_MESSAGES: Record<string, string> = {
  VALIDATION_FAILED: "Please check the highlighted fields and try again.",
  INSUFFICIENT_STOCK: "There is not enough stock available for one or more items.",
  INVALID_STATE_TRANSITION: "This action is not allowed in the current status.",
  UNAUTHENTICATED: "Please sign in to continue.",
  SESSION_EXPIRED: "Your session has expired. Please sign in again.",
  FORBIDDEN: "You do not have permission to perform this action.",
  BUSINESS_NOT_ACTIVE: "Your business account is currently suspended or inactive. Contact your administrator.",
  PASSWORD_CHANGE_REQUIRED: "You must change your temporary password before continuing.",
  NOT_FOUND: "The requested record could not be found.",
  DUPLICATE_SKU: "A product with this SKU already exists.",
  DUPLICATE_EMAIL: "An account with this email already exists.",
  IDEMPOTENCY_CONFLICT: "This request was already submitted. Please refresh and check.",
  AI_EXTRACTION_FAILED: "We could not read the uploaded file. Please try another file.",
  AI_OUTPUT_INVALID: "The extracted data was invalid. Please review and try again.",
  RATE_LIMITED: "Too many requests. Please wait a moment and try again.",
  AI_UNAVAILABLE: "The AI service is temporarily unavailable. Please try again shortly.",
};

export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    details?: unknown[];
    requestId?: string;
  };
}

export interface InsufficientStockDetail {
  productId: string;
  available: number;
  requested: number;
}

const FALLBACK_ERROR_MESSAGE = "Something went wrong. Please try again.";

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function extractErrorPayload(error: unknown): Record<string, unknown> | null {
  if (!isRecord(error)) {
    return null;
  }

  if (isRecord(error.error)) {
    return error.error;
  }

  return error;
}

function isInsufficientStockDetail(item: unknown): item is InsufficientStockDetail {
  return (
    isRecord(item) &&
    typeof item.productId === "string" &&
    typeof item.available === "number" &&
    Number.isFinite(item.available) &&
    typeof item.requested === "number" &&
    Number.isFinite(item.requested)
  );
}

/**
 * Returns a user-friendly error message from an API error code.
 * Never throws and never exposes raw HTTP text.
 */
export function getErrorMessage(error: unknown): string {
  try {
    const payload = extractErrorPayload(error);
    const code = payload && typeof payload.code === "string" ? payload.code : null;
    if (code && code in ERROR_MESSAGES) {
      return ERROR_MESSAGES[code];
    }
    return FALLBACK_ERROR_MESSAGE;
  } catch {
    return FALLBACK_ERROR_MESSAGE;
  }
}

/**
 * Type-safe check for INSUFFICIENT_STOCK API errors.
 * Returns the validated details array so callers can display available quantities,
 * or null if the error is not an INSUFFICIENT_STOCK error with valid details.
 */
export function isInsufficientStock(error: unknown): InsufficientStockDetail[] | null {
  try {
    const payload = extractErrorPayload(error);
    if (!payload || payload.code !== "INSUFFICIENT_STOCK") {
      return null;
    }

    if (!Array.isArray(payload.details)) {
      return [];
    }

    return payload.details.filter(isInsufficientStockDetail);
  } catch {
    return null;
  }
}

