import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getIdToken,
  reauthenticateWithCredential,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "@react-native-firebase/auth";
import { getCurrentUser, getFirebaseAuth, type FirebaseUser } from "@/lib/react-native-firebase/auth";
import { t } from "@/locales/text";

export class AuthUnavailableError extends Error {
  constructor() {
    super(t("auth.unavailable"));
    this.name = "AuthUnavailableError";
  }
}

function requireAuth() {
  const auth = getFirebaseAuth();
  if (!auth) throw new AuthUnavailableError();
  return auth;
}

export async function signInWithEmail(email: string, password: string) {
  const credential = await signInWithEmailAndPassword(requireAuth(), email.trim(), password);
  return credential.user;
}

/** Our server reads the name from the token, and the old token still has the old one. */
async function saveName(user: FirebaseUser, name: string) {
  await updateProfile(user, { displayName: name.trim() });
  await getIdToken(user, true);
}

/** Null when they never gave one. */
export const getDisplayName = () => getCurrentUser()?.displayName?.trim() || null;

/** What friends see. */
export async function setDisplayName(name: string) {
  const user = getCurrentUser();
  if (!user) throw new AuthUnavailableError();
  await saveName(user, name);
}

export async function signUpWithEmail(input: {
  email: string;
  password: string;
  displayName?: string;
}) {
  const credential = await createUserWithEmailAndPassword(
    requireAuth(),
    input.email.trim(),
    input.password,
  );
  if (input.displayName?.trim()) await saveName(credential.user, input.displayName);
  return credential.user;
}

/** Firebase sends the email. It doesn't say whether there is such an account. */
export async function sendPasswordReset(email: string) {
  await sendPasswordResetEmail(requireAuth(), email.trim());
}

export async function signOutUser() {
  const auth = getFirebaseAuth();
  if (auth) await signOut(auth);
}

/**
 * The signed-in user's Firebase ID token, or null when signed out or when
 * Firebase is disabled for this build. `forceRefresh` skips Firebase's cached
 * token (used once after the API answers 401).
 */
export async function getAuthToken(forceRefresh = false): Promise<string | null> {
  const user = getCurrentUser();
  if (!user) return null;
  try {
    return await getIdToken(user, forceRefresh);
  } catch {
    return null;
  }
}

/** Firebase only deletes a user who signed in moments ago. */
export async function confirmPassword(password: string) {
  const user = getCurrentUser();
  if (!user?.email) throw new AuthUnavailableError();
  await reauthenticateWithCredential(user, EmailAuthProvider.credential(user.email, password));
}

export async function deleteCurrentUser() {
  const user = getCurrentUser();
  if (user) await deleteUser(user);
}

/** Turns Firebase auth error codes into short, user-facing messages. */
export function describeAuthError(error: unknown): string {
  if (error instanceof AuthUnavailableError) return error.message;
  const code = (error as { code?: string } | null)?.code ?? "";
  switch (code) {
    case "auth/invalid-email":
      return t("auth.invalidEmail");
    case "auth/user-disabled":
      return t("auth.thisAccountHasBeenDisabled");
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return t("auth.wrongEmailOrPassword");
    case "auth/email-already-in-use":
      return t("auth.emailTaken");
    case "auth/weak-password":
      return t("auth.weakPassword");
    case "auth/too-many-requests":
      return t("auth.tooManyAttempts");
    case "auth/network-request-failed":
      return t("auth.networkErrorCheckYourConnection");
    default:
      return error instanceof Error ? error.message : t("auth.somethingWentWrong");
  }
}
