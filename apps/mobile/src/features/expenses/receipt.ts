import { ImageManipulator, SaveFormat } from "expo-image-manipulator";
import * as ImagePicker from "expo-image-picker";
import { Alert, Linking } from "react-native";

export type PickedReceipt = { uri: string; name: string; type: string };

const MAX_SIDE = 2000;

/** Long side down to 2000 px, saved as JPEG: a full-size phone photo can be over the server's 4 MB cap. */
async function shrink(a: ImagePicker.ImagePickerAsset): Promise<PickedReceipt> {
  const ctx = ImageManipulator.manipulate(a.uri);
  if (Math.max(a.width, a.height) > MAX_SIDE) ctx.resize(a.width >= a.height ? { width: MAX_SIDE } : { height: MAX_SIDE });
  const out = await (await ctx.renderAsync()).saveAsync({ compress: 0.7, format: SaveFormat.JPEG });
  return { uri: out.uri, name: "receipt.jpg", type: "image/jpeg" };
}

// Camera or library, shrunk; the server checks magic bytes (jpeg/png/webp) and the 4 MB cap.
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
  return shrink(a).catch(() => { // couldn't re-encode: send the original and let the server judge it
    const type = a.mimeType ?? "image/jpeg";
    return { uri: a.uri, name: a.fileName ?? `receipt.${type.split("/")[1] ?? "jpg"}`, type };
  });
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
