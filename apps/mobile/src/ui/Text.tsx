import { Text as RNText, type TextProps } from "react-native";
import { type Colors, fonts, type, type TypeVariant, useColors } from "./theme";

type Props = TextProps & { variant?: TypeVariant; color?: keyof Colors };

export function Text({ variant = "body", color = "text", style, children, ...rest }: Props) {
  const c = useColors();
  // Hero amounts stay on one line and shrink to fit rather than wrap mid-number.
  const fit = variant === "money" ? { numberOfLines: 1, adjustsFontSizeToFit: true } : null;
  return <RNText {...fit} {...rest} style={[type[variant], { color: c[color] }, style]}>{variant === "money" ? dotSafe(children) : children}</RNText>;
}

// Doto draws "." and "," as dot crosses that read like "+": set just those in the heading face.
function dotSafe(children: Props["children"]) {
  const s = typeof children === "string" ? children
    : Array.isArray(children) && children.every((x) => typeof x === "string") ? children.join("") : null;
  if (s === null) return children;
  return s.split(/([.,])/).map((p, i) => (p === "." || p === "," ? <RNText key={i} style={{ fontFamily: fonts.display }}>{p}</RNText> : p));
}
