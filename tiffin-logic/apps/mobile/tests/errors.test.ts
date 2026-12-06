import { describe, expect, it } from 'vitest';
import { OFFLINE_STATUS, TIMEOUT_STATUS, friendly } from '../src/logic/errors';

const err = (status: number, message = '') => ({ status, message });

describe('friendly errors', () => {
  it('explains being offline and allows a retry', () => {
    const f = friendly(err(OFFLINE_STATUS));
    expect(f).toMatchObject({ kind: 'offline', retry: true });
    expect(f.title).toMatch(/offline/);
  });

  it('explains a timeout and reassures that answers are safe', () => {
    const f = friendly(err(TIMEOUT_STATUS), 'plan');
    expect(f).toMatchObject({ kind: 'timeout', retry: true });
    expect(f.message).toMatch(/answers are safe/);
  });

  it('words 401 differently for sign in and everywhere else', () => {
    expect(friendly(err(401), 'signin').title).toBe('Those details did not match');
    expect(friendly(err(401), 'chat').title).toBe('Please sign in again');
  });

  it('names what went missing on 404', () => {
    expect(friendly(err(404), 'recipe').message).toMatch(/^This recipe/);
    expect(friendly(err(404), 'swap').message).toMatch(/^This plan/);
    expect(friendly(err(404), 'pantry').message).toMatch(/^That item/);
  });

  it('spots an existing account on sign up (409 or wording)', () => {
    expect(friendly(err(409), 'signup').title).toBe('You already have an account');
    expect(friendly(err(400, 'User already registered'), 'signup').title).toBe('You already have an account');
  });

  it('spots bad credentials sent as 400', () => {
    expect(friendly(err(400, 'Invalid login credentials'), 'signin').kind).toBe('auth');
  });

  it('gives the chat limit its own sentence', () => {
    expect(friendly(err(429), 'chat').message).toMatch(/plan is unchanged/);
    expect(friendly(err(429), 'pantry').message).toMatch(/Wait a minute/);
  });

  it('keeps a short server sentence but hides "Request failed" noise', () => {
    expect(friendly(err(400, 'Budget too low for 4 people')).message).toBe('Budget too low for 4 people');
    expect(friendly(err(400, 'Request failed (400)')).message).toMatch(/not quite right/);
    expect(friendly(err(400, 'x'.repeat(200))).message).toMatch(/not quite right/);
  });

  it('never blames the person for a 5xx', () => {
    const f = friendly(err(502, 'Bad gateway'));
    expect(f).toMatchObject({ kind: 'server', retry: true, title: 'Something went wrong on our side' });
  });

  it('copes with anything thrown', () => {
    expect(friendly(null).retry).toBe(true);
    expect(friendly(undefined).message).toBe('Please try again.');
    expect(friendly(new Error('boom')).message).toBe('boom');
  });
});
