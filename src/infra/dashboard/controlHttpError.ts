/** A control API failure that answers with `status` and `{ "error": message }` rather than a 500. */
export class HttpError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
  }
}
