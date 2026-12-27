import { useEffect, useRef } from "react";

interface Scrollable {
  scrollToOffset: (to: { offset: number; animated: boolean }) => void;
}

/**
 * For a list that keeps its old rows until the new ones are here: scrolls to the top when the
 * rows of another `key` come in. `isCurrent` says whether the rows belong to `key`.
 */
export function useStartAtTop<List extends Scrollable>(key: string, isCurrent: boolean) {
  const listRef = useRef<List>(null);
  const shownKey = useRef(key);
  useEffect(() => {
    if (!isCurrent || shownKey.current === key) return;
    shownKey.current = key;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [key, isCurrent]);
  return listRef;
}
