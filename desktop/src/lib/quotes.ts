// Built-in quotes. Only lines whose source we are sure of are credited to a person or text.
// Ancient texts are given in our own plain English rendering (the originals are public domain).
// Lines marked "GoalStack" were written for the app. Proverbs are credited as proverbs.
// This file is also bundled for the phone app: run `npm run phone:assets` after changing it.

export type QuoteCat = "discipline" | "focus" | "courage" | "calm" | "india";

export interface BuiltInQuote {
  id: string;
  t: string;
  /** Who said or wrote it, or where it is from. */
  a: string;
  cat: QuoteCat;
  /** The original or a Hindi version, shown when the app is in Hindi or "show Hindi" is on. */
  hi?: string;
}

export const QUOTE_CATS: { id: QuoteCat; name: string }[] = [
  { id: "discipline", name: "Discipline" },
  { id: "focus", name: "Focus" },
  { id: "courage", name: "Courage" },
  { id: "calm", name: "Calm" },
  { id: "india", name: "Indian wisdom" },
];

export const QUOTES: BuiltInQuote[] = [
  // Indian wisdom
  { id: "gita-2-47", t: "You have a right to your work, but never to its fruits. Do not work for the reward, and do not stop working.", a: "Bhagavad Gita 2.47", cat: "india", hi: "कर्मण्येवाधिकारस्ते मा फलेषु कदाचन।" },
  { id: "gita-2-50", t: "Yoga is skill in action.", a: "Bhagavad Gita 2.50", cat: "india", hi: "योगः कर्मसु कौशलम्।" },
  { id: "gita-6-5", t: "Lift yourself up by your own self. Do not let yourself sink.", a: "Bhagavad Gita 6.5", cat: "india", hi: "उद्धरेदात्मनात्मानं नात्मानमवसादयेत्।" },
  { id: "katha-1-3-14", t: "Arise, awake, and learn by going to the wise.", a: "Katha Upanishad 1.3.14", cat: "india", hi: "उत्तिष्ठत जाग्रत प्राप्य वरान्निबोधत।" },
  { id: "viveka-arise", t: "Arise, awake, and stop not till the goal is reached.", a: "Swami Vivekananda", cat: "india", hi: "उठो, जागो और तब तक मत रुको जब तक लक्ष्य प्राप्त न हो जाए।" },
  { id: "viveka-idea", t: "Take up one idea. Make that one idea your life. Think of it, dream of it, live on that idea.", a: "Swami Vivekananda", cat: "india" },
  { id: "viveka-strength", t: "You cannot believe in God until you believe in yourself.", a: "Swami Vivekananda", cat: "india" },
  { id: "kabir-kaal", t: "What you would do tomorrow, do today. What you would do today, do now.", a: "Kabir", cat: "india", hi: "काल करे सो आज कर, आज करे सो अब।" },
  { id: "kabir-dheere", t: "Slowly, slowly, mind, everything happens in its time. The gardener may pour a hundred pots, but fruit comes in its season.", a: "Kabir", cat: "india", hi: "धीरे-धीरे रे मना, धीरे सब कुछ होय।" },
  { id: "kural-619", t: "Even when fate does not allow success, effort still pays the wage of your labour.", a: "Thiruvalluvar, Thirukkural 619", cat: "india" },
  { id: "dhamma-1", t: "Mind comes before all things. Mind is their chief; they are made by mind.", a: "Dhammapada 1", cat: "india" },
  { id: "gandhi-will", t: "Strength does not come from physical capacity. It comes from an indomitable will.", a: "Mahatma Gandhi", cat: "india" },
  { id: "tagore-errors", t: "If you shut the door to all errors, truth will be shut out.", a: "Rabindranath Tagore", cat: "india" },
  { id: "tagore-butterfly", t: "The butterfly counts not months but moments, and has time enough.", a: "Rabindranath Tagore", cat: "india" },
  { id: "kalam-dream", t: "Dream is not what you see in sleep. It is the thing that does not let you sleep.", a: "A. P. J. Abdul Kalam", cat: "india", hi: "सपना वो नहीं जो आप नींद में देखते हैं, सपना वो है जो आपको नींद नहीं आने देता।" },
  { id: "kalam-sun", t: "If you want to shine like the sun, first burn like the sun.", a: "A. P. J. Abdul Kalam", cat: "india", hi: "अगर तुम सूरज की तरह चमकना चाहते हो, तो पहले सूरज की तरह जलो।" },
  { id: "kalam-excellence", t: "Excellence is a continuous process and not an accident.", a: "A. P. J. Abdul Kalam", cat: "india" },
  { id: "prov-chah", t: "Where there is a will, there is a way.", a: "Hindi proverb", cat: "india", hi: "जहाँ चाह, वहाँ राह।" },
  { id: "prov-boond", t: "Drop by drop, the ocean fills.", a: "Hindi proverb", cat: "india", hi: "बूँद-बूँद से सागर भरता है।" },
  { id: "prov-mehnat", t: "The fruit of hard work is sweet.", a: "Hindi proverb", cat: "india", hi: "मेहनत का फल मीठा होता है।" },
  { id: "vrind-abhyas", t: "With steady practice, even a slow mind becomes wise.", a: "Vrind", cat: "india", hi: "करत-करत अभ्यास के जड़मति होत सुजान।" },

  // Discipline
  { id: "durant-habit", t: "We are what we repeatedly do. Excellence, then, is not an act, but a habit.", a: "Will Durant, on Aristotle", cat: "discipline" },
  { id: "clear-systems", t: "You do not rise to the level of your goals. You fall to the level of your systems.", a: "James Clear", cat: "discipline" },
  { id: "franklin-done", t: "Well done is better than well said.", a: "Benjamin Franklin", cat: "discipline" },
  { id: "edison-sweat", t: "Genius is one percent inspiration and ninety-nine percent perspiration.", a: "Thomas Edison", cat: "discipline" },
  { id: "aurelius-be", t: "Waste no more time arguing about what a good person should be. Be one.", a: "Marcus Aurelius", cat: "discipline" },
  { id: "gs-small", t: "Small steps every day.", a: "GoalStack", cat: "discipline", hi: "हर दिन छोटे कदम।" },
  { id: "gs-choose", t: "Discipline is choosing what you want most over what you want now.", a: "GoalStack", cat: "discipline" },
  { id: "gs-done", t: "Done is better than perfect.", a: "GoalStack", cat: "discipline" },
  { id: "gs-streak", t: "Don't break the chain. Show up today, even for five minutes.", a: "GoalStack", cat: "discipline" },

  // Focus
  { id: "laotzu-step", t: "A journey of a thousand miles begins with a single step.", a: "Lao Tzu, Tao Te Ching 64", cat: "focus" },
  { id: "seneca-wait", t: "While we wait for life, life passes.", a: "Seneca", cat: "focus" },
  { id: "gs-next", t: "Focus on the next right thing.", a: "GoalStack", cat: "focus" },
  { id: "gs-one", t: "One task. One hour. No tabs.", a: "GoalStack", cat: "focus" },
  { id: "gs-phone", t: "Your phone can wait. Your goals can't.", a: "GoalStack", cat: "focus", hi: "फ़ोन रुक सकता है, आपके लक्ष्य नहीं।" },
  { id: "gs-three", t: "Three things today. Do them first.", a: "GoalStack", cat: "focus" },

  // Courage
  { id: "ashe-start", t: "Start where you are. Use what you have. Do what you can.", a: "Arthur Ashe", cat: "courage" },
  { id: "gs-begin", t: "You don't have to be great to start, but you have to start to be great.", a: "GoalStack", cat: "courage" },
  { id: "gs-hard", t: "Do the hard thing first. The rest of the day gets easier.", a: "GoalStack", cat: "courage" },
  { id: "gs-later", t: "Future you is watching. Make them proud.", a: "GoalStack", cat: "courage" },

  // Calm
  { id: "gs-breathe", t: "Breathe in. Slow down. Then begin.", a: "GoalStack", cat: "calm", hi: "गहरी साँस लें, धीमे हो जाएँ, फिर शुरू करें।" },
  { id: "gs-rest", t: "Rest is part of the work.", a: "GoalStack", cat: "calm" },
  { id: "gs-enough", t: "Today, enough is enough. Tomorrow is a new page.", a: "GoalStack", cat: "calm" },
];

