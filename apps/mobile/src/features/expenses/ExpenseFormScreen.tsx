import type { Expense } from "@repo/api-client";
import { onlineManager } from "@tanstack/react-query";
import { useCreateExpense, useUpdateExpense, useUploadReceipt } from "@repo/api-client/react";
import { buildExpenseInput, type ExpenseForm, freshIdOnChange, getCurrency, hasKeptPayers, isDirty, preview, todayIso, sanitizeAmountInput, shortDate, suggestCategory, withPeople } from "@repo/core";
import { randomUUID } from "expo-crypto";
import { Image } from "expo-image";
import { router, useNavigation, usePreventRemove } from "expo-router";
import Calendar from "lucide-react-native/icons/calendar";
import Divide from "lucide-react-native/icons/divide";
import Paperclip from "lucide-react-native/icons/paperclip";
import Wallet from "lucide-react-native/icons/wallet";
import X from "lucide-react-native/icons/x";
import { type ComponentRef, useEffect, useRef, useState } from "react";
import { Pressable, TextInput, View } from "react-native";
import Animated, { FadeIn } from "react-native-reanimated";
import { errorMessage, payerSummary } from "@/features/format";
import { haptic, Button, Card, Chip, ErrorState, Header, Input, ListRow, Loading, Screen, Text, radius, toast, type, useColors, useConfirm } from "@/ui";
import { CategoryTile, categoryLabel } from "./CategoryTile";
import { PayerSheet } from "./PayerSheet";
import { CategorySheet, CurrencySheet, DateSheet } from "./PickerSheets";
import { pickReceipt, type PickedReceipt } from "./receipt";
import { SPLIT_CHIP, SplitSheet } from "./SplitSheet";
import { usePeople, type With } from "./usePeople";
import { WhoField } from "./WhoField";
import { type Built, formForWho } from "./formForWho";

type SheetName = "payer" | "split" | "currency" | "category" | "date" | null;

