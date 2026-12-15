import { CATEGORIES } from "@repo/core";
import Baby from "lucide-react-native/icons/baby";
import Bike from "lucide-react-native/icons/person-cycling";
import Briefcase from "lucide-react-native/icons/briefcase";
import Car from "lucide-react-native/icons/car";
import CarTaxiFront from "lucide-react-native/icons/car-taxi-front";
import Clapperboard from "lucide-react-native/icons/clapperboard";
import Cookie from "lucide-react-native/icons/cookie";
import Droplet from "lucide-react-native/icons/droplet";
import FileText from "lucide-react-native/icons/file-text";
import Flame from "lucide-react-native/icons/flame";
import Fuel from "lucide-react-native/icons/fuel";
import Gamepad2 from "lucide-react-native/icons/gamepad-2";
import Gift from "lucide-react-native/icons/gift";
import GraduationCap from "lucide-react-native/icons/graduation-cap";
import HandCoins from "lucide-react-native/icons/hand-coins";
import Heart from "lucide-react-native/icons/heart";
import Hotel from "lucide-react-native/icons/hotel";
import House from "lucide-react-native/icons/house";
import Landmark from "lucide-react-native/icons/landmark";
import Music from "lucide-react-native/icons/eighth-notes";
import PawPrint from "lucide-react-native/icons/paw-print";
import Plane from "lucide-react-native/icons/plane";
import Receipt from "lucide-react-native/icons/receipt";
import Shield from "lucide-react-native/icons/shield";
import Shirt from "lucide-react-native/icons/shirt";
import ShoppingCart from "lucide-react-native/icons/shopping-cart";
import Sofa from "lucide-react-native/icons/sofa";
import Sparkles from "lucide-react-native/icons/sparkles";
import SprayCan from "lucide-react-native/icons/spray-can";
import SquareParking from "lucide-react-native/icons/square-letter-p";
import Stethoscope from "lucide-react-native/icons/stethoscope";
import Ticket from "lucide-react-native/icons/ticket";
import TrainFront from "lucide-react-native/icons/train-front";
import Trash2 from "lucide-react-native/icons/trash";
import Trophy from "lucide-react-native/icons/trophy";
import Utensils from "lucide-react-native/icons/utensils";
import Wifi from "lucide-react-native/icons/wifi";
import Wine from "lucide-react-native/icons/wine";
import Wrench from "lucide-react-native/icons/wrench";
import Zap from "lucide-react-native/icons/zap";
import { View } from "react-native";
import { radius, useColors, usePastels } from "@/ui";

type Icon = typeof Receipt;
const ICONS: Record<string, Icon> = {
  games: Gamepad2, movies: Clapperboard, music: Music, sports: Trophy, entertainment_other: Ticket,
  dining_out: Utensils, groceries: ShoppingCart, liquor: Wine, food_other: Cookie,
  rent: House, mortgage: Landmark, household_supplies: SprayCan, furniture: Sofa, maintenance: Wrench, pets: PawPrint, services: Briefcase, home_other: House,
  childcare: Baby, clothing: Shirt, education: GraduationCap, gifts: Gift, insurance: Shield, medical: Stethoscope, taxes: FileText, life_other: Heart,
  bicycle: Bike, bus_train: TrainFront, car: Car, gas_fuel: Fuel, hotel: Hotel, parking: SquareParking, plane: Plane, taxi: CarTaxiFront, transportation_other: Car,
  cleaning: Sparkles, electricity: Zap, heat_gas: Flame, trash: Trash2, tv_phone_internet: Wifi, water: Droplet, utilities_other: Zap,
};
const GROUPS = [...new Set(CATEGORIES.map((c) => c.group))];

/** Outside a grouped picker a bare "Other" says nothing, so it names its group: "Transportation · other". */
export const categoryLabel = (id: string) => {
  const c = CATEGORIES.find((x) => x.id === id);
  return !c ? "General" : c.label === "Other" ? `${c.group} · other` : c.label;
};

// Per-category icon on a tile tinted by its category group; payments get a muted coin.
export function CategoryTile({ category, size = 40, payment }: { category: string; size?: number; payment?: boolean }) {
  const c = useColors();
  const pastels = usePastels();
  const group = CATEGORIES.find((x) => x.id === category)?.group;
  const Glyph = payment ? HandCoins : (ICONS[category] ?? Receipt);
  const bg = payment || !group || group === "Uncategorized" ? c.bgSubtle : pastels[GROUPS.indexOf(group) % pastels.length];
  return (
    <View style={{ width: size, height: size, borderRadius: radius.md, backgroundColor: bg, alignItems: "center", justifyContent: "center" }}>
      <Glyph color={payment ? c.textMuted : c.text} size={Math.round(size * 0.45)} />
    </View>
  );
}
