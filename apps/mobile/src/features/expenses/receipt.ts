import * as ImagePicker from "expo-image-picker";
import { Alert, Linking } from "react-native";

export type PickedReceipt = { uri: string; name: string; type: string };

// Camera or library; the server checks magic bytes (jpeg/png/webp) and the 5 MB cap.
async function launch(camera: boolean): Promise<PickedReceipt | null> {
  if (camera && !(await ImagePicker.requestCameraPermissionsAsync()).granted) {
    Alert.alert("Camera access is off", "Turn on camera access for SplitGuys in Settings to take a photo.", [
      { text: "Not now", style: "cancel" },
      { text: "Open settings", onPress: () => void Linking.openSettings() },
    ]);
    return null;
  }
  const opts = { mediaTypes: ["images"] as ImagePicker.MediaType[], quality: 0.7 };
  const r = camera ? await ImagePicker.launchCameraAsync(opts) : await ImagePicker.launchImageLibraryAsync(opts);
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  const type = a.mimeType ?? "image/jpeg";
  return { uri: a.uri, name: a.fileName ?? `receipt.${type.split("/")[1] ?? "jpg"}`, type };
}

/** Camera or library sheet; also used for group cover photos (title "Cover photo"). */
export function pickReceipt(title = "Add receipt"): Promise<PickedReceipt | null> {
  return new Promise((resolve) =>
    Alert.alert(title, undefined, [
      { text: "Take photo", onPress: () => void launch(true).then(resolve, () => resolve(null)) },
      { text: "Choose from library", onPress: () => void launch(false).then(resolve, () => resolve(null)) },
      { text: "Cancel", style: "cancel", onPress: () => resolve(null) },
    ], { cancelable: true, onDismiss: () => resolve(null) }),
  );
}
