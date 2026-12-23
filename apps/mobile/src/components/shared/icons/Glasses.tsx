import Svg, { Path } from "react-native-svg";

/**
 * The app icon's 3D glasses, traced in the icon's own units: 432 x 346, centred
 * on (512, 512).
 */
export const GLASSES = {
  width: 432,
  height: 346,
  center: 512,
  /** Everything except the clear lens, which is a hole (needs `fillRule="evenodd"`). */
  path: [
    // Arms
    "M387 339V384L349 406Q342 410 342 418V515H296V414Q296 390 319 377Z",
    "M637 339V384L675 406Q682 410 682 418V515H728V414Q728 390 705 377Z",
    // Front
    "M296 531H728V685H606Q564 685 545 645L537 630H487L479 645Q460 685 418 685H296Z",
    // Red lens: a ring cut out, then its centre filled again
    "M364 562H410A42 42 0 0 1 452 604V607A42 42 0 0 1 410 649H364A42 42 0 0 1 322 607V604A42 42 0 0 1 364 562Z",
    "M364 577H410A27 27 0 0 1 437 604V606A27 27 0 0 1 410 633H364A27 27 0 0 1 337 606V604A27 27 0 0 1 364 577Z",
    // Clear lens
    "M616 562H662A42 42 0 0 1 704 604V607A42 42 0 0 1 662 649H616A42 42 0 0 1 574 607V604A42 42 0 0 1 616 562Z",
  ].join(""),
  clearLens: {
    path: "M616 562H662A42 42 0 0 1 704 604V607A42 42 0 0 1 662 649H616A42 42 0 0 1 574 607V604A42 42 0 0 1 616 562Z",
    x: 639,
    y: 605.5,
    halfHeight: 43.5,
  },
} as const;

export function Glasses({ width, color }: { width: number; color: string }) {
  return (
    <Svg width={width} height={(width * GLASSES.height) / GLASSES.width} viewBox="296 339 432 346">
      <Path fill={color} fillRule="evenodd" d={GLASSES.path} />
    </Svg>
  );
}
