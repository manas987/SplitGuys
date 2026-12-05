import { CATEGORIES } from "@repo/core";
import * as I from "lucide-react-native";
import { View } from "react-native";
import { radius, useColors, usePastels } from "@/ui";

type Icon = typeof I.Receipt;
const ICONS: Record<string, Icon> = {
  games: I.Gamepad2, movies: I.Clapperboard, music: I.Music, sports: I.Trophy, entertainment_other: I.Ticket,
  dining_out: I.Utensils, groceries: I.ShoppingCart, liquor: I.Wine, food_other: I.Cookie,
  rent: I.House, mortgage: I.Landmark, household_supplies: I.SprayCan, furniture: I.Sofa, maintenance: I.Wrench, pets: I.PawPrint, services: I.Briefcase, home_other: I.House,
  childcare: I.Baby, clothing: I.Shirt, education: I.GraduationCap, gifts: I.Gift, insurance: I.Shield, medical: I.Stethoscope, taxes: I.FileText, life_other: I.Heart,
  bicycle: I.Bike, bus_train: I.TrainFront, car: I.Car, gas_fuel: I.Fuel, hotel: I.Hotel, parking: I.SquareParking, plane: I.Plane, taxi: I.CarTaxiFront, transportation_other: I.Car,
  cleaning: I.Sparkles, electricity: I.Zap, heat_gas: I.Flame, trash: I.Trash2, tv_phone_internet: I.Wifi, water: I.Droplet, utilities_other: I.Zap,
};
const GROUPS = [...new Set(CATEGORIES.map((c) => c.group))];

export const categoryLabel = (id: string) => CATEGORIES.find((c) => c.id === id)?.label ?? "General";

// Per-category icon on a tile tinted by its category group (design-system §2.1); payments get a muted coin.
export function CategoryTile({ category, size = 40, payment }: { category: string; size?: number; payment?: boolean }) {
  const c = useColors();
  const pastels = usePastels();
  const group = CATEGORIES.find((x) => x.id === category)?.group;
  const Glyph = payment ? I.HandCoins : (ICONS[category] ?? I.Receipt);
  const bg = payment || !group || group === "Uncategorized" ? c.bgSubtle : pastels[GROUPS.indexOf(group) % pastels.length];
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Glyph color={payment ? c.textMuted : c.text} size={Math.round(size * 0.45)} />
    </View>
  );
}
