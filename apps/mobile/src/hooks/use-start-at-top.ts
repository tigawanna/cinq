import { useEffect, useRef } from "react";
import type { FlatList } from "react-native";

/**
 * For a list that keeps its old rows until the new ones are here: scrolls to the top when the
 * rows of another `key` come in. `isCurrent` says whether the rows belong to `key`.
 */
export function useStartAtTop<Row>(key: string, isCurrent: boolean) {
  const listRef = useRef<FlatList<Row>>(null);
  const shownKey = useRef(key);
  useEffect(() => {
    if (!isCurrent || shownKey.current === key) return;
    shownKey.current = key;
    listRef.current?.scrollToOffset({ offset: 0, animated: false });
  }, [key, isCurrent]);
  return listRef;
}
