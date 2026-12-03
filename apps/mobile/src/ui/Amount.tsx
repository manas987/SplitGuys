import { amountText, amountTone } from "./amountFormat";
import { Text } from "./Text";
import type { TypeVariant } from "./theme";

type Props = { minor: bigint | string; currencyCode: string; variant?: TypeVariant; testID?: string };

// Color = direction; pair with words ("you owe") at the call site, never color alone.
export function Amount({ minor, currencyCode, variant = "bodyStrong", testID }: Props) {
  return (
    <Text testID={testID} variant={variant} color={amountTone(minor)} style={{ fontVariant: ["tabular-nums"] }}>
      {amountText(minor, currencyCode)}
    </Text>
  );
}
