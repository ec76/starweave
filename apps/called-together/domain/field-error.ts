/**
 * A refusal an editorial action reports to the admin pages: the HTTP status, and
 * the form field it belongs to when it is about one field rather than the action.
 */
export class FieldError<Field extends string = string> extends Error {
  constructor(
    message: string,
    readonly status: 400 | 403 | 404 | 409 | 503,
    readonly field?: Field,
  ) {
    super(message);
  }
}
