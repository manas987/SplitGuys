// How to bring Splitwise groups over. The import itself runs on the SplitGuys website (pick the
// exported .csv there); this screen explains getting the file and opens the importer.
import { useState } from "react";
import { Linking, View } from "react-native";
import { env } from "@/env";
import { Button, Card, Header, Screen, Segmented, Text, useColors } from "@/ui";

const STEPS = {
  phone: [
    "The Splitwise app can't export, so open splitwise.com in Chrome or Safari and sign in.",
    "Switch to the desktop site: Chrome ⋮ → Desktop site; Safari aA → Request Desktop Website.",
    "Open the group and tap Export as spreadsheet. The file is saved to Downloads (Files on iPhone).",
    "Tap Open the importer below, sign in, and choose that file.",
  ],
  laptop: [
    "Open splitwise.com on your laptop and sign in.",
    "In the left sidebar, open the group you want to bring over.",
    "Click Export as spreadsheet. A .csv file downloads.",
    "On the same laptop, open the SplitGuys website → Account → Import from Splitwise, and drop the file in.",
  ],
};

export function ImportGuideScreen() {
  const c = useColors();
  const [device, setDevice] = useState<keyof typeof STEPS>("phone");
  return (
    <Screen testID="import-guide-screen">
      <Header title="Import from Splitwise" testID="import-guide-back" />
      <Text color="textMuted">Bring your groups over with their full history. Balances arrive exactly as Splitwise shows them, and friends are invited by email.</Text>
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
      <Button testID="import-guide-open" label="Open the importer" onPress={() => void Linking.openURL(`${env.EXPO_PUBLIC_API_URL}/import`)} />
    </Screen>
  );
}
