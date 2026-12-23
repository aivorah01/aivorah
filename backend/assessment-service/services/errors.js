class ApiError extends Error {
  constructor(status, code, message, extra = {}) { super(message); this.status = status; this.code = code; this.extra = extra; }
}
/** Unwraps a supabase reply; a database error never reaches the client as text. */
function must({ data, error }) {
  if (error) { const e = new Error('database_error'); e.dbCode = error.code; e.dbMessage = error.message; throw e; }
  return data;
}
module.exports = { ApiError, must };
