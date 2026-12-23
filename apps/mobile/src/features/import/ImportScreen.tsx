// /import: bring a Splitwise group over, in the app. 1) how to get the .csv, 2) pick it, 3) check the preview
// against Splitwise's own totals, say who everyone is, import as a new group. Same API + core helpers as web.
import { formatMoney, groupNameFromFile, type ImportPick, initialPicks, longDate, picksProblem, toPeople } from "@repo/core";
import { useImportSplitwise, usePreviewSplitwise } from "@repo/api-client/react";
import * as DocumentPicker from "expo-document-picker";
import { router } from "expo-router";
import { useState } from "react";
import { MAX_CSV_CHARS } from "@repo/validator";
import { View } from "react-native";
import { errorMessage } from "@/features/format";
import { Button, Card, Header, Input, Screen, Segmented, Text, toast, useColors } from "@/ui";
import { ImportPeopleList } from "./ImportPeopleList";

const STEPS = {
  phone: [
    "The Splitwise app can't export, so open splitwise.com in Chrome and sign in.",
    "Switch to the desktop site: Chrome ⋮ → Desktop site.",
    "Open the group and tap Export as spreadsheet. The .csv lands in Downloads.",
    "Come back here and tap Choose file.",
  ],
  laptop: [
    "Open splitwise.com on your laptop and sign in.",
    "Open the group in the left sidebar and click Export as spreadsheet.",
    "Send the .csv to this phone (email, Drive, WhatsApp) and save it.",
    "Come back here and tap Choose file.",
  ],
};
const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? "" : "s"}`;

export function ImportScreen() {
  const c = useColors();
  const preview = usePreviewSplitwise();
  const run = useImportSplitwise();
  const [device, setDevice] = useState<keyof typeof STEPS>("phone");
  const [file, setFile] = useState<{ name: string; text: string } | null>(null);
  const [readErr, setReadErr] = useState<string | null>(null);
  const [reading, setReading] = useState(false);
  const [groupName, setGroupName] = useState("");
  const [picks, setPicks] = useState<ImportPick[]>([]);
  const p = preview.data;

  // Not mid-import (it would detach the running one) or mid-read; picker failures and huge files say so (hunt #72).
  const choose = async () => {
    if (reading || run.isPending) return;
    setReading(true);
    try {
      // ponytail: "*/*" because Android labels downloaded .csv files inconsistently; the server rejects non-CSV.
      const r = await DocumentPicker.getDocumentAsync({ type: "*/*", copyToCacheDirectory: true });
      const a = r.canceled ? null : r.assets[0];
      if (!a) return;
      setReadErr(null);
      if ((a.size ?? 0) > MAX_CSV_CHARS * 4) return setReadErr("This file is too large to import.");
      const text = await fetch(a.uri).then((x) => x.text()).catch(() => null);
      if (text === null) return setReadErr("Couldn't read that file. Try saving it again.");
      if (text.length > MAX_CSV_CHARS) return setReadErr("This file is too large to import.");
      load(a.name, text);
    } catch {
      setReadErr("Couldn't open the file picker. Try again.");
    } finally {
      setReading(false);
    }
  };
  const load = (name: string, text: string) => {
    setFile({ name, text });
    setGroupName(groupNameFromFile(name));
    run.reset();
    preview.mutate(text, { onSuccess: (res) => setPicks(initialPicks(res)) });
  };
  const problem = p ? picksProblem(picks) : null;
  const submit = () => file && run.mutate({ csv: file.text, groupName: groupName.trim(), people: toPeople(picks) }, {
    onSuccess: (r) => { toast(`Imported ${plural(r.expenses, "expense")} and ${plural(r.payments, "payment")}`); router.replace(`/groups/${r.groupId}`); },
  });

  return (
    <Screen testID="import-screen">
      <Header title="Import from Splitwise" testID="import-back" />
      <Text color="textMuted">Bring a group over with its full history. Balances arrive exactly as Splitwise shows them, and friends are invited by email.</Text>
      {!p ? (
        <>
          <Segmented testID="import-guide-device" value={device} onChange={setDevice}
            options={[{ value: "phone", label: "On this phone" }, { value: "laptop", label: "On a laptop" }]} />
          <Card style={{ padding: 16, gap: 14 }}>
            {STEPS[device].map((s, i) => (
              <View key={i} style={{ flexDirection: "row", gap: 12 }}>
                <View style={{ width: 24, height: 24, borderRadius: 12, backgroundColor: c.ink, alignItems: "center", justifyContent: "center" }}>
                  <Text variant="caption" style={{ color: c.onInk, fontWeight: "600" }}>{i + 1}</Text>
                </View>
                <Text style={{ flex: 1 }}>{s}</Text>
              </View>
            ))}
          </Card>
        </>
      ) : null}
      <Button testID="import-choose" label={file ? `Choose a different file` : "Choose file"} variant={p ? "secondary" : "primary"}
        loading={preview.isPending || reading} disabled={run.isPending} onPress={() => void choose()} />
      {file && !p && !preview.isPending ? <Text variant="caption" color="textMuted">{file.name}</Text> : null}
      {readErr ?? (preview.isPending ? null : errorMessage(preview.error)) ? (
        <Text testID="import-error" color="danger">{readErr ?? errorMessage(preview.error)}</Text>
      ) : null}

      {p ? (
        <>
          {p.alreadyImported ? (
            <Card style={{ padding: 16, backgroundColor: c.warningBg, borderWidth: 0 }}>
              <Text>You've already imported this file. <Text variant="bodyStrong" style={{ textDecorationLine: "underline" }}
                onPress={() => router.replace(`/groups/${p.alreadyImported}`)}>Open that group</Text></Text>
            </Card>
          ) : null}
          <Card testID="import-summary" style={{ padding: 16, gap: 6 }}>
            <Text><Text variant="bodyStrong">{plural(p.expenses, "expense")}</Text> and <Text variant="bodyStrong">{plural(p.payments, "payment")}</Text>
              {p.dates ? ` from ${longDate(p.dates.from)} to ${longDate(p.dates.to)}` : ""}.</Text>
            {p.totals.map((t) => (
              <Text key={t.currencyCode} variant="caption" color="textMuted">
                Splitwise totals ({t.currencyCode}): {p.people.map((x, i) => `${x.name} ${formatMoney(t.amounts[i]!, t.currencyCode, { signed: true })}`).join(" · ")}
              </Text>
            ))}
            <Text variant="bodyStrong" color={p.totalsMatch ? "owed" : "owe"}>
              {p.totalsMatch ? "✓ Balances will match Splitwise exactly." : "Some rows couldn't be read, so balances may differ from Splitwise."}
            </Text>
            {p.skipped.length ? <Text variant="caption" color="textMuted">Skipped {p.skipped.length} row(s): {p.skipped.slice(0, 5).map((s) => `line ${s.line} (${s.reason})`).join(", ")}</Text> : null}
          </Card>
          <Input testID="import-group-name" label="Group name" value={groupName} maxLength={100} onChangeText={setGroupName} />
          <Text variant="micro" color="textMuted">Who is everyone?</Text>
          <ImportPeopleList preview={p} picks={picks} onChange={setPicks} />
          {problem ?? errorMessage(run.error) ? <Text testID="import-submit-error" color="danger">{problem ?? errorMessage(run.error)}</Text> : null}
          <Button testID="import-submit" arrow label={`Import ${p.expenses + p.payments} items as a new group`} loading={run.isPending}
            disabled={!!problem || !groupName.trim() || !!p.alreadyImported} onPress={submit} />
        </>
      ) : null}
    </Screen>
  );
}
