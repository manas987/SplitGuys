import * as ImagePicker from "expo-image-picker";

export type PickedReceipt = { uri: string; name: string; type: string };

// Library picker; the server checks magic bytes (jpeg/png/webp) and the 5 MB cap.
export async function pickReceipt(): Promise<PickedReceipt | null> {
  const r = await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], quality: 0.7 });
  const a = r.canceled ? null : r.assets[0];
  if (!a) return null;
  const type = a.mimeType ?? "image/jpeg";
  return { uri: a.uri, name: a.fileName ?? `receipt.${type.split("/")[1] ?? "jpg"}`, type };
}