export interface QuoteSettings {
  builtIn: boolean;
  own: boolean;
  cats: QuoteCat[];
  rotate: "daily" | "hourly" | "15min";
  /** Show the Hindi or original line under the English one when there is one. */
  hindi: boolean;
}

export const defaultQuoteSettings = (): QuoteSettings => ({
  builtIn: true,
  own: true,
  cats: QUOTE_CATS.map((c) => c.id),
  rotate: "daily",
  hindi: false,
});

export interface ShownQuote {
  t: string;
  a?: string;
  hi?: string;
}

/** Every quote the settings allow, own lines first. */
export function quotePool(qs: QuoteSettings, own: string[]): ShownQuote[] {
  const known = new Set(QUOTES.map((q) => norm(q.t)));
  // Older versions started with a few of the GoalStack lines as "own" lines: skip those twins.
  const mine = qs.own ? own.map((t) => t.trim()).filter((t) => t && !(qs.builtIn && known.has(norm(t)))).map((t) => ({ t })) : [];
  const built = qs.builtIn ? QUOTES.filter((q) => qs.cats.includes(q.cat)).map((q) => ({ t: q.t, a: q.a, hi: q.hi })) : [];
  return [...mine, ...built];
}

/** The quote for this moment. It stays the same for the whole day, hour or 15 minutes, and the order is shuffled so neighbours differ. */
export function pickQuote(qs: QuoteSettings, own: string[], now = Date.now(), offset = 0): ShownQuote | null {
  const pool = quotePool(qs, own);
  if (!pool.length) return null;
  const local = now - new Date(now).getTimezoneOffset() * 60000;
  const slot = Math.floor(local / (qs.rotate === "daily" ? 86400000 : qs.rotate === "hourly" ? 3600000 : 900000)) + offset;
  // A fixed stride that shares no factor with the pool size visits every quote once before repeating.
  const n = pool.length;
  let stride = 7;
  while (gcd(stride, n) !== 1) stride++;
  return pool[(((slot * stride) % n) + n) % n];
}

const norm = (t: string) => t.toLowerCase().replace(/[^a-z]/g, "");

function gcd(a: number, b: number): number {
  return b ? gcd(b, a % b) : a;
}
