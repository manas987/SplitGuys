import { useApi } from "@repo/api-client/react";
import { Image, type ImageStyle } from "expo-image";
import { type ReactNode, useEffect, useState } from "react";
import { type StyleProp, View, type ViewStyle } from "react-native";
import { receiptHeaders } from "@/state/api";
import { useColors } from "@/ui";

// API images (receipts, group covers) are auth-gated, so the bearer header rides along with the request.
// Memory cache only: nothing of the account stays on disk after sign-out (hunt #78; signOut clears memory).
// `fallback`: shown when the image fails (deleted file, offline); the box keeps its size while headers load (hunt #98).
export function AuthImage({ url, style, testID, label, fit = "cover", fallback }: {
  url: string; style: StyleProp<ImageStyle>; testID?: string; label?: string; fit?: "cover" | "contain"; fallback?: ReactNode;
}) {
  const api = useApi();
  const c = useColors();
  const [headers, setHeaders] = useState<Record<string, string> | undefined>();
  const [failed, setFailed] = useState<string | null>(null);
  useEffect(() => void receiptHeaders().then(setHeaders), []);
  if (failed === url && fallback) return <>{fallback}</>;
  if (!headers) return <View style={[{ backgroundColor: c.bgSubtle }, style as StyleProp<ViewStyle>]} />;
  return <Image testID={testID} source={{ uri: api.receipts.url(url), headers }} contentFit={fit} cachePolicy="memory" transition={150}
    onError={() => setFailed(url)}
    style={[{ backgroundColor: c.bgSubtle }, style]} accessibilityLabel={label} accessibilityIgnoresInvertColors />;
}
