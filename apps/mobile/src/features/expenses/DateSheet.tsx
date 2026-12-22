import { todayIso, MONTHS, monthGrid } from "@repo/core";
import ChevronLeft from "lucide-react-native/icons/chevron-left";
import ChevronRight from "lucide-react-native/icons/chevron-right";
import { useState } from "react";
import { Pressable, View } from "react-native";
import { Chip, IconButton, Sheet, Text, radius, useColors } from "@/ui";

const WEEK = ["M", "T", "W", "T", "F", "S", "S"];

// Month calendar + quick chips; closes on pick. ponytail: hand-rolled grid, no datetimepicker dep.
export function DateSheet({ value, onChange, visible, onClose }: { visible: boolean; onClose: () => void; value: string; onChange: (d: string) => void }) {
  const c = useColors();
  const [y0, m0] = value.split("-").map(Number);
  const [view, setView] = useState({ y: y0!, m: m0! - 1 });
  // The shown month follows the value when it changes from outside (e.g. a chip, or another expense).
  const [seen, setSeen] = useState(value);
  if (seen !== value) { setSeen(value); setView({ y: y0!, m: m0! - 1 }); }
  const today = todayIso();
  const yesterday = todayIso(new Date(Date.now() - 86_400_000));
  const pick = (d: string) => { onChange(d); onClose(); };
  const shift = (n: number) => setView(({ y, m }) => ({ y: y + Math.floor((m + n) / 12), m: (m + n + 12) % 12 }));
  return (
    <Sheet testID="date-sheet" title="Date" visible={visible} onClose={onClose} done={false}>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip testID="date-today" label="Today" selected={value === today} onPress={() => pick(today)} />
        <Chip testID="date-yesterday" label="Yesterday" selected={value === yesterday} onPress={() => pick(yesterday)} />
      </View>
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <IconButton testID="date-prev" label="Previous month" onPress={() => shift(-1)}><ChevronLeft color={c.text} size={18} /></IconButton>
        <Text variant="title3" style={{ flex: 1, textAlign: "center" }}>{MONTHS[view.m]} {view.y}</Text>
        <IconButton testID="date-next" label="Next month" onPress={() => shift(1)}><ChevronRight color={c.text} size={18} /></IconButton>
      </View>
      <View style={{ flexDirection: "row" }}>
        {WEEK.map((d, i) => <Text key={i} variant="caption" color="textMuted" style={{ flex: 1, textAlign: "center" }}>{d}</Text>)}
      </View>
      {monthGrid(view.y, view.m).map((week, wi) => (
        <View key={wi} style={{ flexDirection: "row" }}>
          {week.map((day, di) => {
            const iso = day ? `${view.y}-${String(view.m + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}` : "";
            const on = iso === value;
            return (
              <View key={di} style={{ flex: 1, alignItems: "center" }}>
                {day ? (
                  <Pressable testID={`date-day-${iso}`} accessibilityRole="button" accessibilityLabel={iso} accessibilityState={{ selected: on }} onPress={() => pick(iso)}
                    style={{ width: 40, height: 40, borderRadius: radius.full, alignItems: "center", justifyContent: "center", backgroundColor: on ? c.ink : "transparent", borderWidth: iso === today && !on ? 1 : 0, borderColor: c.borderStrong }}>
                    <Text style={{ color: on ? c.onInk : c.text }}>{day}</Text>
                  </Pressable>
                ) : null}
              </View>
            );
          })}
        </View>
      ))}
    </Sheet>
  );
}
