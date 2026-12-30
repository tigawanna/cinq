import { t } from "@/locales/text";

/**
 * Error codes the API can return, plus client-side codes for failures that
 * never reached it. Unknown server codes are kept as plain strings.
 */
export type ApiErrorCode =
  | "bad_request"
  | "unauthorized"
  | "not_found"
  | "rate_limited"
  | "upstream_error"
  | "service_unavailable"
  | "network_error"
  | "invalid_response"
  | (string & {});

/** The error body every non-2xx API response uses. */
export interface ApiErrorBody {
  error: {
    code: string;
    message: string;
    /** Seconds until the caller may retry (429 only). */
    retryAfter?: number;
  };
}

export class ApiError extends Error {
  readonly code: ApiErrorCode;
  /** HTTP status, or 0 when the request never got a response. */
  readonly status: number;
  /** Seconds until a retry is allowed, from the body or the Retry-After header. */
  readonly retryAfter: number | undefined;

  constructor(init: { code: ApiErrorCode; status: number; message: string; retryAfter?: number }) {
    super(init.message);
    this.name = "ApiError";
    this.code = init.code;
    this.status = init.status;
    this.retryAfter = init.retryAfter;
  }

  get isRateLimited() {
    return this.status === 429;
  }

  get isUnauthorized() {
    return this.status === 401;
  }

  get isNotFound() {
    return this.status === 404;
  }

  /** Worth retrying automatically: network failures and 5xx from the API/upstream. */
  get isTransient() {
    return this.status === 0 || this.status >= 500;
  }
}

export function isApiError(value: unknown): value is ApiError {
  return value instanceof ApiError;
}

const DEFAULT_CODE_BY_STATUS: Record<number, ApiErrorCode> = {
  400: "bad_request",
  401: "unauthorized",
  404: "not_found",
  429: "rate_limited",
  502: "upstream_error",
  503: "service_unavailable",
};

/** Parses `Retry-After` (delta-seconds or an HTTP date) into seconds. */
export function parseRetryAfterHeader(value: string | null): number | undefined {
  if (!value) return undefined;
  const seconds = Number(value);
  if (Number.isFinite(seconds)) return Math.max(0, Math.ceil(seconds));
  const date = Date.parse(value);
  if (Number.isNaN(date)) return undefined;
  return Math.max(0, Math.ceil((date - Date.now()) / 1000));
}

/** Builds an ApiError from a non-2xx response, tolerating non-JSON bodies. */
export async function apiErrorFromResponse(response: Response): Promise<ApiError> {
  let body: Partial<ApiErrorBody> | undefined;
  try {
    body = (await response.json()) as Partial<ApiErrorBody>;
  } catch {
    body = undefined;
  }
  const error = body?.error;
  return new ApiError({
    status: response.status,
    code: error?.code ?? DEFAULT_CODE_BY_STATUS[response.status] ?? `http_${response.status}`,
    message: error?.message ?? t("errors.requestFailed", { status: response.status }),
    retryAfter:
      typeof error?.retryAfter === "number"
        ? error.retryAfter
        : parseRetryAfterHeader(response.headers.get("Retry-After")),
  });
}
