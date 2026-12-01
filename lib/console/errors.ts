// #2839: plain-language console errors. The backend returns raw Feathers/Mongo text such as
// "email: value already exists."; that must never reach the screen. Pure, so it is unit-tested.

export type ConsoleErrorCode = 'email_taken' | 'bad_credentials';

export interface FriendlyError { message: string; code?: ConsoleErrorCode }

export const EMAIL_TAKEN_MESSAGE = 'This email is already registered. Try signing in.';
export const NETWORK_MESSAGE = 'We could not reach Blueticks. Check your connection and try again.';
export const BAD_CREDENTIALS_MESSAGE = 'That email and password do not match. Check them and try again.';
export const PHONE_FORMAT_MESSAGE = 'Enter the number in international format with a + and the country code, for example +14155550123.';
export const API_PLAN_REQUIRED_MESSAGE = 'Choose an API plan on the Billing page to add a Number.';
const SERVER_MESSAGE = 'Something went wrong on our side. Please try again in a minute.';
const GENERIC_MESSAGE = 'We could not complete that. Please try again.';

// Shapes of raw backend text we never show: "email: value already exists.", E11000 duplicate key,
// mongoose "validation failed", stack-like text, and "field: value" style validator output.
const DUPLICATE = /already exists|duplicate key|E11000|must be unique/i;
const RAW_LOOKING = /E11000|validation failed|Cast to|ObjectId|^\w+(\.\w+)*: .*(exists|invalid|required|not allowed)/i;

/** Where the call went: decides which plain message a status maps to. */
export interface CallContext { path: string; method: string }

function isSignup(ctx: CallContext): boolean { return ctx.path === 'users' && ctx.method === 'POST'; }
function isLogin(ctx: CallContext): boolean { return ctx.path === 'authentication'; }

/** Machine fields of the /v1 error envelope: `code` and the `details[].path` of a validation failure. */
export interface ErrorBody { code?: string; paths?: readonly string[] }

function isAddNumber(ctx: CallContext): boolean { return ctx.path === 'v1/numbers' && ctx.method === 'POST'; }

export function friendlyError(ctx: CallContext, status: number, raw: string | null, body: ErrorBody = {}): FriendlyError {
  // Add Number. Matched on status + the envelope's machine code / field path, never on the message text.
  if (isAddNumber(ctx) && status === 400 && body.code === 'invalid_request' && body.paths?.includes('phone_number')) return { message: PHONE_FORMAT_MESSAGE };
  if (isAddNumber(ctx) && status === 402 && body.code === 'api_plan_required') return { message: API_PLAN_REQUIRED_MESSAGE };
  // feathers-mongoose turns a Mongo duplicate key (11000) into a Conflict: HTTP 409 + "<field>: <value> already exists."
  // Both must match, so a reworded 409 or the same text on another status is never read as "email taken".
  if (isSignup(ctx) && status === 409 && raw !== null && DUPLICATE.test(raw)) return { message: EMAIL_TAKEN_MESSAGE, code: 'email_taken' };
  if (isLogin(ctx) && (status === 401 || status === 400)) return { message: BAD_CREDENTIALS_MESSAGE, code: 'bad_credentials' };
  if (status === 401) return { message: 'Your session has expired. Please sign in again.' };
  if (status === 403) return { message: 'This account is not allowed to do that.' };
  if (status === 429) return { message: 'Too many requests. Wait a moment and try again.' };
  if (status >= 500) return { message: SERVER_MESSAGE };
  if (raw === null || raw.trim() === '' || RAW_LOOKING.test(raw)) return { message: GENERIC_MESSAGE };
  return { message: raw };
}
