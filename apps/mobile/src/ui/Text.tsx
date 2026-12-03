import { Text as RNText, type TextProps } from "react-native";
import { type Colors, type, type TypeVariant, useColors } from "./theme";

type Props = TextProps & { variant?: TypeVariant; color?: keyof Colors };

export function Text({ variant = "body", color = "text", style, ...rest }: Props) {
  const c = useColors();
  return <RNText {...rest} style={[type[variant], { color: c[color] }, style]} />;
}
