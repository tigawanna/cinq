import { apiDelete } from "@/data-access-layer/api/client";
import { confirmPassword, deleteCurrentUser, signOutUser } from "@/data-access-layer/auth/auth-api";
import { useOwnSettings } from "@/store/own-settings-store";
import { openAccountSession, openPhoneSession, startSession, switchSession, whenReady, type Session } from "../jazz";
import { shareSettings } from "../settings/settings-rows";
import { clearPhone, moveIntoAccount } from "./move";

/** Something to show to the user as it is. */
export class AccountError extends Error {}

/** Opens the account of whoever is signed in to Firebase. */
async function openAccount() {
  const session = openAccountSession();
  try {
    // Signed out until the server has answered, on a phone that doesn't know this person yet.
    const library = await whenReady(session).catch(async () => {
      await session.refresh();
      return whenReady(session);
    });
    return { session, library };
  } catch (error) {
    await session.close();
    throw error;
  }
}

/** After signing in to Firebase: adds what is on the phone to the account, and shows the account. */
export async function joinAccount() {
  const phone = await startSession();
  let account: Session | undefined;
  try {
    const opened = await openAccount();
    account = opened.session;
    await moveIntoAccount(await whenReady(phone), opened.library);
  } catch (error) {
    console.warn("[account] couldn't join", error);
    await account?.close();
    await signOutUser();
    throw new AccountError("Couldn't reach your Cinq account, so nothing changed. Check your connection and try again.");
  }
  switchSession(account, true);
  try {
    await clearPhone(await whenReady(phone));
    await phone.close();
  } catch (error) {
    // Everything is in the account. The old copy shows up after signing out, and that is all.
    console.warn("[account] couldn't clear the phone", error);
  }
}

/** Shows the phone's own, empty lists, and removes the ones of the account from this phone. */
async function showPhone(account: Session) {
  const { db } = account;
  useOwnSettings.getState().setPhone(null);
  switchSession(openPhoneSession(), false);
  try {
    await db.deleteClientStorage();
    await account.signOut();
  } catch (error) {
    console.warn("[account] couldn't clean up", error);
  } finally {
    await account.close();
    await signOutUser();
  }
}

export async function leaveAccount() {
  const account = await startSession();
  const library = await whenReady(account);
  try {
    await library.db.waitForSync({ timeoutMs: 10_000 });
    // Settings that only this phone had go with it.
    await shareSettings({ db: library });
    await library.db.waitForSync({ timeoutMs: 10_000 });
  } catch {
    throw new AccountError("Some changes aren't in your account yet. Connect to the internet, then sign out.");
  }
  await showPhone(account);
}

/** After the server signed this person out, for example because the account was deleted elsewhere. */
export async function forgetAccount() {
  switchSession(openPhoneSession(), false);
  useOwnSettings.getState().setPhone(null);
  await signOutUser();
}

/** Deletes the account and everything in it, here and on the server. */
export async function deleteAccount(password: string) {
  await confirmPassword(password);
  const account = await startSession();
  const { db } = await whenReady(account);
  // So that nothing is sent again after it was deleted.
  await db.disconnect();
  try {
    await apiDelete("/v1/account");
    await deleteCurrentUser();
  } catch (error) {
    await db.reconnect();
    throw error;
  }
  await showPhone(account);
}
