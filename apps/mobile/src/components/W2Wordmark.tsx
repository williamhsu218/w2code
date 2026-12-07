import type { ColorValue } from "react-native";
import Svg, { Path } from "react-native-svg";
import { withUniwind } from "uniwind";

const ThemedPath = withUniwind(Path);

export function W2Wordmark(props: {
  readonly height: number;
  readonly color?: ColorValue;
  readonly colorClassName?: string;
}) {
  const aspectRatio = 108 / 56;
  return (
    <Svg
      accessibilityLabel="W2 Code"
      height={props.height}
      width={props.height * aspectRatio}
      viewBox="10 36 108 56"
    >
      <ThemedPath
        d="M10 38H23L31 72L40 49H51L60 72L68 38H81L67 90H56L45.5 64L35 90H24ZM84 49C87 41 93 37 102 37C112 37 118 43 118 52C118 59 114 64 108 70L98 79H118V90H83V80L100 63C104 59 106 56 106 53C106 49 104 47 101 47C97 47 94 49 93 53Z"
        color={props.color}
        colorClassName={props.colorClassName}
        fill="currentColor"
      />
    </Svg>
  );
}
