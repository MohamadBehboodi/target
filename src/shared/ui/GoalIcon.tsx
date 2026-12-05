import {
  Activity,
  BookOpen,
  Brain,
  Briefcase,
  Clock,
  Coffee,
  Dumbbell,
  Flame,
  Footprints,
  GraduationCap,
  HeartPulse,
  Leaf,
  Moon,
  Music,
  Palette,
  Sparkles,
  Target,
  Trophy,
  Utensils,
  Wallet,
  type LucideIcon,
} from 'lucide-react';

export const GOAL_ICON_MAP: Record<string, LucideIcon> = {
  Target,
  HeartPulse,
  Dumbbell,
  Wallet,
  BookOpen,
  Brain,
  Flame,
  Sparkles,
  Coffee,
  Moon,
  Utensils,
  Briefcase,
  GraduationCap,
  Trophy,
  Leaf,
  Clock,
  Activity,
  Footprints,
  Palette,
  Music,
};

export const GOAL_ICON_NAMES = Object.keys(GOAL_ICON_MAP);

export interface GoalIconProps {
  name: string;
  className?: string;
}

export function GoalIcon({ name, className = 'h-5 w-5' }: GoalIconProps) {
  const Icon = GOAL_ICON_MAP[name] ?? Target;
  return <Icon className={className} />;
}
