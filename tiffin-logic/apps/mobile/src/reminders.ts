import { Platform } from 'react-native';
import type { Plan } from './api';
import { buildReminders } from './logic/reminders';
import type { Lang } from './store';

/**
 * Schedules Tiffin Buddy's local notifications on the phone. Replaces any
 * earlier schedule, so it is safe to call whenever the plan or the switch
 * changes. The web has no scheduled notifications: there the Today card
 * carries the same nudges. Returns how many were scheduled (0 if not allowed).
 */
export async function syncReminders(plan: Plan | null, enabled: boolean, lang: Lang): Promise<number> {
  if (Platform.OS === 'web') return 0;
  try {
    const N = await import('expo-notifications');
    await N.cancelAllScheduledNotificationsAsync();
    if (!enabled || !plan) return 0;

    const current = await N.getPermissionsAsync();
    const granted = current.granted || (current.canAskAgain && (await N.requestPermissionsAsync()).granted);
    if (!granted) return 0;

    N.setNotificationHandler({
      handleNotification: async () => ({ shouldShowBanner: true, shouldShowList: true, shouldPlaySound: false, shouldSetBadge: false }),
    });
    const list = buildReminders(plan, new Date(), lang).slice(0, 60); // iOS keeps at most 64
    for (const r of list) {
      await N.scheduleNotificationAsync({
        content: { title: r.title, body: r.body },
        trigger: { type: N.SchedulableTriggerInputTypes.DATE, date: r.at },
      });
    }
    return list.length;
  } catch {
    return 0; // reminders are a nicety; never break the app over them
  }
}
