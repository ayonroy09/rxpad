export async function ensureFreshSession() {
  return { access_token: "preview", refresh_token: "preview", email: "admin@rxpad.test" };
}

export async function ownerSignIn() {
  return ensureFreshSession();
}
