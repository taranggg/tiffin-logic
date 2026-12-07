import { useCallback, useEffect, useState } from 'react';
import * as Speech from 'expo-speech';
import { speakable } from '../logic';

/**
 * Text to speech, for spoken assistant replies. expo-speech covers iOS,
 * Android and the web (via speechSynthesis) and needs no native build step.
 */
export function useSpeak(lang: 'en' | 'hi' = 'en') {
  const [speaking, setSpeaking] = useState(false);

  useEffect(() => () => void Speech.stop(), []);

  const speak = useCallback(
    (text: string) => {
      const words = speakable(text);
      if (!words) return;
      void Speech.stop();
      setSpeaking(true);
      Speech.speak(words, {
        language: lang === 'hi' ? 'hi-IN' : 'en-IN',
        rate: 1,
        onDone: () => setSpeaking(false),
        onStopped: () => setSpeaking(false),
        onError: () => setSpeaking(false),
      });
    },
    [lang],
  );

  const stop = useCallback(() => {
    void Speech.stop();
    setSpeaking(false);
  }, []);

  return { speak, stop, speaking };
}
