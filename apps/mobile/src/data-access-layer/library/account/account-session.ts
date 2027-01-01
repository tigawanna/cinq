import { apiDelete } from "@/data-access-layer/api/client";
import { confirmPassword, deleteCurrentUser } from "@/data-access-layer/auth/auth-api";

/**
 * Accounts are off in every build (`hasAccounts`). Our server can keep the lists of
 * an account, and nothing sends them yet: step 2 in `DATA-MODEL.md`. Until then the lists on the phone
 * stay as they are when someone signs in or out.
 */

/** Deletes the account, here and on the server. */
export async function deleteAccount(password: string) {
  await confirmPassword(password);
  await apiDelete("/v1/account");
  await deleteCurrentUser();
}
