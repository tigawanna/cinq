async function sha256(text: string) {
  const bytes = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text));
  return Array.from(new Uint8Array(bytes), (byte) => byte.toString(16).padStart(2, "0")).join("");
}

/**
 * Adds an email address to the waitlist in Firestore. Plain REST: the Firebase SDK would be most of this site's
 * JavaScript, for one request. `firestore.rules` allows exactly this write and nothing else.
 */
export async function joinWaitlist(
  project: string,
  input: string,
  host = "https://firestore.googleapis.com",
) {
  const email = input.trim().toLowerCase();
  const documents = `projects/${project}/databases/(default)/documents`;
  const response = await fetch(`${host}/v1/${documents}:commit`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      writes: [
        {
          update: {
            name: `${documents}/waitlist/${await sha256(email)}`,
            fields: { email: { stringValue: email } },
          },
          updateTransforms: [{ fieldPath: "createdAt", setToServerValue: "REQUEST_TIME" }],
          currentDocument: { exists: false },
        },
      ],
    }),
  });
  // 409: already on the list. That is fine, and saying so would tell anyone who asks who is on it.
  if (response.ok || response.status === 409) return;
  throw new Error(`The waitlist answered ${response.status}`);
}
