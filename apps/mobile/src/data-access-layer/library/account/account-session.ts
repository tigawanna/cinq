import { apiDelete, apiPut } from "@/data-access-layer/api/client";
import { confirmPassword, deleteCurrentUser, signOutUser } from "@/data-access-layer/auth/auth-api";
import { clearAccountProblem, forgetAccount } from "@/store/account-store";

/**
 * An account only has a copy of the lists. Everything on the phone works without it, so signing out or deleting the
 * account leaves the phone as it is. It only stops syncing.
 */
export async function signOut() {
  await signOutUser();
  clearAccountProblem();
}

/** Makes sure that our server knows this account, by the name it has now. Lists of another account need that first. */
export const prepareAccount = () => apiPut<void>("/v1/account");

/** Deletes the account and what it has, on the server. Trying again after it failed halfway is fine. */
export async function deleteAccount(password: string) {
  await confirmPassword(password);
  await apiDelete("/v1/account");
  await deleteCurrentUser();
  forgetAccount();
}
