import { useCallback } from 'react';
import { Linking, Platform, Share } from 'react-native';
import type { ClientAction, Plan } from '../../api';
import { useApp, useFeedback } from '../../providers';
import { applyBought, extrasSection, groceryShareText, grocerySections, type Route } from '../../logic';
import { setFavourite } from '../../services';
import { gramsWeight, rupees } from '../../utils';

/**
 * Carries out what the assistant asked the app to do on this device: the
 * shopping list, ticks, cooked meals, favourites, settings, sharing. Returns
 * the screen to open, if any, so the chat can show its reply first.
 */
export function useClientActions() {
  const app = useApp();
  const { notify } = useFeedback();

  return useCallback(
    async (actions: ClientAction[], plan: Plan | null): Promise<Route | null> => {
      let next: Route | null = null;
      // Extras added earlier in this same turn are not in `app.extras` yet.
      let extras = app.extras;
      const servings = plan ? Math.max(1, plan.input.adults + plan.input.children) : 1;

      for (const action of actions) {
        switch (action.type) {
          case 'grocery_add':
            app.addExtras(action.items);
            extras = [...extras, ...action.items];
            break;
          case 'grocery_remove':
            if (app.removeExtras(action.names) === 0) {
              notify('Those are part of the plan, so they stay. You can tick them off instead.', 'info');
            }
            break;
          case 'grocery_clear_extras':
            app.clearExtras();
            break;
          case 'grocery_mark': {
            const keys = [...(plan?.grocery_list.map((g) => g.ingredient_id) ?? []), ...extras.map((x) => x.id)];
            app.setBought(applyBought(app.bought, action.ingredient_ids, action.bought, keys));
            break;
          }
          case 'mark_cooked':
            app.markCooked({ day: action.day, slot: action.slot }, action.cooked);
            break;
          case 'favourite':
            await setFavourite(action.recipe_id, action.on);
            break;
          case 'settings':
            app.setSettings({
              ...app.settings,
              ...(action.reminders !== undefined ? { reminders: action.reminders } : {}),
              ...(action.lang ? { lang: action.lang } : {}),
            });
            break;
          case 'share_grocery': {
            const sections = [...(plan ? grocerySections(plan.grocery_list) : [])];
            const own = extrasSection(extras);
            if (own) sections.push(own);
            if (sections.length === 0) {
              notify('Your shopping list is empty.', 'info');
              break;
            }
            const text = groceryShareText(sections, plan?.input.duration_days ?? 1, gramsWeight, rupees);
            try {
              if (action.via === 'whatsapp') await Linking.openURL(`https://wa.me/?text=${encodeURIComponent(text)}`);
              else if (Platform.OS === 'web') {
                const nav = navigator as Navigator & { share?: (d: { text: string }) => Promise<void> };
                if (nav.share) await nav.share({ text });
                else {
                  await nav.clipboard?.writeText(text);
                  notify('List copied. Paste it anywhere', 'success');
                }
              } else await Share.share({ message: text });
            } catch {
              /* closing the share sheet is fine */
            }
            break;
          }
          case 'navigate':
            switch (action.to) {
              case 'recipe':
              case 'cook':
                if (action.recipe_id) next = { name: action.to, recipeId: action.recipe_id, servings, day: action.day, slot: action.slot };
                break;
              case 'plus':
                next = { name: 'plus' };
                break;
              default:
                next = { name: action.to };
            }
            break;
        }
      }
      return next;
    },
    [app, notify],
  );
}
