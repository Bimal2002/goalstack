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

/** The GoalStack mark: concentric rings with a bright centre. */
export function Logo({ size = 30 }: { size?: number }) {
  // The GoalStack app icon, "Target on stack": a goal resting on stacked plans.
  return (
    <svg width={size} height={size} viewBox="0 0 512 512" aria-label="GoalStack">
      <defs>
        <linearGradient id="gs-tile" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8B5CFF" />
          <stop offset="1" stopColor="#4F46E5" />
        </linearGradient>
      </defs>
      <rect width="512" height="512" rx="112" fill="url(#gs-tile)" />
      <circle cx="256" cy="176" r="100" fill="none" stroke="#FFD15C" strokeWidth="30" />
      <circle cx="256" cy="176" r="36" fill="#FFD15C" />
      <rect x="136" y="324" width="240" height="48" rx="24" fill="#FFFFFF" />
      <rect x="96" y="396" width="320" height="48" rx="24" fill="#C9C3FF" />
    </svg>
  );
}
