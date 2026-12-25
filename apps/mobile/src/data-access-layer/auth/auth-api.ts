import {
  createUserWithEmailAndPassword,
  deleteUser,
  EmailAuthProvider,
  getIdToken,
  reauthenticateWithCredential,
  signInWithEmailAndPassword,
  signOut,
  updateProfile,
} from "@react-native-firebase/auth";
import { getCurrentUser, getFirebaseAuth } from "@/lib/react-native-firebase/auth";

export class AuthUnavailableError extends Error {
  constructor() {
    super("Sign in is not available in this build (Firebase is not configured).");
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
  if (input.displayName?.trim()) {
    await updateProfile(credential.user, { displayName: input.displayName.trim() });
  }
  return credential.user;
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

/**
 * The token for Jazz. Unlike `getAuthToken` it throws when there is a user but no token, for
 * example offline: "nobody" would make Jazz sign them out.
 */
export async function getAccountToken(): Promise<string | null> {
  const user = getCurrentUser();
  return user ? getIdToken(user) : null;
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
      return "That email address doesn't look right.";
    case "auth/user-disabled":
      return "This account has been disabled.";
    case "auth/user-not-found":
    case "auth/wrong-password":
    case "auth/invalid-credential":
      return "Wrong email or password.";
    case "auth/email-already-in-use":
      return "An account with this email already exists.";
    case "auth/weak-password":
      return "Pick a stronger password (at least 6 characters).";
    case "auth/too-many-requests":
      return "Too many attempts. Wait a moment and try again.";
    case "auth/network-request-failed":
      return "Network error. Check your connection.";
    default:
      return error instanceof Error ? error.message : "Something went wrong.";
  }
}
