import {
  ClipboardCheck,
  Home,
  LayoutGrid,
  Sparkles,
  Target,
  TrendingUp,
  UserRound,
  type LucideIcon,
} from "lucide-react";

export type NavItem = {
  to: string;
  label: string;
  shortLabel: string;
  description: string;
  icon: LucideIcon;
};

export const NAV_ITEMS: NavItem[] = [
  {
    to: "/",
    label: "Home",
    shortLabel: "Home",
    description: "Your day at a glance",
    icon: Home,
  },
  {
    to: "/missions",
    label: "My Missions",
    shortLabel: "Missions",
    description: "Promises you are keeping",
    icon: Target,
  },
  {
    to: "/checkin",
    label: "Daily Check-in",
    shortLabel: "Check-in",
    description: "Report your day to Zaza",
    icon: ClipboardCheck,
  },
  {
    to: "/companion",
    label: "AI Companion",
    shortLabel: "Zaza",
    description: "Talk it through with Zaza",
    icon: Sparkles,
  },
  {
    to: "/progress",
    label: "Progress",
    shortLabel: "Progress",
    description: "See how far you have come",
    icon: TrendingUp,
  },
  {
    to: "/vision-board",
    label: "Vision Board",
    shortLabel: "Vision",
    description: "The life you are building",
    icon: LayoutGrid,
  },
  {
    to: "/profile",
    label: "My Profile",
    shortLabel: "Profile",
    description: "Settings and preferences",
    icon: UserRound,
  },
];

export const COMPANION_NAME = "Zaza";
