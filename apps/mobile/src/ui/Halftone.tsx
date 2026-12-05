import { useState } from "react";
import { View } from "react-native";
import Svg, { Path } from "react-native-svg";
import { halftonePath } from "./halftonePath";
import { useColors } from "./theme";

// Engraved/halftone landscape (design-system §F). Ink dots on whatever background sits behind it.
export function Halftone({ height, opacity = 0.85, color }: { height: number; opacity?: number; color?: string }) {
  const c = useColors();
  const [w, setW] = useState(0);
  return (
    <View style={{ height, alignSelf: "stretch" }} onLayout={(e) => setW(Math.round(e.nativeEvent.layout.width))} pointerEvents="none">
      {w ? (
        <Svg width={w} height={height}>
          <Path d={halftonePath(w, height)} fill={color ?? c.text} opacity={opacity} />
        </Svg>
      ) : null}
    </View>
  );
}
