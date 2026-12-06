/**
 * Demo: the spec's worked example + two more scenarios.
 * Run: npm run demo
 */
import { SLOT_LABELS } from '../constants/index.js';
import { perMealHintInr } from '../core/cost.js';
import { buildPlan } from '../planner/index.js';
import type { PlannerInput } from '../types/index.js';

function show(title: string, input: PlannerInput) {
  console.log('\n' + '='.repeat(72));
  console.log(title);
  console.log('='.repeat(72));
  console.log(
    `Budget ₹${input.budget_inr} · ${input.duration_days} day(s) · ${input.slots.join(' + ')} · ` +
      `${input.adults} adult(s)${input.children ? ` + ${input.children} child(ren)` : ''} · ` +
      `${input.diet} · ${input.goal} · ${input.appliances.join(', ')}`,
  );
  console.log(`Live hint: ₹${Math.round(perMealHintInr(input))} per person per meal`);

  const plan = buildPlan(input);
  console.log(`\nSlot targets: ${Object.entries(plan.slot_targets_inr).map(([k, v]) => `${SLOT_LABELS[k as keyof typeof plan.slot_targets_inr]} ₹${Math.round(v)}`).join(' · ')}`);
  console.log(`Shortlists (AI input in phase 2): ${JSON.stringify(plan.shortlist_counts)}`);

  for (const meal of plan.meals) {
    console.log(
      `  Day ${meal.day} ${SLOT_LABELS[meal.slot].padEnd(13)} ${meal.recipe_name.padEnd(34)} ₹${meal.cost_inr} · ${Math.round(meal.nutrition.protein_g)}g protein · ${meal.time_min} min`,
    );
  }

  const b = plan.budget;
  console.log(
    `\nFood eaten ₹${b.total_eaten_cost_inr} · Shopping bill ₹${b.shopping_bill_inr} · ` +
      `Staples left ₹${b.leftover_staples_inr} · Per day ₹${b.cost_per_day_inr} · Per meal ₹${b.cost_per_meal_inr}`,
  );
  console.log(`Fits budget: ${b.fits_budget ? 'YES' : `NO — ₹${b.gap_inr} over`}`);
  for (const w of b.warnings) console.log(`  ⚠ ${w}`);
  for (const s of b.suggestions) console.log(`  → ${s}`);

  console.log('\nDaily nutrition (per person):');
  for (const d of plan.daily_nutrition) {
    console.log(`  Day ${d.day}: ${d.kcal} kcal · ${d.protein_g}g protein · ${d.carbs_g}g carbs · ${d.fat_g}g fat`);
  }

  console.log(`\nGrocery list (${plan.grocery_list.length} items):`);
  let section = '';
  for (const g of plan.grocery_list) {
    if (g.shop_section !== section) {
      section = g.shop_section;
      console.log(`\n  [${section}]`);
    }
    const pantryNote = g.qty_from_pantry_g > 0 ? ` (have ${g.qty_from_pantry_g}g at home)` : '';
    console.log(`    ${g.name.padEnd(30)} ${g.packs} × ${g.pack_size_g}g = ${g.qty_to_buy_g}g · ₹${g.cost_inr}${pantryNote}`);
  }

  if (plan.prep_tips.length) {
    console.log('\nPrep tips:');
    for (const t of plan.prep_tips) console.log(`  • ${t}`);
  }
  console.log(`\nValidation: ${plan.validation.errors.length ? plan.validation.errors.join('; ') : 'all checks passed ✓'}`);
}

// 1) Spec example: ₹1000, 1 week, breakfast + dinner, 1 person → ~₹57 / ₹86 targets
show('1) Spec example — ₹1000/week, breakfast + dinner, 1 person, veg, stove only', {
  budget_inr: 1000,
  duration_days: 7,
  slots: ['breakfast', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove'],
  diet: 'veg',
  goal: 'balanced',
});

// 2) Student on ₹1000/week, all 4 slots, high protein, stove + pressure cooker
show('2) Hostel student — ₹1000/week, 4 slots, high protein, stove + pressure cooker', {
  budget_inr: 1000,
  duration_days: 7,
  slots: ['breakfast', 'lunch', 'evening_snack', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove', 'pressure_cooker'],
  diet: 'veg',
  goal: 'high_protein',
  max_time_weekday_min: 30,
});

// 3) Small family — ₹3500/week, 2 adults + 1 child, egg diet, pantry credit
show('3) Small family — ₹3500/week, 2 adults + 1 child, eggetarian, with pantry', {
  budget_inr: 3500,
  duration_days: 7,
  slots: ['breakfast', 'lunch', 'dinner'],
  adults: 2,
  children: 1,
  appliances: ['stove', 'pressure_cooker', 'mixer'],
  diet: 'egg',
  goal: 'balanced',
  pantry: { atta: 2000, rice: 1000, toor_dal: 500, oil: 500 },
});

// 4) Impossible budget — honest reporting
show('4) Impossible budget — ₹150/week, 4 slots (engine must say so honestly)', {
  budget_inr: 150,
  duration_days: 7,
  slots: ['breakfast', 'lunch', 'evening_snack', 'dinner'],
  adults: 1,
  children: 0,
  appliances: ['stove'],
  diet: 'veg',
  goal: 'balanced',
});
