export class ServiceError extends Error {
  constructor(
    readonly status: 400 | 409 | 410 | 413 | 503,
    readonly code: string,
    message: string,
  ) {
    super(message);
  }
}
export function unavailable(code: string) {
  return new ServiceError(503, code, 'The service is temporarily unavailable. Retry shortly.');
}
