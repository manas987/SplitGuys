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
