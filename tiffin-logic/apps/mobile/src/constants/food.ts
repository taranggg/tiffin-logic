/**
 * Food photography, bundled locally.
 *
 * The preview/build has no network at runtime, so every image is a `require()`
 * of a file in `assets/food/`. Photos were collected from the web (Openverse →
 * Flickr / Wikimedia Commons); licences are listed in `assets/food/CREDITS.md`.
 */
import type { ImageSourcePropType } from 'react-native';

export const food = {
  thali: require('../../assets/food/thali.jpg'),
  poha: require('../../assets/food/poha.jpg'),
  upma: require('../../assets/food/upma.jpg'),
  paratha: require('../../assets/food/paratha.jpg'),
  idli: require('../../assets/food/idli.jpg'),
  dal_rice: require('../../assets/food/dal_rice.jpg'),
  khichdi: require('../../assets/food/khichdi.jpg'),
  rajma: require('../../assets/food/rajma.jpg'),
  chole: require('../../assets/food/chole.jpg'),
  biryani: require('../../assets/food/biryani.jpg'),
  paneer: require('../../assets/food/paneer.jpg'),
  soya: require('../../assets/food/soya.jpg'),
  curd_rice: require('../../assets/food/curd_rice.jpg'),
  egg: require('../../assets/food/egg.jpg'),
  chicken: require('../../assets/food/chicken.jpg'),
  snack: require('../../assets/food/snack.jpg'),
  sweet: require('../../assets/food/sweet.jpg'),
  chai: require('../../assets/food/chai.jpg'),
  kitchen: require('../../assets/food/kitchen.jpg'),
  market: require('../../assets/food/market.jpg'),
  roti: require('../../assets/food/roti.jpg'),
  sabzi: require('../../assets/food/sabzi.jpg'),
} satisfies Record<string, ImageSourcePropType>;

export type FoodKey = keyof typeof food;

/**
 * Keyword → photo. Order matters: the first key whose words appear in the
 * recipe id or name wins, so specific dishes come before generic grains.
 */
const RULES: [FoodKey, string[]][] = [
  ['idli', ['idli', 'dosa', 'uttapam', 'vada', 'sambar']],
  ['poha', ['poha', 'chira', 'murmura', 'aval']],
  ['upma', ['upma', 'dalia', 'oats', 'sooji', 'semolina']],
  ['roti', ['chilla', 'cheela', 'chila', 'pudla', 'dhirda']],
  ['paratha', ['paratha', 'parotta', 'thepla', 'puri', 'poori']],
  ['rajma', ['rajma']],
  ['chole', ['chole', 'chana', 'chhole']],
  ['paneer', ['paneer', 'chenna']],
  ['soya', ['soya', 'soy ']],
  ['biryani', ['biryani', 'pulao', 'pulav']],
  ['khichdi', ['khichdi', 'khichri', 'pongal', 'bisi']],
  ['curd_rice', ['curd rice', 'dahi', 'raita', 'thayir']],
  ['egg', ['egg', 'anda', 'omelette', 'bhurji']],
  ['chicken', ['chicken', 'mutton', 'keema', 'fish', 'machh', 'prawn']],
  ['sweet', ['kheer', 'payasam', 'halwa', 'sheera', 'gulab', 'laddoo', 'shrikhand']],
  ['snack', ['cutlet', 'tikki', 'pakora', 'bhajji', 'chaat', 'chivda', 'bhel']],
  ['roti', ['roti', 'chapati', 'phulka', 'bhakri']],
  ['dal_rice', ['dal', 'rice', 'chawal', 'lemon rice', 'pulao rice']],
  ['sabzi', ['sabzi', 'sabji', 'curry', 'masala', 'bhaji', 'kofta']],
];

const FALLBACK: Record<string, FoodKey> = {
  breakfast: 'upma',
  lunch: 'dal_rice',
  dinner: 'sabzi',
  evening_snack: 'snack',
};

export function dishPhoto(recipe: { id?: string; name?: string; meal_type?: string[] }): ImageSourcePropType {
  const hay = `${recipe.id ?? ''} ${recipe.name ?? ''}`.toLowerCase();
  for (const [key, words] of RULES) {
    if (words.some((w) => hay.includes(w))) return food[key];
  }
  const meal = (recipe.meal_type ?? [])[0];
  return food[FALLBACK[meal] ?? 'market'];
}

/** A stable, pleasant photo for a slot when the recipe itself has no name yet. */
export function slotPhoto(mealType?: string): ImageSourcePropType {
  return food[FALLBACK[mealType ?? ''] ?? 'market'];
}
