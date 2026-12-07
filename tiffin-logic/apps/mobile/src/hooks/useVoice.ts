import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';
import { requireOptionalNativeModule } from 'expo';

/** The slice of expo-speech-recognition this hook uses. */
interface NativeRecognizer {
  start(options: { lang: string; interimResults: boolean; continuous: boolean; maxAlternatives: number }): void;
  stop(): void;
  abort(): void;
  requestPermissionsAsync(): Promise<{ granted: boolean }>;
  isRecognitionAvailable(): boolean;
  addListener(event: string, listener: (e: any) => void): { remove(): void };
}

let nativeModule: NativeRecognizer | null | undefined;

/**
 * The native recogniser, or null. It is a native module, so it exists in a
 * development or store build but not in Expo Go; requiring it there throws,
 * and we treat that as "no voice" instead of crashing the app.
 */
function nativeRecognizer(): NativeRecognizer | null {
  if (nativeModule !== undefined) return nativeModule;
  if (Platform.OS === 'web') return (nativeModule = null);
  // Probe for the native side first. In dev, Metro reports an error thrown
  // while a module initialises as fatal before our catch below sees it, so
  // requiring the package in Expo Go would crash even inside try/catch.
  if (!requireOptionalNativeModule('ExpoSpeechRecognition')) return (nativeModule = null);
  try {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const mod = require('expo-speech-recognition') as { ExpoSpeechRecognitionModule?: NativeRecognizer };
    nativeModule = mod.ExpoSpeechRecognitionModule ?? null;
  } catch {
    nativeModule = null;
  }
  return nativeModule;
}

function webRecognizerCtor(): any {
  if (Platform.OS !== 'web' || typeof window === 'undefined') return undefined;
  return (window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition;
}

export type VoiceError = 'permission' | 'unavailable' | 'no-speech' | 'failed';

/**
 * Speech to text on every platform that can do it:
 *  - web: the Web Speech API (Chrome, Edge, Safari);
 *  - iOS / Android: the system recogniser through expo-speech-recognition
 *    (needs a development build; Expo Go has no native module for it).
 * Where neither exists `supported` is false and callers hide the mic rather
 * than show a button that does nothing.
 *
 * `onText` gets the final transcript; `partial` shows words as they are heard.
 */
export function useVoice(onText: (text: string) => void, lang = 'en-IN') {
  const [listening, setListening] = useState(false);
  const [partial, setPartial] = useState('');
  const [error, setError] = useState<VoiceError | null>(null);
  const webRec = useRef<any>(null);
  const subs = useRef<Array<{ remove(): void }>>([]);
  const cb = useRef(onText);
  cb.current = onText;

  const native = nativeRecognizer();
  const WebCtor = webRecognizerCtor();
  const supported = !!WebCtor || (!!native && safeAvailable(native));

  const detach = () => {
    for (const s of subs.current) s.remove();
    subs.current = [];
  };

  useEffect(
    () => () => {
      webRec.current?.abort?.();
      if (subs.current.length) native?.abort();
      detach();
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [],
  );

  const finish = useCallback((text?: string) => {
    setListening(false);
    setPartial('');
    if (text && text.trim()) cb.current(text.trim());
  }, []);

  const start = useCallback(async () => {
    setError(null);
    setPartial('');

    if (WebCtor) {
      const rec = new WebCtor();
      rec.lang = lang;
      rec.interimResults = true;
      rec.maxAlternatives = 1;
      let finalText = '';
      rec.onresult = (e: any) => {
        let interim = '';
        for (let i = e.resultIndex ?? 0; i < e.results.length; i++) {
          const r = e.results[i];
          if (r.isFinal) finalText += r[0]?.transcript ?? '';
          else interim += r[0]?.transcript ?? '';
        }
        setPartial(finalText || interim);
      };
      rec.onend = () => finish(finalText);
      rec.onerror = (e: any) => {
        setError(e?.error === 'not-allowed' ? 'permission' : e?.error === 'no-speech' ? 'no-speech' : 'failed');
        setListening(false);
      };
      webRec.current = rec;
      setListening(true);
      try {
        rec.start();
      } catch {
        setListening(false);
        setError('failed');
      }
      return;
    }

    if (!native) {
      setError('unavailable');
      return;
    }
    try {
      const perm = await native.requestPermissionsAsync();
      if (!perm.granted) {
        setError('permission');
        return;
      }
    } catch {
      setError('permission');
      return;
    }

    detach();
    let finalText = '';
    subs.current = [
      native.addListener('result', (e: { isFinal?: boolean; results?: Array<{ transcript?: string }> }) => {
        const text = e.results?.[0]?.transcript ?? '';
        if (e.isFinal) finalText = text;
        setPartial(text);
      }),
      native.addListener('end', () => {
        detach();
        finish(finalText);
      }),
      native.addListener('error', (e: { error?: string }) => {
        setError(e?.error === 'not-allowed' ? 'permission' : e?.error === 'no-speech' ? 'no-speech' : 'failed');
      }),
    ];
    setListening(true);
    try {
      native.start({ lang, interimResults: true, continuous: false, maxAlternatives: 1 });
    } catch {
      detach();
      setListening(false);
      setError('failed');
    }
  }, [WebCtor, native, lang, finish]);

  const stop = useCallback(() => {
    if (webRec.current) webRec.current.stop?.();
    else native?.stop();
  }, [native]);

  return { supported, listening, partial, error, start: () => void start(), stop };
}

function safeAvailable(native: NativeRecognizer): boolean {
  try {
    return native.isRecognitionAvailable();
  } catch {
    return false;
  }
}

/** Recognition language for the app's language setting. */
export const voiceLang = (lang: 'en' | 'hi' | undefined) => (lang === 'hi' ? 'hi-IN' : 'en-IN');
