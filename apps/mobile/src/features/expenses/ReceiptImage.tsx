import X from "lucide-react-native/icons/x";
import { useState } from "react";
import { Modal, Pressable, View } from "react-native";
import { AuthImage } from "@/features/shared/AuthImage";
import { IconButton, radius } from "@/ui";

/** The whole receipt (not a cropped strip); tap for full screen (hunt #78). */
export function ReceiptImage({ url }: { url: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Pressable testID="receipt-open" accessibilityRole="imagebutton" accessibilityLabel="Open receipt full size" onPress={() => setOpen(true)}>
        <AuthImage testID="receipt-image" url={url} label="Receipt" fit="contain" style={{ width: "100%", height: 240, borderRadius: radius.md }} />
      </Pressable>
      <Modal visible={open} onRequestClose={() => setOpen(false)} animationType="fade" statusBarTranslucent>
        <View style={{ flex: 1, backgroundColor: "#000" }}>
          <AuthImage testID="receipt-full" url={url} label="Receipt" fit="contain" style={{ flex: 1, backgroundColor: "#000" }} />
          <View style={{ position: "absolute", top: 48, right: 16 }}>
            <IconButton testID="receipt-close" label="Close" onPress={() => setOpen(false)}><X color="#fff" size={24} /></IconButton>
          </View>
        </View>
      </Modal>
    </>
  );
}
