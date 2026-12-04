import { useApi } from "@repo/api-client/react";
import { Image } from "expo-image";
import { useEffect, useState } from "react";
import { receiptHeaders } from "@/state/api";
import { radius } from "@/ui";

// Receipts are auth-gated (spec §5), so the bearer header rides along with the image request.
export function ReceiptImage({ url }: { url: string }) {
  const api = useApi();
  const [headers, setHeaders] = useState<Record<string, string> | undefined>();
  useEffect(() => void receiptHeaders().then(setHeaders), []);
  if (!headers) return null;
  return (
    <Image testID="receipt-image" source={{ uri: api.receipts.url(url), headers }} contentFit="cover"
      style={{ width: "100%", height: 240, borderRadius: radius.md }} accessibilityLabel="Receipt" />
  );
}
