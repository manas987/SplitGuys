import { ActivityIndicator, View } from "react-native";
import { Button } from "./Button";
import { Text } from "./Text";
import { useColors } from "./theme";

export function Loading() {
  const c = useColors();
  return <View testID="loading" style={{ padding: 40, alignItems: "center" }}><ActivityIndicator color={c.textMuted} /></View>;
}

export function ErrorState({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View testID="error-state" style={{ padding: 24, gap: 12, alignItems: "center" }}>
      <Text color="danger" style={{ textAlign: "center" }}>{message}</Text>
      {onRetry ? <Button testID="error-retry" label="Try again" variant="secondary" onPress={onRetry} /> : null}
    </View>
  );
}

export function Empty({ text, testID = "empty" }: { text: string; testID?: string }) {
  return <Text testID={testID} color="textMuted" style={{ textAlign: "center", padding: 24 }}>{text}</Text>;
}
