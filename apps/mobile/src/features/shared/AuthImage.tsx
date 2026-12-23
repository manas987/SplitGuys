import { useApi } from "@repo/api-client/react";
import { Image, type ImageStyle } from "expo-image";
import { useEffect, useState } from "react";
import type { StyleProp } from "react-native";
import { receiptHeaders } from "@/state/api";
import { useColors } from "@/ui";

// API images (receipts, group covers) are auth-gated, so the bearer header rides along with the request.
// Memory cache only: nothing of the account stays on disk after sign-out (hunt #78; signOut clears memory).
export function AuthImage({ url, style, testID, label, fit = "cover" }: {
  url: string; style: StyleProp<ImageStyle>; testID?: string; label?: string; fit?: "cover" | "contain";
}) {
  const api = useApi();
  const c = useColors();
  const [headers, setHeaders] = useState<Record<string, string> | undefined>();
  useEffect(() => void receiptHeaders().then(setHeaders), []);
  if (!headers) return null;
  return <Image testID={testID} source={{ uri: api.receipts.url(url), headers }} contentFit={fit} cachePolicy="memory" transition={150}
    style={[{ backgroundColor: c.bgSubtle }, style]} accessibilityLabel={label} accessibilityIgnoresInvertColors />;
}
