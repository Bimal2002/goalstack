// One consistent line-icon set (Lucide) for the whole app, plus the app's logo mark.
import {
  Activity, AlarmClock, BookOpen, Brain, Briefcase, Camera, Code2, Coffee, Dumbbell, Globe, HeartPulse, Home,
  Leaf, Music, Palette, Plane, Sparkles, Star, Sun, Target, Users, Wallet, type LucideIcon, type LucideProps,
} from "lucide-react";

export const AREA_ICONS: Record<string, LucideIcon> = {
  "heart-pulse": HeartPulse,
  briefcase: Briefcase,
  wallet: Wallet,
  users: Users,
  "book-open": BookOpen,
  brain: Brain,
  palette: Palette,
  dumbbell: Dumbbell,
  leaf: Leaf,
  sparkles: Sparkles,
  home: Home,
  plane: Plane,
  music: Music,
  code: Code2,
  sun: Sun,
  star: Star,
  target: Target,
  globe: Globe,
  coffee: Coffee,
  camera: Camera,
  activity: Activity,
  alarm: AlarmClock,
};

/** Old saved data used emoji for area icons; map them to icon names. */
const EMOJI_TO_ICON: Record<string, string> = {
  "💪": "heart-pulse",
  "🚀": "briefcase",
  "💰": "wallet",
  "❤️": "users",
  "📚": "book-open",
  "🧘": "brain",
  "🎨": "palette",
  "⭐": "star",
};
export function normaliseAreaIcon(icon: string): string {
  if (AREA_ICONS[icon]) return icon;
  return EMOJI_TO_ICON[icon] ?? "star";
}

export function AreaIcon({ icon, size = 16, color, ...rest }: { icon?: string; size?: number; color?: string } & Omit<LucideProps, "ref">) {
  const C = AREA_ICONS[normaliseAreaIcon(icon ?? "star")] ?? Star;
  return <C size={size} color={color ?? "currentColor"} strokeWidth={1.9} aria-hidden {...rest} />;
}

/** The FocusUp mark: concentric rings with a bright centre. */
export function Logo({ size = 30 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-label="FocusUp Desk">
      <defs>
        <linearGradient id="lg-mark" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="var(--accent2)" />
          <stop offset="1" stopColor="var(--accent)" />
        </linearGradient>
      </defs>
      <circle cx="16" cy="16" r="13" fill="none" stroke="url(#lg-mark)" strokeWidth="3" />
      <circle cx="16" cy="16" r="7.5" fill="none" stroke="url(#lg-mark)" strokeWidth="2.6" opacity="0.85" />
      <circle cx="16" cy="16" r="3" fill="var(--accent2)" />
    </svg>
  );
}
