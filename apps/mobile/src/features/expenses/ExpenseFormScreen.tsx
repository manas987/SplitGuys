import type { Expense } from "@repo/api-client";
import { useCreateExpense, useUpdateExpense, useUploadReceipt } from "@repo/api-client/react";
import { getCurrency } from "@repo/core";
import { router } from "expo-router";
import { Calendar, Paperclip, Shapes } from "lucide-react-native";
import { useEffect, useState } from "react";
import { Pressable, ScrollView, TextInput, View } from "react-native";
import { errorMessage, isoDate, payerSummary } from "@/features/format";
import { Button, Card, Chip, Header, Input, Loading, Screen, Text, radius, type, useColors } from "@/ui";
import { categoryLabel } from "./ExpenseRow";
import { PayerSheet } from "./PayerSheet";
import { CategorySheet, CurrencySheet, DateSheet, WithSheet } from "./PickerSheets";
import { pickReceipt, type PickedReceipt } from "./receipt";
import { SPLIT_LABEL, SplitSheet } from "./SplitSheet";
import { buildExpenseInput, formFromExpense, newForm, type ExpenseForm } from "./splitForm";
import { usePeople, type With } from "./usePeople";

type SheetName = "with" | "payer" | "split" | "currency" | "category" | "date" | null;

export function ExpenseFormScreen({ initial, expense }: { initial: With; expense?: Expense }) {
  const c = useColors();
  const [w, setW] = useState<With>(initial);
  const { me, people, ready, defaultCurrency } = usePeople(w);
  const [form, setForm] = useState<ExpenseForm | null>(null);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [receipt, setReceipt] = useState<PickedReceipt | null>(null);
  const create = useCreateExpense();
  const update = useUpdateExpense();
  const upload = useUploadReceipt();
  const peopleKey = people.map((p) => p.id).join(",");

  useEffect(() => {
    if (!ready || !me) return;
    const ids = people.map((p) => p.id);
    setForm((f) => {
      if (!f && expense) return formFromExpense(expense, ids);
      const fresh = newForm({ me: me.id, people: ids, currencyCode: f?.currencyCode ?? defaultCurrency, groupId: w.groupId, date: f?.date ?? isoDate() });
      return f ? { ...fresh, description: f.description, amount: f.amount, category: f.category, details: f.details } : fresh;
    });
  }, [ready, peopleKey]); // eslint-disable-line react-hooks/exhaustive-deps

  if (!form || !me) return <Screen><Header close title={expense ? "Edit expense" : "Add expense"} /><Loading /></Screen>;
  const set = (p: Partial<ExpenseForm>) => setForm({ ...form, ...p });
  const built = buildExpenseInput(form);
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";
  const pending = create.isPending || update.isPending || upload.isPending;
  const mutErr = create.error ?? update.error ?? upload.error;

  const save = () => {
    if (!built.ok) return;
    const done = (e: Expense) => {
      if (receipt) upload.mutate({ expenseId: e.id, file: receipt }, { onSettled: () => router.back() });
      else router.back();
    };
    if (expense) update.mutate({ expenseId: expense.id, input: built.body }, { onSuccess: done });
    else create.mutate(built.body, { onSuccess: done });
  };
  const withLabel = w.groupId ? (people.length ? `Group · ${people.length} people` : "Group") : people.length > 1 ? people.slice(1).map((p) => p.name).join(", ") : "Just you";

  return (
    <Screen testID="expense-form-screen"
      footer={<Button testID="expense-save" label={expense ? "Save changes" : "Save"} onPress={save} disabled={!built.ok} loading={pending} />}>
      <Header close title={expense ? "Edit expense" : "Add expense"} testID="expense-close" />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text color="textMuted">With you and:</Text>
        <Chip testID="expense-with" label={withLabel} onPress={() => (expense ? undefined : setSheet("with"))} />
      </View>
      <Card style={{ padding: 16, gap: 12, borderRadius: radius.xl }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable testID="expense-category" accessibilityLabel={`Category: ${categoryLabel(form.category)}`} onPress={() => setSheet("category")}
            style={{ width: 48, height: 48, borderRadius: radius.md, backgroundColor: c.bgSubtle, alignItems: "center", justifyContent: "center" }}>
            <Shapes color={c.textMuted} size={22} />
          </Pressable>
          <TextInput testID="expense-description" accessibilityLabel="Description" placeholder="What was it for?" placeholderTextColor={c.textFaint}
            value={form.description} onChangeText={(description) => set({ description })} style={[type.title3, { flex: 1, color: c.text }]} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Chip testID="expense-currency" label={`${form.currencyCode} ▾`} onPress={() => setSheet("currency")} />
          <TextInput testID="expense-amount" accessibilityLabel="Amount" placeholder={getCurrency(form.currencyCode).decimals ? "0.00" : "0"}
            placeholderTextColor={c.textFaint} keyboardType="decimal-pad" autoFocus={!expense} value={form.amount}
            onChangeText={(amount) => set({ amount })} style={[type.display, { flex: 1, color: c.text }]} />
        </View>
        <Text variant="caption" color="textMuted">{categoryLabel(form.category)}</Text>
      </Card>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        <Chip testID="expense-payer" label={`${payerSummary(form.payer, me.id, nameOf)} ▾`} onPress={() => setSheet("payer")} />
        <Chip testID="expense-split" label={`${SPLIT_LABEL[form.splitType]} ▾`} onPress={() => setSheet("split")} />
        <Chip testID="expense-date" icon={<Calendar color={c.text} size={14} />} label={form.date === isoDate() ? "Today" : form.date} onPress={() => setSheet("date")} />
        <Chip testID="expense-receipt" icon={<Paperclip color={c.text} size={14} />} label={receipt ? "Receipt ✓" : "Receipt"}
          onPress={async () => setReceipt((await pickReceipt()) ?? receipt)} />
      </ScrollView>
      <Input testID="expense-notes" label="Notes" value={form.details} onChangeText={(details) => set({ details })} multiline style={{ height: 80, paddingTop: 12 }} />
      {!built.ok && form.description && form.amount ? <Text testID="expense-error" color="owe">{built.error}</Text> : null}
      {mutErr ? <Text testID="expense-save-error" color="danger">{errorMessage(mutErr)}</Text> : null}

      <WithSheet visible={sheet === "with"} onClose={() => setSheet(null)} value={w} onChange={setW} />
      <PayerSheet visible={sheet === "payer"} onClose={() => setSheet(null)} form={form} set={set} people={people} me={me.id} />
      <SplitSheet visible={sheet === "split"} onClose={() => setSheet(null)} form={form} set={set} people={people} />
      <CurrencySheet visible={sheet === "currency"} onClose={() => setSheet(null)} value={form.currencyCode} onChange={(currencyCode) => set({ currencyCode })} />
      <CategorySheet visible={sheet === "category"} onClose={() => setSheet(null)} value={form.category} onChange={(category) => set({ category })} />
      <DateSheet visible={sheet === "date"} onClose={() => setSheet(null)} value={form.date} onChange={(date) => set({ date })} />
    </Screen>
  );
}
