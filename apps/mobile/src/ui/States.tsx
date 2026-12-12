import { View } from "react-native";
import { Button } from "./Button";
import { Text } from "./Text";
import { radius, useColors } from "./theme";

// Skeleton rows instead of a lone spinner.
export function Loading({ rows = 3 }: { rows?: number }) {
  const c = useColors();
  return (
    <View testID="loading" accessibilityLabel="Loading" style={{ paddingVertical: 8, gap: 4 }}>
      {Array.from({ length: rows }, (_, i) => (
        <View key={i} style={{ flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, height: 64, opacity: 1 - i * 0.25 }}>
          <View style={{ width: 40, height: 40, borderRadius: radius.full, backgroundColor: c.bgSubtle }} />
          <View style={{ flex: 1, gap: 8 }}>
            <View style={{ width: "60%", height: 12, borderRadius: 6, backgroundColor: c.bgSubtle }} />
            <View style={{ width: "35%", height: 10, borderRadius: 5, backgroundColor: c.bgSubtle }} />
          </View>
        </View>
      ))}
    </View>
  );
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View testID="error-state" style={{ padding: 24, gap: 12, alignItems: "center" }}>
      <Text color="danger" style={{ textAlign: "center" }}>{message}</Text>
      {onRetry ? <Button testID="error-retry" label="Try again" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

type Action = { label: string; onPress: () => void; testID: string };

// One empty-state treatment everywhere: title, muted body, one pill (+ an optional quieter second action).
export function Empty({ text, title, action, secondary, testID = "empty" }: { text: string; title?: string; action?: Action; secondary?: Action; testID?: string }) {
  return (
    <View testID={testID} style={{ padding: 24, gap: 10, alignItems: "center" }}>
      {title ? <Text variant="title1" style={{ textAlign: "center" }}>{title}</Text> : null}
      <Text color="textMuted" style={{ textAlign: "center" }}>{text}</Text>
      {action ? <View style={{ marginTop: 6 }}><Button testID={action.testID} label={action.label} onPress={action.onPress} /></View> : null}
      {secondary ? <Button testID={secondary.testID} label={secondary.label} variant="ghost" onPress={secondary.onPress} /> : null}
    </View>
  );
}
