import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { describe, expect, it } from 'vitest';
import type { AuthUser } from '../src/modules/auth/index.js';
import {
  InMemoryProfilesRepository,
  ProfilesService,
  SaveProfileDto,
  type ProfilesRepository,
} from '../src/modules/profiles/index.js';

const alice: AuthUser = { id: 'user-alice', email: 'alice@tiffin.test' };
const bob: AuthUser = { id: 'user-bob', email: 'bob@tiffin.test' };

/** A complete, valid account-setup answer. */
const ANSWERS = {
  full_name: 'Alice Kumari',
  phone: '+91 98765 43210',
  city: 'Ranchi',
  region: 'Jharkhand',
  language: 'hi',
  adults: 2,
  children: 1,
  diets: ['veg', 'egg'],
  allergies: ['peanuts'],
  dislikes: ['bitter_gourd'],
  appliances: ['stove', 'pressure_cooker'],
  cuisines: ['bihari', 'north_indian'],
  spice_level: 'mild',
  skill: 'easy',
  goal: 'high_protein',
  slots: ['dinner', 'breakfast'],
  weekly_budget_inr: 1500,
};

async function dto(body: Record<string, unknown>) {
  const instance = plainToInstance(SaveProfileDto, body);
  const errors = await validate(instance, { whitelist: true, forbidNonWhitelisted: true });
  return { instance, errors: errors.map((e) => e.property) };
}

function makeService(repo: ProfilesRepository = new InMemoryProfilesRepository()) {
  return new ProfilesService(repo);
}

describe('profiles', () => {
  it('a new account gets defaults and is not onboarded yet', async () => {
    const profiles = makeService();
    const view = await profiles.get(alice);
    expect(view.onboarded).toBe(false);
    expect(view.onboarded_at).toBeNull();
    expect(view.email).toBe(alice.email);
    expect(view.full_name).toBeNull();
    expect(view.diets).toEqual(['veg']);
  });

  it('saving finishes setup and returns what was stored', async () => {
    const profiles = makeService();
    const { instance, errors } = await dto(ANSWERS);
    expect(errors).toEqual([]);

    const saved = await profiles.save(alice, instance);
    expect(saved.onboarded).toBe(true);
    expect(saved.full_name).toBe('Alice Kumari');
    expect(saved.adults).toBe(2);
    // Diets come back most-permissive first, and `diet` speaks for the table.
    expect(saved.diets).toEqual(['egg', 'veg']);
    expect(saved.diet).toBe('egg');
    // Meals are stored in meal order.
    expect(saved.slots).toEqual(['breakfast', 'dinner']);

    const again = await profiles.get(alice);
    expect(again).toMatchObject({ full_name: 'Alice Kumari', onboarded: true, weekly_budget_inr: 1500 });
  });

  it('keeps the first onboarded_at when the profile is edited later', async () => {
    const profiles = makeService();
    const first = await profiles.save(alice, (await dto(ANSWERS)).instance);
    const second = await profiles.save(alice, (await dto({ ...ANSWERS, full_name: 'Alice K' })).instance);
    expect(second.full_name).toBe('Alice K');
    expect(second.onboarded_at).toBe(first.onboarded_at);
    expect(second.created_at).toBe(first.created_at);
  });

  it('refuses avoid-list entries that are not real ingredients (they would filter nothing)', async () => {
    const profiles = makeService();
    const { instance } = await dto({ ...ANSWERS, dislikes: ['unicorn_tears'] });
    await expect(profiles.save(alice, instance)).rejects.toBeInstanceOf(BadRequestException);
  });

  it('is scoped to one person', async () => {
    const profiles = makeService();
    await profiles.save(alice, (await dto(ANSWERS)).instance);
    expect((await profiles.get(bob)).onboarded).toBe(false);
  });

  it('a storage failure is a 503 with a sentence, not the database error', async () => {
    const broken: ProfilesRepository = {
      get: async () => {
        throw new Error('connection refused');
      },
      upsert: async () => {
        throw new Error('connection refused');
      },
    };
    const profiles = makeService(broken);
    await expect(profiles.get(alice)).rejects.toBeInstanceOf(ServiceUnavailableException);
    await expect(profiles.save(alice, (await dto(ANSWERS)).instance)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});

describe('SaveProfileDto', () => {
  it('accepts a complete answer and tidies text', async () => {
    const { instance, errors } = await dto({
      ...ANSWERS,
      full_name: '  Alice   Kumari ',
      phone: '',
      allergies: [' peanuts ', 'Peanuts', 'sesame_seeds'],
    });
    expect(errors).toEqual([]);
    expect(instance.full_name).toBe('Alice Kumari');
    expect(instance.phone).toBeUndefined();
    expect(instance.allergies).toEqual(['peanuts', 'sesame_seeds']);
  });

  it('phone and budget are optional', async () => {
    const { phone: _p, weekly_budget_inr: _b, region: _r, ...rest } = ANSWERS;
    expect((await dto(rest)).errors).toEqual([]);
  });

  it.each([
    ['full_name', { full_name: '   ' }],
    ['phone', { phone: 'call me' }],
    ['city', { city: '' }],
    ['language', { language: 'fr' }],
    ['adults', { adults: 0 }],
    ['diets', { diets: [] }],
    ['diets', { diets: ['carnivore'] }],
    ['appliances', { appliances: [] }],
    ['appliances', { appliances: ['teleporter'] }],
    ['cuisines', { cuisines: ['martian'] }],
    ['spice_level', { spice_level: 'volcanic' }],
    ['skill', { skill: 'wizard' }],
    ['goal', { goal: 'immortality' }],
    ['slots', { slots: [] }],
    ['weekly_budget_inr', { weekly_budget_inr: 50 }],
    ['allergies', { allergies: ['no peanuts please'] }],
  ])('rejects a bad %s', async (field, patch) => {
    expect((await dto({ ...ANSWERS, ...patch })).errors).toContain(field);
  });

  it('refuses fields it does not know', async () => {
    const instance = plainToInstance(SaveProfileDto, { ...ANSWERS, onboarded_at: '2020-01-01' });
    const errors = await validate(instance, { whitelist: true, forbidNonWhitelisted: true });
    expect(errors.map((e) => e.property)).toContain('onboarded_at');
  });
});
