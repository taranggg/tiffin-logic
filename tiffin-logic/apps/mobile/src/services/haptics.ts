import { Platform } from 'react-native';
import * as Haptics from 'expo-haptics';

/**
 * Small physical confirmations. Phones get real haptics; on the web a
 * supporting Android browser gets a tiny vibration, everything else nothing.
 * Never throws: a missing motor is not an error.
 */
const web = Platform.OS === 'web';
const vibrate = (ms: number | number[]) => {
  try {
    (globalThis.navigator as Navigator | undefined)?.vibrate?.(ms);
  } catch {
    /* not supported */
  }
};
const safe = (fn: () => Promise<unknown>) => {
  fn().catch(() => undefined);
};

export const haptic = {
  /** A choice changed: chips, ticks, steppers, radio cards. */
  select() {
    if (web) return;
    safe(() => Haptics.selectionAsync());
  },
  /** A main button was pressed. */
  tap() {
    if (web) return;
    safe(() => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light));
  },
  success() {
    if (web) return vibrate([12, 60, 18]);
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success));
  },
  error() {
    if (web) return vibrate(30);
    safe(() => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Error));
  },
};
