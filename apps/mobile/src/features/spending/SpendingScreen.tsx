// My spending: my share of every expense, filtered by period / group / category, in my default currency (≈ when converted).
import { useFx, useMe, useSpending } from "@repo/api-client/react";
import { CATEGORIES, formatMoney, periodRange, summarizeSpending, type Period } from "@repo/core";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { CategoryTile, categoryLabel } from "@/features/expenses/CategoryTile";
import { errorMessage, isoDate } from "@/features/format";
import { shortDate } from "@/features/dates";
import { Card, Chip, Empty, ErrorState, Header, ListRow, Loading, Screen, Sheet, Text } from "@/ui";
import { MonthBars, RankedBars } from "./SpendingCharts";

const PERIODS: [Period, string][] = [["month", "This month"], ["lastMonth", "Last month"], ["3months", "3 months"], ["year", "This year"], ["all", "All time"]];
const NON_GROUP = "__nogroup__";

export function SpendingScreen() {
  const me = useMe().data;
  const q = useSpending();
  const fx = useFx();
  const [period, setPeriod] = useState<Period>("month");
  const [group, setGroup] = useState("");
  const [category, setCategory] = useState("");
  const [sheet, setSheet] = useState<"group" | "category" | null>(null);
  const cur = me?.defaultCurrency ?? "USD";
  const rows = useMemo(() => q.data?.rows ?? [], [q.data]);
  const groups = useMemo(() => [...new Map(rows.filter((r) => r.groupId).map((r) => [r.groupId!, r.groupName ?? "Group"]))], [rows]);
  const cats = useMemo(() => CATEGORIES.filter((c) => rows.some((r) => r.category === c.id)), [rows]);
  const s = useMemo(() => summarizeSpending(rows, {
    ...periodRange(period, isoDate()),
    groupIds: group ? [group === NON_GROUP ? null : group] : undefined,
    categories: category ? [category] : undefined,
  }, cur, fx.data?.rates ?? {}), [rows, period, group, category, cur, fx.data]);
  const converted = fx.data && rows.some((r) => r.currencyCode !== cur);
  const groupLabel = !group ? "All groups" : group === NON_GROUP ? "Non-group" : groups.find(([id]) => id === group)?.[1] ?? "Group";

  return (
    <Screen testID="spending-screen" refresh={{ refreshing: q.isRefetching, onRefresh: () => void q.refetch() }}>
      <Header title="Spending" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {PERIODS.map(([p, label]) => <Chip key={p} testID={`spending-period-${p}`} label={label} selected={period === p} onPress={() => setPeriod(p)} />)}
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Chip testID="spending-group" label={`${groupLabel} ▾`} selected={!!group} onPress={() => setSheet("group")} />
        <Chip testID="spending-category" label={`${category ? categoryLabel(category) : "All categories"} ▾`} selected={!!category} onPress={() => setSheet("category")} />
      </View>

      {q.isPending ? <Loading /> : q.error ? <ErrorState message={errorMessage(q.error) ?? "Couldn't load spending"} onRetry={() => void q.refetch()} />
      : s.count === 0 ? <Empty testID="spending-empty" title="Nothing spent here" text="Try a longer period or clear the filters." />
      : (
        <>
          <Card style={{ padding: 20, gap: 4 }}>
            <Text variant="micro" color="textMuted">You spent</Text>
            <Text variant="display" testID="spending-total">{converted ? "≈ " : ""}{formatMoney(s.total, cur)}</Text>
            <Text variant="caption" color="textMuted">
              {s.count} expense{s.count === 1 ? "" : "s"}{converted ? " · converted at today’s rates" : ""}
              {s.missing.length ? ` · ${s.missing.join(", ")} not included` : ""}
            </Text>
          </Card>
          <Card style={{ padding: 20, gap: 12 }}>
            <Text variant="title3">By month</Text>
            <MonthBars months={s.byMonth} currency={cur} />
          </Card>
          <Card style={{ padding: 20, gap: 16 }}>
            <Text variant="title3">By category</Text>
            <RankedBars testID="spending-categories" currency={cur} total={s.total}
              items={s.byCategory.slice(0, 8).map((c) => ({ key: c.category, minor: c.minor, label: categoryLabel(c.category), leading: <CategoryTile category={c.category} size={28} /> }))} />
          </Card>
          <Card style={{ padding: 20, gap: 16 }}>
            <Text variant="title3">By group</Text>
            <RankedBars testID="spending-groups" currency={cur} total={s.total}
              items={s.byGroup.map((g) => ({ key: g.groupId ?? NON_GROUP, minor: g.minor, label: g.name ?? "Non-group" }))} />
          </Card>
          <Card style={{ paddingVertical: 8 }}>
            <Text variant="title3" style={{ paddingHorizontal: 16, paddingTop: 8 }}>Biggest expenses</Text>
            {s.top.map((t) => (
              <ListRow key={t.id} testID={`spending-top-${t.description}`} title={t.description} meta={`${shortDate(t.date)} · ${t.groupName ?? "Non-group"}`}
                leading={<CategoryTile category={t.category} />}
                trailing={<View style={{ alignItems: "flex-end" }}>
                  <Text variant="bodyStrong">{formatMoney(t.minor, cur)}</Text>
                  {t.currencyCode !== cur ? <Text variant="caption" color="textMuted">{formatMoney(BigInt(t.originalMinor), t.currencyCode)}</Text> : null}
                </View>} />
            ))}
          </Card>
        </>
      )}

      <Sheet testID="spending-group-sheet" title="Group" done={false} visible={sheet === "group"} onClose={() => setSheet(null)}>
        {[["", "All groups"] as const, ...groups, [NON_GROUP, "Non-group"] as const].map(([id, name]) => (
          <ListRow key={id || "all"} testID={`spending-group-${name}`} title={name} selected={group === id} onPress={() => { setGroup(id); setSheet(null); }} />
        ))}
      </Sheet>
      <Sheet testID="spending-category-sheet" title="Category" done={false} visible={sheet === "category"} onClose={() => setSheet(null)}>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
          <Chip testID="spending-category-all" label="All categories" selected={!category} onPress={() => { setCategory(""); setSheet(null); }} />
          {cats.map((c) => <Chip key={c.id} testID={`spending-category-${c.id}`} label={c.label} selected={category === c.id} onPress={() => { setCategory(c.id); setSheet(null); }} />)}
        </View>
      </Sheet>
    </Screen>
  );
}
