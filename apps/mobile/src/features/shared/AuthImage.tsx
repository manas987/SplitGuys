import { useApi } from "@repo/api-client/react";
import { Image, type ImageStyle } from "expo-image";
import { useEffect, useState } from "react";
import type { StyleProp } from "react-native";
import { receiptHeaders } from "@/state/api";

// API images (receipts, group covers) are auth-gated, so the bearer header rides along with the request.
export function AuthImage({ url, style, testID, label }: { url: string; style: StyleProp<ImageStyle>; testID?: string; label?: string }) {
  const api = useApi();
  const [headers, setHeaders] = useState<Record<string, string> | undefined>();
  useEffect(() => void receiptHeaders().then(setHeaders), []);
  if (!headers) return null;
  return <Image testID={testID} source={{ uri: api.receipts.url(url), headers }} contentFit="cover" style={style}
    accessibilityLabel={label} accessibilityIgnoresInvertColors />;
}
