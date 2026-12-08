/**
 * Turns any thrown thing into one calm sentence a person can act on.
 *
 * Screens never show raw server text like "Request failed (502)". They call
 * `friendly(error, context)` and get a title, a sentence and whether a retry
 * makes sense. Pure — unit-tested in tests/errors.test.ts.
 */

export type ErrorContext = 'signin' | 'signup' | 'otp' | 'plan' | 'swap' | 'chat' | 'pantry' | 'household' | 'recipe' | 'history' | 'generic';

export interface Friendly {
  title: string;
  message: string;
  /** True when trying the same thing again could work. */
  retry: boolean;
  kind: 'offline' | 'timeout' | 'auth' | 'limit' | 'input' | 'missing' | 'server' | 'plus';
}

/** Duck-typed so tests don't need the real ApiError class. */
interface WithStatus {
  status?: number;
  message?: string;
}

/** Status used by api.ts when a request runs past its deadline. */
export const TIMEOUT_STATUS = -1;
/** Status used by api.ts when the network never answered. */
export const OFFLINE_STATUS = 0;

export function friendly(error: unknown, context: ErrorContext = 'generic'): Friendly {
  const e = (error ?? {}) as WithStatus;
  const status = typeof e.status === 'number' ? e.status : undefined;
  const raw = typeof e.message === 'string' ? e.message : '';

  if (status === OFFLINE_STATUS) {
    return {
      kind: 'offline',
      title: 'You seem to be offline',
      message: 'We could not reach Tiffin Logic. Check your internet connection and try again.',
      retry: true,
    };
  }
  if (status === TIMEOUT_STATUS) {
    return {
      kind: 'timeout',
      title: 'That took too long',
      message: 'The server is slow right now. Your answers are safe, so try again.',
      retry: true,
    };
  }
  if (status === 401) {
    if (context === 'otp') {
      return { kind: 'auth', title: 'That code did not work', message: 'It may be mistyped or expired. Check your email, or send a new code.', retry: false };
    }
    if (context === 'signin') {
      return { kind: 'auth', title: 'Those details did not match', message: 'Check your email and password, then try again.', retry: false };
    }
    return { kind: 'auth', title: 'Please sign in again', message: 'Your session ended. Sign in and we will pick up where you left off.', retry: false };
  }
  if (status === 402) {
    return { kind: 'plus', title: 'Part of Tiffin Logic Plus', message: raw || 'This needs Tiffin Logic Plus.', retry: false };
  }
  if (status === 403) {
    return { kind: 'auth', title: 'Not allowed', message: raw || 'Your account cannot do that.', retry: false };
  }
  if (status === 404) {
    const what = context === 'recipe' ? 'This recipe' : context === 'plan' || context === 'swap' || context === 'chat' ? 'This plan' : 'That item';
    return { kind: 'missing', title: 'Not found', message: `${what} is no longer available. Go back and try another.`, retry: false };
  }
  if (status === 409 && context === 'signup') {
    return { kind: 'input', title: 'You already have an account', message: 'That email is already registered. Sign in instead.', retry: false };
  }
  if (status === 429) {
    return {
      kind: 'limit',
      title: context === 'otp' ? 'Please wait a moment' : 'Daily limit reached',
      message: context === 'otp' ? 'Too many codes asked for. Wait a minute, then send a new one.' : context === 'chat' ? 'You have used today\'s plan changes. They reset tomorrow, and your plan is unchanged.' : 'Too many tries. Wait a minute and try again.',
      retry: false,
    };
  }
  if (status !== undefined && status >= 400 && status < 500) {
    // The API's own sentence is usually readable; keep it unless it is a stack of field names.
    const usable = raw && !/^Request failed/.test(raw) && raw.length < 160;
    if (context === 'signup' && /already|registered|exists/i.test(raw)) {
      return { kind: 'input', title: 'You already have an account', message: 'That email is already registered. Sign in instead.', retry: false };
    }
    if (context === 'signin' && /invalid|credential|password/i.test(raw)) {
      return { kind: 'auth', title: 'Those details did not match', message: 'Check your email and password, then try again.', retry: false };
    }
    return { kind: 'input', title: 'Please check that', message: usable ? raw : 'Something in that request was not quite right.', retry: false };
  }
  if (status !== undefined && status >= 500) {
    return {
      kind: 'server',
      title: 'Something went wrong on our side',
      message: 'It is not you. Wait a moment and try again.',
      retry: true,
    };
  }
  return {
    kind: 'server',
    title: 'Something went wrong',
    message: raw && raw.length < 160 ? raw : 'Please try again.',
    retry: true,
  };
}
