export type Category = { id: string; label: string; group: string };

const TREE: Record<string, [id: string, label: string][]> = {
  Entertainment: [["games", "Games"], ["movies", "Movies"], ["music", "Music"], ["sports", "Sports"], ["entertainment_other", "Other"]],
  "Food and drink": [["dining_out", "Dining out"], ["groceries", "Groceries"], ["liquor", "Liquor"], ["food_other", "Other"]],
  Home: [["rent", "Rent"], ["mortgage", "Mortgage"], ["household_supplies", "Household supplies"], ["furniture", "Furniture"], ["maintenance", "Maintenance"], ["pets", "Pets"], ["services", "Services"], ["home_other", "Other"]],
  Life: [["childcare", "Childcare"], ["clothing", "Clothing"], ["education", "Education"], ["gifts", "Gifts"], ["insurance", "Insurance"], ["medical", "Medical expenses"], ["taxes", "Taxes"], ["life_other", "Other"]],
  Transportation: [["bicycle", "Bicycle"], ["bus_train", "Bus/train"], ["car", "Car"], ["gas_fuel", "Gas/fuel"], ["hotel", "Hotel"], ["parking", "Parking"], ["plane", "Plane"], ["taxi", "Taxi"], ["transportation_other", "Other"]],
  Utilities: [["cleaning", "Cleaning"], ["electricity", "Electricity"], ["heat_gas", "Heat/gas"], ["trash", "Trash"], ["tv_phone_internet", "TV/Phone/Internet"], ["water", "Water"], ["utilities_other", "Other"]],
  Uncategorized: [["general", "General"]],
};

export const CATEGORIES: readonly Category[] = Object.entries(TREE).flatMap(([group, items]) =>
  items.map(([id, label]) => ({ id, label, group })),
);

const ids = new Set(CATEGORIES.map((x) => x.id));
export const isCategory = (id: string): boolean => ids.has(id);

// ponytail: keyword table, not NLP; extend the list when users report misses.
const KEYWORDS: [RegExp, string][] = [
  [/\b(taxi|cab|uber|lyft|ola|rickshaw)\b/i, "taxi"],
  [/\b(flight|plane|airfare)\b/i, "plane"],
  [/\b(train|bus|metro|subway)\b/i, "bus_train"],
  [/\b(fuel|petrol|gas station|diesel)\b/i, "gas_fuel"],
  [/\b(parking)\b/i, "parking"],
  [/\b(hotel|hostel|airbnb|stay)\b/i, "hotel"],
  [/\b(dinner|lunch|breakfast|brunch|restaurant|cafe|coffee|pizza|meal)\b/i, "dining_out"],
  [/\b(groceries|grocery|supermarket)\b/i, "groceries"],
  [/\b(beer|wine|drinks|bar)\b/i, "liquor"],
  [/\b(movie|movies|cinema|film)\b/i, "movies"],
  [/\b(concert|gig|music)\b/i, "music"],
  [/\b(rent)\b/i, "rent"],
  [/\b(electricity|power bill)\b/i, "electricity"],
  [/\b(water bill)\b/i, "water"],
  [/\b(wifi|internet|phone|broadband)\b/i, "tv_phone_internet"],
  [/\b(gift|present)\b/i, "gifts"],
  [/\b(doctor|pharmacy|medicine|hospital)\b/i, "medical"],
];
/** Category guessed from the description ("Uber" → taxi), or null. */
export const suggestCategory = (description: string) => KEYWORDS.find(([re]) => re.test(description))?.[1] ?? null;

/** Outside a grouped picker a bare "Other" says nothing, so it names its group: "Transportation · other". */
export function categoryLabel(id: string): string {
  const c = CATEGORIES.find((x) => x.id === id);
  return !c ? "General" : c.label === "Other" ? `${c.group} · other` : c.label;
}
