import { Platform } from 'react-native';

/** Widest the content column grows on tablets and the web. */
export const CONTENT_MAX = 560;

/** Browsers draw a black focus ring on inputs; the design uses a rule instead. */
export const WEB_INPUT_RESET = Platform.OS === 'web' ? ({ outlineStyle: 'none' } as any) : null;
