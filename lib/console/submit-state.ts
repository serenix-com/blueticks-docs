// #2839: what a failed console action shows. Pure so it is unit-tested (the repo has no DOM test environment).
import { ApiError } from './api';
import type { ConsoleErrorCode } from './errors';

export interface FailureState { error: string; code: ConsoleErrorCode | null }

export function failureState(err: unknown): FailureState {
  return {
    error: err instanceof Error ? err.message : 'Something went wrong',
    code: err instanceof ApiError && err.code ? err.code : null,
  };
}

/** The "Sign in" shortcut appears only for a duplicate-email signup. */
export function showSignInShortcut(code: ConsoleErrorCode | null): boolean {
  return code === 'email_taken';
}
