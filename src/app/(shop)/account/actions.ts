"use server";

// Signing in and out, creating an account (Better Auth, lib/auth.ts), and the
// account page's saves. nextCookies() lets auth.api set the session cookie here.
import { isAPIError } from "better-auth/api";
import { headers } from "next/headers";
import { redirect } from "next/navigation";
import { z } from "zod";
import { auth, getCurrentUser, PASSWORD_MAX, PASSWORD_MIN, safeNext } from "@/lib/auth";
import { addCat, catInput, updateUser, userPatch } from "@/server/users";

export type AuthFormState = {
  error?: string;
  fieldErrors?: Partial<Record<"name" | "email" | "password" | "catName", string>>;
  values?: { name?: string; email?: string; catName?: string }; // to refill the form, never the password
};

const text = (v: FormDataEntryValue | null) => (typeof v === "string" ? v : "");
const errorCode = (err: unknown) => (isAPIError(err) ? String((err.body as { code?: string } | undefined)?.code ?? "") : "");

export async function signInAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const email = text(formData.get("email")).trim();
  const password = text(formData.get("password"));
  if (!email || !password) return { error: "Enter your email and password.", values: { email } };
  try {
    await auth.api.signInEmail({ body: { email, password }, headers: await headers() });
  } catch (err) {
    if (!isAPIError(err)) throw err;
    const tooMany = err.status === "TOO_MANY_REQUESTS";
    return { error: tooMany ? "Too many tries. Wait a minute and try again." : "That email and password don't match.", values: { email } };
  }
  redirect(safeNext(formData.get("next")));
}

const signUpForm = z.object({
  name: z.string().trim().min(1, "Enter your name.").max(200),
  email: z.email("Enter a valid email address.").max(254),
  password: z.string().min(PASSWORD_MIN, `Use at least ${PASSWORD_MIN} characters.`).max(PASSWORD_MAX, `Keep it under ${PASSWORD_MAX} characters.`),
  catName: z.string().trim().max(100, "Keep your cat's name under 100 characters."),
});

export async function signUpAction(_prev: AuthFormState, formData: FormData): Promise<AuthFormState> {
  const values = {
    name: text(formData.get("name")).trim(),
    email: text(formData.get("email")).trim(),
    catName: text(formData.get("catName")).trim(),
  };
  const parsed = signUpForm.safeParse({ ...values, password: text(formData.get("password")) });
  if (!parsed.success) {
    const fieldErrors: AuthFormState["fieldErrors"] = {};
    for (const issue of parsed.error.issues) fieldErrors[issue.path[0] as keyof typeof fieldErrors] ??= issue.message;
    return { fieldErrors, values };
  }
  const { catName, ...account } = parsed.data;
  try {
    const { user } = await auth.api.signUpEmail({ body: account, headers: await headers() });
    if (catName) await addCat(Number(user.id), { name: catName });
  } catch (err) {
    const code = errorCode(err);
    if (code.startsWith("USER_ALREADY_EXISTS")) {
      return { fieldErrors: { email: "There's already an account with this email. Sign in instead." }, values };
    }
    if (code === "INVALID_EMAIL") return { fieldErrors: { email: "Enter a valid email address." }, values };
    if (code.startsWith("PASSWORD_TOO")) return { fieldErrors: { password: `Use ${PASSWORD_MIN} to ${PASSWORD_MAX} characters.` }, values };
    throw err;
  }
  redirect(safeNext(formData.get("next")));
}

export async function signOutAction() {
  await auth.api.signOut({ headers: await headers() });
  redirect("/");
}

// ---------- Account page ----------

export type SaveResult = { ok: true; id?: number } | { ok: false; error: string };

async function signedIn() {
  const user = await getCurrentUser();
  if (!user) redirect("/signin?next=/account");
  return user;
}

export async function addCatAction(name: string): Promise<SaveResult> {
  const user = await signedIn();
  const parsed = catInput.safeParse({ name });
  if (!parsed.success) return { ok: false, error: "Give your cat a name (up to 100 characters)." };
  const cat = await addCat(user.id, parsed.data);
  return { ok: true, id: cat.id };
}

export async function saveDetailsAction(details: { name: string; phone: string; address: string }): Promise<SaveResult> {
  const user = await signedIn();
  const parsed = userPatch.safeParse({
    name: details.name,
    phone: details.phone.trim() || null,
    address: details.address.trim() || null,
  });
  if (!parsed.success) return { ok: false, error: "Your name can't be empty." };
  await updateUser(user.id, parsed.data);
  return { ok: true };
}
