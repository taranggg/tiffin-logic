/**
 * Strip money/calorie figures from model prose. If a sentence was mostly a
 * number, it is dropped; the service always appends engine-computed facts, so
 * the user still sees the real cost.
 */
export function sanitiseReply(text: string): string {
  return text
    .split(/(?<=[.!?])\s+/)
    .filter((sentence) => !/(₹|rs\.?\s?\d|\d+\s*(?:rupees|kcal|calories|cal\b))/i.test(sentence))
    .join(' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 240);
}
