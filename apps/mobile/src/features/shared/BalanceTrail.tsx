import { nonZero } from "@repo/core";
import type { Money } from "@repo/api-client";
import { View } from "react-native";
import { balanceWords } from "@/features/format";
import { Amount, Text, useColors } from "@/ui";

// Every non-zero currency, right-aligned, word + color. Shared by Home and Friends so they agree.
export function BalanceTrail({ balances }: { balances: Money[] }) {
  const nz = nonZero(balances);
  if (!nz.length) return <Text variant="caption" color="settled">settled up</Text>;
  return (
    <View style={{ alignItems: "flex-end", flexShrink: 1, maxWidth: "55%" }}>{/* long amounts don't squeeze the name away (hunt #98) */}
      {nz.map((m) => (
        <Text key={m.currencyCode} variant="caption" color={BigInt(m.amountMinor) > 0n ? "owed" : "owe"}>{balanceWords(m)}</Text>
      ))}
    </View>
  );
}

// Balance as a tinted pill (detail heroes), one per currency.
export function BalancePill({ m, text, testID }: { m: Money; text: string; testID?: string }) {
  const c = useColors();
  const owed = BigInt(m.amountMinor) > 0n;
  return (
    <View testID={testID} style={{ backgroundColor: owed ? c.owedBg : c.oweBg, borderRadius: 999, paddingHorizontal: 12, paddingVertical: 4 }}>
      <Text variant="bodyStrong" color={owed ? "owed" : "owe"}>{text}</Text>
    </View>
  );
}

// Detail-screen hero: a small label ("you owe overall") over the amount in the dot-matrix money face.
export function BalanceHero({ m, label, testID, center }: { m: Money; label: string; testID?: string; center?: boolean }) {
  return (
    <View testID={testID} style={{ alignItems: center ? "center" : "flex-start" }}>
      <Text variant="bodyStrong" color={BigInt(m.amountMinor) > 0n ? "owed" : "owe"}>{label}</Text>
      <Amount minor={m.amountMinor} currencyCode={m.currencyCode} variant="money" />
    </View>
  );
}
