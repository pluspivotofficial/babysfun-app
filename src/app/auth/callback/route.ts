import { NextResponse, type NextRequest } from "next/server";
import type { EmailOtpType } from "@supabase/supabase-js";
import { createClient } from "@/lib/supabase/server";

// メールのリンク（マジックリンク・アカウント確認）から戻ってくるところ。
// PKCE の ?code= と、メールテンプレートで token_hash を使うときの ?token_hash=&type= の両方に対応する。
export async function GET(request: NextRequest) {
  const url = request.nextUrl;
  const nextParam = url.searchParams.get("next");
  const next = nextParam && nextParam.startsWith("/") && !nextParam.startsWith("//") ? nextParam : "/";
  const code = url.searchParams.get("code");
  const tokenHash = url.searchParams.get("token_hash");
  const type = url.searchParams.get("type") as EmailOtpType | null;
  const supabase = await createClient();

  let ok = false;
  if (code) {
    const { error } = await supabase.auth.exchangeCodeForSession(code);
    ok = !error;
  } else if (tokenHash && type) {
    const { error } = await supabase.auth.verifyOtp({ token_hash: tokenHash, type });
    ok = !error;
  }
  if (!ok) return NextResponse.redirect(new URL("/login?error=link", url.origin));
  // 家族とまだつながっていなければ招待コードの入力へ
  const { data: { user } } = await supabase.auth.getUser();
  const { data: fam } = user ? await supabase.from("family_members").select("family_id").eq("user_id", user.id).limit(1) : { data: null };
  const dest = new URL(fam?.length ? (next.startsWith("/app") ? next : "/app") : next === "/" || next.startsWith("/app") ? "/join" : next, url.origin);
  return NextResponse.redirect(dest);
}
