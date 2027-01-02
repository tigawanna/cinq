import { useMutation, useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { ListNameDialog } from "@/components/watchlist/ListNameDialog";
import { myNameQuery, setNameMutation } from "@/data-access-layer/friends/queries";
import { t } from "@/locales/text";

/**
 * The name that friends see. Signing up doesn't insist on one, so `withName` first asks for it where others
 * are about to read it. Show `dialog` on the same screen.
 */
export function useMyName(me: string) {
  const { data: name } = useQuery(myNameQuery(me));
  const { mutateAsync: save } = useMutation(setNameMutation());
  const [asking, setAsking] = useState<{ next?: () => void } | null>(null);
  return {
    name,
    change: () => setAsking({}),
    withName: (next: () => void) => (name ? next() : setAsking({ next })),
    dialog: asking ? (
      <ListNameDialog
        title={t("friends.yourName")}
        hint={t("friends.yourNameHint")}
        submitLabel={t("common.save")}
        initialName={name ?? ""}
        missing={t("friends.fillInYourName")}
        failure={t("friends.couldntSaveName")}
        onSubmit={async (next) => {
          await save(next);
          asking.next?.();
        }}
        onDismiss={() => setAsking(null)}
      />
    ) : null,
  };
}
