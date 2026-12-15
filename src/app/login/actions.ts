"use server";
import { headers } from "next/headers";
import { createClient } from "@/lib/supabase/server";

export type AuthResult = { ok: true; next?: string } | { ok: false; error: string };

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** ログイン後に戻る先。外部URLには戻さない */
function safeNext(next: string | null | undefined) {
  return next && next.startsWith("/") && !next.startsWith("//") ? next : "/";
}

async function origin() {
  const h = await headers();
  const host = h.get("x-forwarded-host") ?? h.get("host") ?? "127.0.0.1:3000";
  const proto = h.get("x-forwarded-proto") ?? (host.startsWith("127.0.0.1") || host.startsWith("localhost") ? "http" : "https");
  return `${proto}://${host}`;
}

function jaError(msg: string): string {
  // 原因を Vercel のログで追えるように、元のメッセージを残す（パスワードなどは含まれない）
  console.error("[auth]", msg);
  if (/not authorized|error sending|sending (confirmation|magic link|recovery)|smtp/i.test(msg)) return "確認メールを送れませんでした。運営にお問い合わせください";
  if (/signups? not allowed|signup.*disabled/i.test(msg)) return "いまは新しいアカウントを作れません。運営にお問い合わせください";
  if (/invalid.*email|email.*invalid/i.test(msg)) return "このメールアドレスは使えません。別のアドレスでお試しください";
  if (/invalid login credentials/i.test(msg)) return "メールアドレスかパスワードがちがいます";
  if (/email not confirmed/i.test(msg)) return "メールアドレスの確認がまだです。届いたメールのリンクを開いてください";
  if (/already registered|already been registered/i.test(msg)) return "このメールアドレスはすでに登録されています。ログインしてください";
  if (/rate limit|security purposes|too many/i.test(msg)) return "短い時間に何度も送信されました。しばらくしてからお試しください";
  if (/password.*(6|characters|weak)/i.test(msg)) return "パスワードは8文字以上にしてください";
  if (/token has expired|invalid.*otp|otp.*invalid/i.test(msg)) return "コードがちがうか、有効期限が切れています。もう一度メールを送ってください";
  return "うまくいきませんでした。時間をおいてもう一度お試しください";
}

/** ログインした人の行き先：保護者→/app（または next）、まだ家族とつながっていない→/join、それ以外→/ */
async function destination(next?: string | null) {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  if (!user) return "/login";
  const [{ data: fam }, { data: staff }, { data: admin }] = await Promise.all([
    supabase.from("family_members").select("family_id").eq("user_id", user.id).limit(1),
    supabase.from("staff_accounts").select("id").eq("user_id", user.id).limit(1),
    supabase.from("app_admins").select("user_id").eq("user_id", user.id).limit(1),
  ]);
  if (admin?.length || staff?.length) return "/";
  if (!fam?.length) return "/join";
  const n = safeNext(next);
  return n.startsWith("/app") ? n : "/app";
}

/** メール＋パスワードでログイン */
export async function signInWithPassword(email: string, password: string, next?: string): Promise<AuthResult> {
  const e = email.trim().toLowerCase();
  if (!EMAIL_RE.test(e)) return { ok: false, error: "メールアドレスを正しく入力してください" };
  if (!password) return { ok: false, error: "パスワードを入力してください" };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithPassword({ email: e, password });
  if (error) return { ok: false, error: jaError(error.message) };
  return { ok: true, next: await destination(next) };
}

/** アカウントを作る（メール＋パスワード）。確認メールが必要な設定なら、メールのリンクから /auth/callback に戻る */
export async function signUp(email: string, password: string): Promise<AuthResult & { confirm?: boolean }> {
  const e = email.trim().toLowerCase();
  if (!EMAIL_RE.test(e)) return { ok: false, error: "メールアドレスを正しく入力してください" };
  if (password.length < 8) return { ok: false, error: "パスワードは8文字以上にしてください" };
  const supabase = await createClient();
  const { data, error } = await supabase.auth.signUp({ email: e, password, options: { emailRedirectTo: `${await origin()}/auth/callback?next=/join` } });
  if (error) return { ok: false, error: jaError(error.message) };
  // すでに登録済みのメールでは identities が空で返る
  if (data.user && !data.user.identities?.length) return { ok: false, error: "このメールアドレスはすでに登録されています。ログインしてください" };
  if (!data.session) return { ok: true, confirm: true };
  return { ok: true, next: "/join" };
}

/** メールにワンタイムのログインリンク（とコード）を送る。はじめての人はアカウントも作る */
export async function sendMagicLink(email: string, next?: string): Promise<AuthResult> {
  const e = email.trim().toLowerCase();
  if (!EMAIL_RE.test(e)) return { ok: false, error: "メールアドレスを正しく入力してください" };
  const supabase = await createClient();
  const { error } = await supabase.auth.signInWithOtp({
    email: e,
    options: { shouldCreateUser: true, emailRedirectTo: `${await origin()}/auth/callback?next=${encodeURIComponent(safeNext(next))}` },
  });
  if (error) return { ok: false, error: jaError(error.message) };
  return { ok: true };
}

/** メールに書かれた6桁のコードでログイン（リンクを別の端末で開いてしまうとき用） */
export async function verifyEmailCode(email: string, code: string, next?: string): Promise<AuthResult> {
  const e = email.trim().toLowerCase();
  const token = code.replace(/\s/g, "");
  if (!/^\d{6,10}$/.test(token)) return { ok: false, error: "メールに書かれた数字のコードを入力してください" };
  const supabase = await createClient();
  const { error } = await supabase.auth.verifyOtp({ email: e, token, type: "email" });
  if (error) return { ok: false, error: jaError(error.message) };
  return { ok: true, next: await destination(next) };
}

export async function signOut() {
  const supabase = await createClient();
  await supabase.auth.signOut();
}
