import {
  UtensilsCrossed,
  ShoppingCart,
  Coffee,
  Beer,
  Pizza,
  Tag,
  Home,
  Key,
  Lightbulb,
  Wifi,
  ShoppingBasket,
  Wrench,
  Car,
  CarTaxiFront,
  Bus,
  Fuel,
  ParkingCircle,
  PlaneTakeoff,
  Clapperboard,
  Film,
  Gamepad2,
  Music,
  Dumbbell,
  PartyPopper,
  ShoppingBag,
  Shirt,
  Smartphone,
  Gift,
  Sparkles,
  HeartPulse,
  Stethoscope,
  Pill,
  Plane,
  Hotel,
  Luggage,
  MapPin,
  Users,
  Baby,
  Dog,
  GraduationCap,
  Briefcase,
  Landmark,
  Receipt,
  Printer,
  Utensils,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";

const CATEGORY_ICON_MAP: Record<string, LucideIcon> = {
  // legacy (kept for old data safety, no longer assigned to new rows)
  utensils: Utensils,
  "shopping-cart": ShoppingCart,
  car: Car,
  home: Home,
  film: Film,
  ellipsis: Tag,

  // Food & Drinks
  "utensils-crossed": UtensilsCrossed,
  coffee: Coffee,
  beer: Beer,
  pizza: Pizza,

  // Home & Bills
  key: Key,
  lightbulb: Lightbulb,
  wifi: Wifi,
  "shopping-basket": ShoppingBasket,
  wrench: Wrench,

  // Transportation
  "car-taxi-front": CarTaxiFront,
  bus: Bus,
  fuel: Fuel,
  "parking-circle": ParkingCircle,
  "plane-takeoff": PlaneTakeoff,

  // Entertainment
  clapperboard: Clapperboard,
  "gamepad-2": Gamepad2,
  music: Music,
  dumbbell: Dumbbell,
  "party-popper": PartyPopper,

  // Shopping
  "shopping-bag": ShoppingBag,
  shirt: Shirt,
  smartphone: Smartphone,
  gift: Gift,
  sparkles: Sparkles,

  // Health
  "heart-pulse": HeartPulse,
  stethoscope: Stethoscope,
  pill: Pill,

  // Travel & Trips
  plane: Plane,
  hotel: Hotel,
  luggage: Luggage,
  "map-pin": MapPin,

  // Family & Pets
  users: Users,
  baby: Baby,
  dog: Dog,
  "graduation-cap": GraduationCap,

  // Work & Finance
  briefcase: Briefcase,
  landmark: Landmark,
  receipt: Receipt,
  printer: Printer,

  // shared
  tag: Tag,
};

export function getCategoryIcon(iconName: string): LucideIcon {
  return CATEGORY_ICON_MAP[iconName] ?? Tag;
}
