import { Snackbar } from "react-native-paper";
import { t } from "@/locales/text";

export interface Undoable {
  label: string;
  undo: () => void;
}

/** After a tap that makes a row move or disappear: a wrong tap needs a way back. */
export function UndoBar({ last, bottom, onDismiss }: { last: Undoable | null; bottom: number; onDismiss: () => void }) {
  return (
    <Snackbar
      visible={last !== null}
      onDismiss={onDismiss}
      duration={5000}
      action={{ label: t("app.undo"), onPress: () => last?.undo() }}
      wrapperStyle={{ bottom }}
    >
      {last?.label ?? ""}
    </Snackbar>
  );
}