export function ExpenseFormScreen({ initial, expense }: { initial: With; expense?: Expense }) {
  const c = useColors();
  const [w, setW] = useState<With>(initial);
  // From ➕ with nobody chosen yet the keyboard starts in "With you and"; from a group/friend page, in the description.
  const askWho = !expense && !initial.groupId && !initial.friendIds.length;
  const descRef = useRef<ComponentRef<typeof TextInput>>(null);
  const amountRef = useRef<ComponentRef<typeof TextInput>>(null);
  const [categoryPicked, setCategoryPicked] = useState(!!expense);
  // Editing: people on the expense stay nameable (non-friends) and, in its own group, kept even if they left.
  const { me, people, ready, failed, defaultCurrency, groupName, left } =
    usePeople(w, expense && (!w.groupId || w.groupId === expense.groupId) ? expense.users : []);
  const [made, setMade] = useState<Built | null>(null);
  const form = made?.form ?? null;
  const [leaving, setLeaving] = useState(false);
  const [sheet, setSheet] = useState<SheetName>(null);
  const [receipt, setReceipt] = useState<PickedReceipt | null>(null);
  // A double tap or a retry re-sends the same create (answered once); changed fields get a new id.
  const [draftId] = useState(() => freshIdOnChange(randomUUID));
  const sent = useRef(false);
  const [confirm, ask] = useConfirm();
  const nav = useNavigation();
  const create = useCreateExpense();
  const update = useUpdateExpense();
  const upload = useUploadReceipt();
  // Rebuild only when *who* changes (picked group/friends), not when a refetch or live sync reshuffles people:
  // that would reset the payer and split someone already set. Editing rebuilds only once you change who.
  const withKey = `${w.groupId}|${w.friendIds.join(",")}`;
  const [firstKey] = useState(withKey);
  const title = expense ? "Edit expense" : "Add expense";

  useEffect(() => {
    if (!ready || !me) return;
    const who = { me: me.id, key: withKey, firstKey, groupId: w.groupId, people: people.map((p) => p.id), defaultCurrency, expense };
    setMade((b) => {
      const n = formForWho(b, who);
      return n.base ? n : { ...n, base: b?.base };
    });
  }, [ready, withKey, expense?.updatedAt]); // eslint-disable-line react-hooks/exhaustive-deps
  // Someone joined the group while the form was open: their row shows, so its values must count (hunt #15).
  const peopleKey = people.map((p) => p.id).join();
  useEffect(() => {
    // eslint-disable-next-line react/set-state-in-effect -- syncs the form with refetched server data
    if (w.groupId) setMade((b) => (b && b.builtFor === withKey ? { ...b, form: withPeople(b.form, people.map((p) => p.id)), base: b.base && withPeople(b.base, people.map((p) => p.id)) } : b));
  }, [peopleKey]); // eslint-disable-line react-hooks/exhaustive-deps

  // Closing a filled form asks first (X, back gesture, hardware back).
  const dirty = !!form && (isDirty(made?.base ?? null, form) || !!receipt);
  // Not once saving: it is saved or queued, so "What you typed will be lost" would be false (hunt #21).
  const allowLeave = usePreventRemove(dirty && !leaving && !(create.isPending || update.isPending || upload.isPending), ({ repeat }) =>
    ask({ title: "Discard changes?", message: "What you typed will be lost.", confirmLabel: "Discard", onConfirm: () => { setLeaving(true); repeat(); } }));

  if (!form || !me) return <Screen><Header close title={title} testID="expense-close" />{failed ? <ErrorState message={errorMessage(failed.error)!} onRetry={failed.retry} /> : <Loading />}</Screen>;
  const set = (p: Partial<ExpenseForm>) => setMade((b) => b && { ...b, form: { ...b.form, ...p } });
  const gone = [...(left ?? [])].filter((id) => form.payer === id || form.included.includes(id));
  const built = buildExpenseInput(form, me.id);
  // The picked group/friends haven't loaded yet: the form still holds the previous pick (hunt #13).
  const behind = made?.builtFor !== withKey;
  const nameOf = (id: string) => people.find((p) => p.id === id)?.name ?? "Someone";
  const pending = create.isPending || update.isPending || upload.isPending;
  const mutErr = create.error ?? update.error ?? upload.error;
  const splitErr = !built.ok && !!form.description && !!form.amount;
  const started = !!(form.description || form.amount);
  const hint = gone.length ? `${gone.map(nameOf).join(", ")} left the group. Take them out of the split to save.`
    : built.ok || splitErr || !started ? null
    : people.length < 2 && !w.groupId ? "Pick who you split with" : !form.description.trim() ? "Add what it was for" : "Add an amount";
  const summary = preview(form, me.id);
  const describe = (description: string) => {
    const guess = categoryPicked ? null : suggestCategory(description);
    set({ description, ...(guess ? { category: guess } : {}) });
  };
  const optIcon = (I: typeof Wallet) => <I color={c.text} size={14} />;
  const grow = { flexGrow: 1, flexShrink: 1, paddingHorizontal: 10 };

  const save = () => {
    if (!built.ok || gone.length || behind || sent.current) return;
    sent.current = true;
    haptic.success();
    const body = { ...built.body, id: draftId(built.body) };
    const done = (e: Expense | null) => {
      allowLeave();
      setLeaving(true);
      if (!e) { // offline: queued on this device
        toast(receipt ? "Saved offline. Attach the receipt once you're back online." : "Saved offline. It syncs when you're back online.");
        return router.back();
      }
      toast(expense ? "Changes saved" : `"${e.description}" added`);
      if (!receipt) return router.back();
      // The expense is saved either way; a failed upload says so instead of failing silently.
      upload.mutate({ expenseId: e.id, file: receipt }, {
        onError: () => toast("Saved, but the receipt didn't upload. Add it again from the expense."),
        onSettled: () => { if (nav.isFocused()) router.back(); },
      });
    };
    if (!receipt) { // instant: leave now; the row shows "Saving" until the server confirms
      if (expense) update.fire({ expenseId: expense.id, input: built.body });
      else create.fire(body);
      allowLeave();
      setLeaving(true);
      toast(!onlineManager.isOnline() ? "Saved offline. It syncs when you're back online." : expense ? "Changes saved" : `"${built.body.description}" added`);
      return router.back();
    }
    const onError = () => { sent.current = false; };
    if (expense) update.mutate({ expenseId: expense.id, input: built.body }, { onSuccess: done, onError });
    else create.mutate(body, { onSuccess: done, onError });
  };
  const pickGroup = (groupId: string) => { setW({ groupId, friendIds: [] }); descRef.current?.focus(); };
  const toggleFriend = (id: string) =>
    setW({ groupId: null, friendIds: w.friendIds.includes(id) ? w.friendIds.filter((x) => x !== id) : [...w.friendIds, id] });
  const chips = w.groupId ? [{ id: w.groupId, label: groupName ?? "Group", group: true }] : people.slice(1).map((p) => ({ id: p.id, label: p.name }));

  return (
    <Screen testID="expense-form-screen">
      <Header close title={title} testID="expense-close"
        right={<Button testID="expense-save" label="Save" size="sm" onPress={save} disabled={!built.ok || gone.length > 0 || behind} loading={pending || behind} />} />
      <WhoField value={w} chips={chips} autoFocus={askWho} onGroup={pickGroup} onFriend={toggleFriend}
        onRemove={(id) => (w.groupId ? setW({ groupId: null, friendIds: [] }) : toggleFriend(id))} />
      <Card style={{ padding: 16, gap: 12, borderRadius: radius.xl }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Pressable testID="expense-category" accessibilityRole="button" accessibilityLabel={`Category: ${categoryLabel(form.category)}`} onPress={() => setSheet("category")}>
            <CategoryTile category={form.category} size={48} />
          </Pressable>
          <TextInput testID="expense-description" maxLength={140} accessibilityLabel="Description" placeholder="What was it for?" placeholderTextColor={c.textFaint}
            ref={descRef} autoFocus={!expense && !askWho} returnKeyType="next" submitBehavior="submit" onSubmitEditing={() => amountRef.current?.focus()}
            value={form.description} onChangeText={describe}
            style={[type.title3, { flex: 1, color: c.text }]} />
        </View>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
          <Chip testID="expense-currency" label={`${form.currencyCode} ▾`} onPress={() => setSheet("currency")} />
          <TextInput ref={amountRef} testID="expense-amount" accessibilityLabel="Amount" placeholder={getCurrency(form.currencyCode).decimals ? "0.00" : "0"}
            placeholderTextColor={c.textFaint} keyboardType="decimal-pad" value={form.amount}
            onChangeText={(v) => set({ amount: sanitizeAmountInput(v, form.amount, form.currencyCode) })} style={[type.display, { flex: 1, color: c.text }]} />
        </View>
        {summary ? <Animated.View entering={FadeIn}><Text testID="expense-preview" variant="caption" color="textMuted">{summary}</Text></Animated.View> : null}
      </Card>
      {/* The three choices every expense has, on one line; each shrinks (label truncates) before wrapping. */}
      <View style={{ flexDirection: "row", gap: 8 }}>
        <Chip testID="expense-payer" style={grow} icon={optIcon(Wallet)} label={`${payerSummary(form.payer, me.id, nameOf)} ▾`} onPress={() => setSheet("payer")} />
        <Chip testID="expense-split" style={grow} icon={optIcon(Divide)} label={`${SPLIT_CHIP[form.splitType]} ▾`} error={splitErr} onPress={() => setSheet("split")} />
        <Chip testID="expense-date" style={[grow, { flexShrink: 0 }]} icon={optIcon(Calendar)} label={form.date === todayIso() ? "Today" : shortDate(form.date)} onPress={() => setSheet("date")} />
      </View>
      {form.kept ? <Text testID="expense-several-payers" variant="caption" color="textMuted">{hasKeptPayers(form) ? "Several people paid this. Changing the amount, payer or split makes it one payer." : "Saving makes this a one-payer expense."}</Text> : null}
      {splitErr ? <Text testID="expense-error" color="danger">{built.error}</Text> : null}
      {hint ? <Text testID="expense-hint" variant="caption" color="textMuted">{hint}</Text> : null}
      <Input testID="expense-notes" maxLength={2000} label="Notes" placeholder="Add a note (optional)" value={form.details} onChangeText={(details) => set({ details })} multiline style={{ minHeight: 80 }} />
      <View style={{ gap: 6 }}>
        <Text variant="caption" color="textMuted">Receipt</Text>
        <Card>
          <ListRow testID="expense-receipt" title={receipt ? "Receipt attached" : "Add a receipt"} meta={receipt ? "Tap to replace" : "Photo of the bill"}
            leading={receipt ? <Image source={{ uri: receipt.uri }} style={{ width: 40, height: 40, borderRadius: radius.sm }} />
              : <View style={{ width: 40, height: 40, borderRadius: radius.sm, backgroundColor: c.bgSubtle, alignItems: "center", justifyContent: "center" }}><Paperclip color={c.text} size={18} /></View>}
            trailing={receipt ? <Chip testID="expense-receipt-remove" icon={optIcon(X)} label="Remove" onPress={() => setReceipt(null)} /> : undefined}
            onPress={async () => setReceipt((await pickReceipt()) ?? receipt)} />
        </Card>
      </View>
      {mutErr ? <Text testID="expense-save-error" color="danger">{errorMessage(mutErr)}</Text> : null}

      <PayerSheet visible={sheet === "payer"} onClose={() => setSheet(null)} form={form} set={set} people={people} me={me.id} />
      <SplitSheet visible={sheet === "split"} onClose={() => setSheet(null)} form={form} set={set} people={people} me={me.id} />
      <CurrencySheet visible={sheet === "currency"} onClose={() => setSheet(null)} value={form.currencyCode} onChange={(currencyCode) => set({ currencyCode })} />
      <CategorySheet visible={sheet === "category"} onClose={() => setSheet(null)} value={form.category} onChange={(category) => { setCategoryPicked(true); set({ category }); }} />
      <DateSheet visible={sheet === "date"} onClose={() => setSheet(null)} value={form.date} onChange={(date) => set({ date })} />
      {confirm}
    </Screen>
  );
}
