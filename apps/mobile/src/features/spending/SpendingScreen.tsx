// My spending: my share of every expense, filtered by period / group / category, in my default currency (≈ when converted).
import { useFx, useMe, useSpending } from "@repo/api-client/react";
import { CATEGORIES, formatMoney, NON_GROUP, todayIso, type Period, PERIOD_LABELS as PERIODS, shortDate, ratesLabel, spendingFilter, summarizeSpending, topWithRest } from "@repo/core";
import { useMemo, useState } from "react";
import { ScrollView, View } from "react-native";
import { CategoryTile, categoryLabel } from "@/features/expenses/CategoryTile";
import { errorMessage } from "@/features/format";
import { Card, Chip, Empty, ErrorState, Header, ListRow, Loading, Screen, Sheet, space, Text, usePullRefresh } from "@/ui";
import { MonthBars, RankedBars } from "./SpendingCharts";


export function SpendingScreen() {
  const me = useMe().data;
  const q = useSpending();
  const fx = useFx();
  const pull = usePullRefresh(q.refetch, fx.refetch); // also recovers "Exchange rates unavailable"
  const [period, setPeriod] = useState<Period>("month");
  const [groupPick, setGroup] = useState("");
  const [categoryPick, setCategory] = useState("");
  const [sheet, setSheet] = useState<"group" | "category" | null>(null);
  const cur = me?.defaultCurrency ?? "USD"; // only used once `me` is in (see the loading check)
  const rows = useMemo(() => q.data?.rows ?? [], [q.data]);
  const groups = useMemo(() => [...new Map(rows.filter((r) => r.groupId).map((r) => [r.groupId!, r.groupName ?? "Group"]))], [rows]);
  const cats = useMemo(() => CATEGORIES.filter((c) => rows.some((r) => r.category === c.id)), [rows]);
  // A picked group/category that's gone from the data stops filtering; today in render so "This month" moves on (hunt #87).
  const group = groupPick === NON_GROUP || groups.some(([id]) => id === groupPick) ? groupPick : "";
  const category = cats.some((c) => c.id === categoryPick) ? categoryPick : "";
  const today = todayIso();
  const s = useMemo(() => summarizeSpending(rows, spendingFilter(period, group, category, today), cur, fx.data?.rates ?? {}),
    [rows, period, group, category, today, cur, fx.data]);
  const cat = topWithRest(s.byCategory, 8);
  const converted = s.converted;
  const groupLabel = !group ? "All groups" : group === NON_GROUP ? "Non-group" : groups.find(([id]) => id === group)?.[1] ?? "Group";

  return (
    <Screen testID="spending-screen" refresh={pull}>
      <Header title="Spending" />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -space.xl }} contentContainerStyle={{ gap: 8, paddingHorizontal: space.xl }}>{/* bleeds to the screen edge */}
        {PERIODS.map(([p, label]) => <Chip key={p} testID={`spending-period-${p}`} label={label} selected={period === p} onPress={() => setPeriod(p)} />)}
      </ScrollView>
      <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
        <Chip testID="spending-group" label={`${groupLabel} ▾`} selected={!!group} onPress={() => setSheet("group")} />
        <Chip testID="spending-category" label={`${category ? categoryLabel(category) : "All categories"} ▾`} selected={!!category} onPress={() => setSheet("category")} />
      </View>

      {/* Rates still loading: a partial "You spent" would read as the total (hunt #86). isLoading: not while offline. */}
      {q.isPending || !me || (fx.isLoading && rows.some((r) => r.currencyCode !== cur)) ? <Loading /> : q.error && !q.data ? <ErrorState message={errorMessage(q.error) ?? "Couldn't load spending"} onRetry={() => void q.refetch()} />
      : s.count === 0 && s.missing.length ? <Empty testID="spending-empty" title={fx.isPending ? "Loading exchange rates…" : "Exchange rates unavailable"} text={`Spending in ${s.missing.join(", ")} can't be converted to ${cur} right now.`} />
      : s.count === 0 ? <Empty testID="spending-empty" title="Nothing spent here" text="Try a longer period or clear the filters." />
      : (
        <>
          <Card style={{ padding: 20, gap: 4 }}>
            <Text variant="micro" color="textMuted">You spent</Text>
            <Text variant="money" testID="spending-total">{converted ? "≈ " : ""}{formatMoney(s.total, cur)}</Text>
            <Text variant="caption" color="textMuted">
              {s.count} expense{s.count === 1 ? "" : "s"}{converted ? ` · converted at ${ratesLabel(fx.data?.updatedAt)}` : ""}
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
              items={[...cat.shown.map((c) => ({ key: c.category, minor: c.minor, label: categoryLabel(c.category), leading: <CategoryTile category={c.category} size={28} /> })),
                ...(cat.rest > 0n ? [{ key: "__rest", minor: cat.rest, label: "Everything else" }] : [])]} />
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
