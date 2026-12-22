import { useState } from "react";
import { Modal, Pressable, StyleSheet, View } from "react-native";
import { Button } from "./Button";
import { Text } from "./Text";
import { radius, space, useColors } from "./theme";

type Ask = { title: string; message?: string; confirmLabel: string; onConfirm: () => void };

// Small confirmation modal.
// testIDs: confirm-dialog, confirm-cancel, confirm-ok.
export function useConfirm(): [element: React.ReactElement, ask: (a: Ask) => void] {
  const c = useColors();
  const [a, setA] = useState<Ask | null>(null);
  const close = () => setA(null);
  const element = (
    <Modal visible={!!a} transparent animationType="fade" onRequestClose={close} statusBarTranslucent navigationBarTranslucent>
      <View style={[styles.backdrop, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={close} accessibilityLabel="Cancel" />
        <View testID="confirm-dialog" accessibilityRole="alert" style={[styles.card, { backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border }]}>
          <Text variant="title3">{a?.title}</Text>
          {a?.message ? <Text color="textMuted">{a.message}</Text> : null}
          <View style={styles.row}>
            <Button testID="confirm-cancel" label="Cancel" variant="ghost" size="sm" onPress={close} />
            <Button testID="confirm-ok" label={a?.confirmLabel ?? "OK"} variant="danger" size="sm" onPress={() => { const fn = a?.onConfirm; close(); fn?.(); }} />
          </View>
        </View>
      </View>
    </Modal>
  );
  return [element, setA];
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "center", padding: space.xxl },
  card: { borderRadius: radius.xl, padding: space.xl, gap: space.md, maxWidth: 400, width: "100%", alignSelf: "center" },
  row: { flexDirection: "row", justifyContent: "flex-end", gap: 8, marginTop: 4 },
});
