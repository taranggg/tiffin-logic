import { useCallback, useEffect, useRef, useState } from 'react';
import { Platform } from 'react-native';

/**
 * Speech-to-text where the platform gives it to us for free: the Web Speech
 * API in Chrome, Edge and Safari. Elsewhere `supported` is false and callers
 * hide the mic rather than show a button that does nothing.
 */
export function useVoice(onText: (text: string) => void, lang = 'en-IN') {
  const [listening, setListening] = useState(false);
  const recRef = useRef<any>(null);
  const cb = useRef(onText);
  cb.current = onText;

  const Ctor =
    Platform.OS === 'web' && typeof window !== 'undefined'
      ? ((window as any).SpeechRecognition ?? (window as any).webkitSpeechRecognition)
      : undefined;
  const supported = !!Ctor;

  useEffect(() => () => recRef.current?.abort?.(), []);

  const start = useCallback(() => {
    if (!Ctor) return;
    const rec = new Ctor();
    rec.lang = lang;
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e: any) => {
      const text = e.results?.[0]?.[0]?.transcript;
      if (text) cb.current(String(text));
    };
    rec.onend = () => setListening(false);
    rec.onerror = () => setListening(false);
    recRef.current = rec;
    setListening(true);
    rec.start();
  }, [Ctor, lang]);

  const stop = useCallback(() => {
    recRef.current?.stop?.();
    setListening(false);
  }, []);

  return { supported, listening, start, stop };
}
