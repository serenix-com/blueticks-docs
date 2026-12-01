import { describe, expect, it } from 'vitest';
import { BAD_CREDENTIALS_MESSAGE, EMAIL_TAKEN_MESSAGE, friendlyError } from './errors';

const signup = { path: 'users', method: 'POST' };
const login = { path: 'authentication', method: 'POST' };
const keys = { path: 'internal/api-keys', method: 'POST' };

describe('friendlyError', () => {
  it('maps the raw duplicate-email text on signup to the plain message', () => {
    const out = friendlyError(signup, 409, 'email: value already exists.');
    expect(out).toEqual({ message: EMAIL_TAKEN_MESSAGE, code: 'email_taken' });
    expect(out.message).not.toMatch(/value already exists/);
  });
  it('maps an E11000 duplicate on signup too', () => {
    expect(friendlyError(signup, 409, 'E11000 duplicate key error collection: users index: email_1').code).toBe('email_taken');
  });
  it('maps a failed login to plain copy', () => {
    expect(friendlyError(login, 401, 'Invalid login')).toEqual({ message: BAD_CREDENTIALS_MESSAGE, code: 'bad_credentials' });
  });
  it('hides server errors and raw validator text elsewhere', () => {
    expect(friendlyError(keys, 500, 'MongoServerError: boom').message).toMatch(/our side/);
    expect(friendlyError(keys, 400, 'name: value already exists.').message).not.toMatch(/already exists/);
    expect(friendlyError(keys, 400, null).message).toMatch(/could not complete/);
  });
  it('keeps a readable backend message', () => {
    expect(friendlyError(keys, 400, 'Key name is too long').message).toBe('Key name is too long');
  });
});

describe('email_taken gating (review #56)', () => {
  it('needs status 409 AND the duplicate text', () => {
    expect(friendlyError(signup, 409, 'email: value already exists.').code).toBe('email_taken');
    expect(friendlyError(signup, 500, 'email: value already exists.').code).toBeUndefined();
    expect(friendlyError(signup, 400, 'email: value already exists.').code).toBeUndefined();
    expect(friendlyError(signup, 409, 'Something else conflicted').code).toBeUndefined();
  });
  it('never leaks the raw duplicate text on a non-409', () => {
    expect(friendlyError(signup, 500, 'email: value already exists.').message).not.toMatch(/already exists/);
  });
});
