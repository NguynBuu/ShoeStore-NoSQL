export class ApiError extends Error {
  constructor(code, message, fieldErrors) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.fieldErrors = fieldErrors;
  }
}
