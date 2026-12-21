import { AuthImage } from "@/features/shared/AuthImage";
import { radius } from "@/ui";

export function ReceiptImage({ url }: { url: string }) {
  return <AuthImage testID="receipt-image" url={url} label="Receipt" style={{ width: "100%", height: 240, borderRadius: radius.md }} />;
}
