import type { Expense } from "@repo/api-client";
import { onlineManager } from "@tanstack/react-query";
import { useCreateExpense, useUpdateExpense, useUploadReceipt } from "@repo/api-client/react";
import { getCurrency } from "@repo/core";
import { Image } from "expo-image";
import { router, usePreventRemove } from "expo-router";
import Calendar from "lucide-react-native/icons/calendar";
import Paperclip from "lucide-react-native/icons/paperclip";
import { useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import { shortDate } from "@/features/dates";
import { errorMessage, isoDate, payerSummary } from "@/features/format";
import { haptic, Button, Card, Chip, Header, Input, Loading, Screen, Text, radius, toast, type, useColors, useConfirm } from "@/ui";
import { CategoryTile, categoryLabel } from "./CategoryTile";
import { isDirty, sanitizeAmount } from "./formState";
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
  const { me, people, ready, defaultCurrency, groupName } = usePeople(w);
  const [form, setForm] = useState<ExpenseForm | null>(null);
  const base = useRef<ExpenseForm | null>(null);
  const [leaving, setLeaving] = useState(false);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [receipt, setReceipt] = useState<PickedReceipt | null>(null);
  const [confirm, ask] = useConfirm();
  const create = useCreateExpense();
  const update = useUpdateExpense();
  const upload = useUploadReceipt();
  const peopleKey = people.map((p) => p.id).join(",");
  const title = expense ? "Edit expense" : "Add expense";

  useEffect(() => {
    if (!ready || !me) return;
    const ids = people.map((p) => p.id);
    setForm((f) => {
      if (!f && expense) return (base.current = formFromExpense(expense, ids));
      const fresh = newForm({ me: me.id, people: ids, currencyCode: f?.currencyCode ?? defaultCurrency, groupId: w.groupId, date: f?.date ?? isoDate() });
      return f ? { ...fresh, description: f.description, amount: f.amount, category: f.category, details: f.details } : (base.current = fresh);
    });
  }, [ready, peopleKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Closing a filled form asks first (X, back gesture, hardware back).
  const dirty = !!form && (isDirty(base.current, form) || !!receipt);
  const allowLeave = usePreventRemove(dirty && !leaving, ({ repeat }) =>
    ask({ title: "Discard changes?", message: "What you typed will be lost.", confirmLabel: "Discard", onConfirm: () => { setLeaving(true); repeat(); } }));

  if (!form || !me) return <Screen><Header close title={title} testID="expense-close" /><Loading /></Screen>;
  const set = (p: Partial<ExpenseForm>) => setForm({ ...form, ...p });
  const built = buildExpenseInput(form);
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";
  const pending = create.isPending || update.isPending || upload.isPending;
  const mutErr = create.error ?? update.error ?? upload.error;
  const splitErr = !built.ok && !!form.description && !!form.amount;

  const save = () => {
    if (!built.ok) return;
    haptic.success();
    const done = (e: Expense | null) => {
      allowLeave();
      setLeaving(true);
      if (!e) { // offline: queued on this device
        toast(receipt ? "Saved offline. Attach the receipt once you're back online." : "Saved offline. It syncs when you're back online.");
        return router.back();
      }
      toast(expense ? "Changes saved" : `"${e.description}" added`);
      if (receipt) upload.mutate({ expenseId: e.id, file: receipt }, { onSettled: () => router.back() });
      else router.back();
    };
    if (!receipt) { // instant: leave now; the row shows "Saving" until the server confirms
      if (expense) update.fire({ expenseId: expense.id, input: built.body });
      else create.fire(built.body);
      allowLeave();
      setLeaving(true);
      toast(!onlineManager.isOnline() ? "Saved offline. It syncs when you're back online." : expense ? "Changes saved" : `"${built.body.description}" added`);
      return router.back();
    }
    if (expense) update.mutate({ expenseId: expense.id, input: built.body }, { onSuccess: done });
    else create.mutate(built.body, { onSuccess: done });
  };
  const withLabel = w.groupId ? `${groupName ?? "Group"}${people.length ? ` · ${people.length}` : ""}` : people.length > 1 ? people.slice(1).map((p) => p.name).join(", ") : "Just you";

  return (
    <Screen testID="expense-form-screen">
      <Header close title={title} testID="expense-close"
        right={<Button testID="expense-save" label="Save" size="sm" onPress={save} disabled={!built.ok} loading={pending} />} />
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text color="textMuted">With you and:</Text>
        <Chip testID="expense-with" label={withLabel} onPress={expense ? undefined : () => setSheet("with")} />
      </View>
      <Card style={{ padding: 16, gap: 12, borderRadius: radius.xl }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable testID="expense-category" accessibilityRole="button" accessibilityLabel={`Category: ${categoryLabel(form.category)}`} onPress={() => setSheet("category")}>
            <CategoryTile category={form.category} size={48} />
          </Pressable>
          <TextInput testID="expense-description" accessibilityLabel="Description" placeholder="What was it for?" placeholderTextColor={c.textFaint}
            autoFocus={!expense} returnKeyType="next" value={form.description} onChangeText={(description) => set({ description })}
            style={[type.title3, { flex: 1, color: c.text }]} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Chip testID="expense-currency" label={`${form.currencyCode} ▾`} onPress={() => setSheet("currency")} />
          <TextInput testID="expense-amount" accessibilityLabel="Amount" placeholder={getCurrency(form.currencyCode).decimals ? "0.00" : "0"}
            placeholderTextColor={c.textFaint} keyboardType="numbers-and-punctuation" value={form.amount}
            onChangeText={(v) => set({ amount: sanitizeAmount(v, form.amount) })} style={[type.display, { flex: 1, color: c.text }]} />
        </View>
      </Card>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>
        <Chip testID="expense-payer" label={`${payerSummary(form.payer, me.id, nameOf)} ▾`} onPress={() => setSheet("payer")} />
        <Chip testID="expense-split" label={`${SPLIT_LABEL[form.splitType]} ▾`} error={splitErr} onPress={() => setSheet("split")} />
        <Chip testID="expense-date" icon={<Calendar color={c.text} size={14} />} label={form.date === isoDate() ? "Today" : shortDate(form.date)} onPress={() => setSheet("date")} />
        <Chip testID="expense-receipt" label={receipt ? "Receipt" : "Add receipt"}
          icon={receipt ? <Image source={{ uri: receipt.uri }} style={{ width: 22, height: 22, borderRadius: 4 }} /> : <Paperclip color={c.text} size={14} />}
          onPress={async () => setReceipt((await pickReceipt()) ?? receipt)} />
      </View>
      {splitErr ? <Text testID="expense-error" color="danger">{built.error}</Text> : null}
      <Input testID="expense-notes" label="Notes" value={form.details} onChangeText={(details) => set({ details })} multiline style={{ minHeight: 80 }} />
      {mutErr ? <Text testID="expense-save-error" color="danger">{errorMessage(mutErr)}</Text> : null}

      <WithSheet visible={sheet === "with"} onClose={() => setSheet(null)} value={w} onChange={setW} />
      <PayerSheet visible={sheet === "payer"} onClose={() => setSheet(null)} form={form} set={set} people={people} me={me.id} />
      <SplitSheet visible={sheet === "split"} onClose={() => setSheet(null)} form={form} set={set} people={people} />
      <CurrencySheet visible={sheet === "currency"} onClose={() => setSheet(null)} value={form.currencyCode} onChange={(currencyCode) => set({ currencyCode })} />
      <CategorySheet visible={sheet === "category"} onClose={() => setSheet(null)} value={form.category} onChange={(category) => set({ category })} />
      <DateSheet visible={sheet === "date"} onClose={() => setSheet(null)} value={form.date} onChange={(date) => set({ date })} />
      {confirm}
    </Screen>
  );
}
