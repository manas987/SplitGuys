import { amountText, amountTone } from "./amountFormat";
import { Text } from "./Text";
import type { TextStyle } from "react-native";
import type { TypeVariant } from "./theme";

type Props = { minor: bigint | string; currencyCode: string; variant?: TypeVariant; testID?: string; style?: TextStyle };

// Color = direction; pair with words ("you owe") at the call site, never color alone.
export function Amount({ minor, currencyCode, variant = "bodyStrong", testID, style }: Props) {
  return (
    <Text testID={testID} variant={variant} color={amountTone(minor)} style={[{ fontVariant: ["tabular-nums"] }, style]}>
      {amountText(minor, currencyCode)}
    </Text>
  );
}
