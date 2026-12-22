import type { ReactNode } from "react";
import { KeyboardAvoidingView, Modal, Pressable, ScrollView, StyleSheet, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Button } from "./Button";
import { Text } from "./Text";
import { radius, space, useColors } from "./theme";

// ponytail: RN Modal bottom sheet, no detents/drag; swap for @gorhom/bottom-sheet if gestures are wanted.
// done={false} for single-select sheets: they close on tap, so Done is noise.
export function Sheet({ visible, title, onClose, children, footer, testID, done = true }: {
  visible: boolean; title: string; onClose: () => void; children: ReactNode; footer?: ReactNode; testID: string; done?: boolean;
}) {
  const c = useColors();
  const insets = useSafeAreaInsets();
  // Edge-to-edge on purpose (same on every Android), then pad past the system nav bar / home indicator.
  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose} statusBarTranslucent navigationBarTranslucent>
      <KeyboardAvoidingView behavior="padding" style={[styles.backdrop, { backgroundColor: c.scrim }]}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Close" />
        <View testID={testID} style={[styles.sheet, { backgroundColor: c.surfaceRaised, borderWidth: 1, borderColor: c.border, paddingBottom: space.xl + insets.bottom }]}>
          <View style={[styles.grabber, { backgroundColor: c.borderStrong }]} />
          <Text variant="title3" style={{ textAlign: "center" }}>{title}</Text>
          <ScrollView contentContainerStyle={{ gap: space.md }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
          {footer}
          {done ? <Button testID={`${testID}-done`} label="Done" onPress={onClose} /> : null}
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, justifyContent: "flex-end" },
  sheet: { maxHeight: "85%", borderTopLeftRadius: radius.xl, borderTopRightRadius: radius.xl, padding: space.xl, gap: space.md },
  grabber: { alignSelf: "center", width: 36, height: 4, borderRadius: 2 },
});
