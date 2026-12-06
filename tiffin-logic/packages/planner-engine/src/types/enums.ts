/**
 * Closed vocabularies shared by recipes, planner input and plan output
 * (spec: Recipe format field rules).
 */

export type Diet = 'veg' | 'egg' | 'nonveg' | 'jain' | 'vegan';

export type MealSlot = 'breakfast' | 'lunch' | 'evening_snack' | 'dinner';

export type Appliance =
  | 'stove'
  | 'pressure_cooker'
  | 'microwave'
  | 'airfryer'
  | 'oven'
  | 'mixer'
  | 'toaster'
  | 'kettle'
  | 'rice_cooker'
  | 'sandwich_maker'
  | 'idli_steamer'
  | 'wet_grinder';

export type Cuisine =
  | 'north_indian'
  | 'south_indian'
  | 'bengali'
  | 'gujarati'
  | 'maharashtrian'
  | 'punjabi'
  | 'rajasthani'
  | 'bihari'
  | 'street_food'
  | 'pan_indian';

export type Skill = 'easy' | 'comfortable' | 'expert';

export type Goal = 'balanced' | 'high_protein' | 'weight_loss' | 'muscle_gain' | 'diabetic_friendly';

export type ShopSection =
  | 'Vegetables'
  | 'Fruits'
  | 'Dairy & Eggs'
  | 'Meat & Poultry'
  | 'Staples & Grains'
  | 'Pulses & Lentils'
  | 'Spices & Masalas'
  | 'Oils & Fats'
  | 'Frozen & Packaged';
