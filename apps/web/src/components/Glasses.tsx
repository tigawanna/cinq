/** The app icon's 3D glasses. The same drawing as in the app: apps/mobile, shared/icons/Glasses.tsx. */
const FRAME = [
  "M387 339V384L349 406Q342 410 342 418V515H296V414Q296 390 319 377Z",
  "M637 339V384L675 406Q682 410 682 418V515H728V414Q728 390 705 377Z",
  "M296 531H728V685H606Q564 685 545 645L537 630H487L479 645Q460 685 418 685H296Z",
  "M364 562H410A42 42 0 0 1 452 604V607A42 42 0 0 1 410 649H364A42 42 0 0 1 322 607V604A42 42 0 0 1 364 562Z",
  "M616 562H662A42 42 0 0 1 704 604V607A42 42 0 0 1 662 649H616A42 42 0 0 1 574 607V604A42 42 0 0 1 616 562Z",
].join("");
const RED_LENS =
  "M364 577H410A27 27 0 0 1 437 604V606A27 27 0 0 1 410 633H364A27 27 0 0 1 337 606V604A27 27 0 0 1 364 577Z";

export function Glasses({ className }: { className?: string }) {
  return (
    <svg viewBox="296 339 432 346" className={className} fill="currentColor" aria-hidden="true">
      <path fillRule="evenodd" d={FRAME} />
      <path d={RED_LENS} />
    </svg>
  );
}

/**
 * Big glasses behind a section, as two prints that slide into one. The only thing on the page that moves by itself: text
 * and pictures of the app are readable right away. See `.backdrop` in styles.css.
 */
export function BackdropGlasses({ className = "" }: { className?: string }) {
  return (
    <div className={`backdrop ${className}`} aria-hidden="true">
      <Glasses />
      <Glasses />
    </div>
  );
}
