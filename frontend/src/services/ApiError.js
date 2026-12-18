export class ApiError extends Error {
  constructor(code, message, fieldErrors, status) {
    super(message);
    this.name = 'ApiError';
    this.code = code;
    this.fieldErrors = fieldErrors;
    this.status = status;
  }
}
