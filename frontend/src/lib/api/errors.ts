import { getErrorMessage } from "@/lib/errors";

export class ApiError extends Error {
  status: number;
  code: string;
  details?: unknown;
  requestId?: string;

  constructor(input: {
    status: number;
    code: string;
    message: string;
    details?: unknown;
    requestId?: string;
  }) {
    super(input.message);
    this.name = "ApiError";
    this.status = input.status;
    this.code = input.code;
    this.details = input.details;
    this.requestId = input.requestId;
  }
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

export function parseApiErrorPayload(
  status: number,
  payload: unknown,
  fallbackMessage?: string,
): ApiError {
  if (isRecord(payload)) {
    const errorObj = isRecord(payload.error) ? payload.error : payload;
    const code =
      typeof errorObj.code === "string" && errorObj.code
        ? errorObj.code
        : `HTTP_${status}`;
    const message =
      typeof errorObj.message === "string" && errorObj.message.trim()
        ? errorObj.message
        : getErrorMessage(payload);
    const requestId =
      typeof payload.requestId === "string"
        ? payload.requestId
        : typeof errorObj.requestId === "string"
          ? errorObj.requestId
          : undefined;
    const details = errorObj.details;

    return new ApiError({
      status,
      code,
      message,
      details,
      requestId,
    });
  }

  return new ApiError({
    status,
    code: `HTTP_${status}`,
    message: fallbackMessage || getErrorMessage(payload),
  });
}

export async function parseApiErrorResponse(
  response: Response,
): Promise<ApiError> {
  let payload: unknown = null;
  try {
    payload = await response.json();
  } catch {
    // non-JSON response
  }
  return parseApiErrorPayload(
    response.status,
    payload,
    response.statusText || undefined,
  );
}
