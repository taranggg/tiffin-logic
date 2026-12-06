/**
 * @tiffin-logic/planner-engine — shared cost & nutrition maths + planner.
 * Used by the NestJS API (and any future client) as the single source of truth:
 * every number shown to the user comes from here, never from AI text.
 *
 * Layout:
 *   types/      domain types (ingredients, recipes, planner input, plan output)
 *   constants/  slot weights, diet compatibility, labels
 *   data/       seed ingredient + recipe tables
 *   core/       pure calculators (cost, nutrition, filter, scoring, grocery)
 *   planner/    plan building, repair, validation
 */
export type * from './types/index.js';
export * from './constants/index.js';
export * from './data/index.js';
export * from './core/index.js';
export * from './planner/index.js';
