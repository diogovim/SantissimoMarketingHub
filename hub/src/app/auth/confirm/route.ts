import { NextResponse } from "next/server";
import { supabaseServer } from "@/lib/supabase/server";
import { isConfigured, siteUrl } from "@/lib/env";

/** Target of the invite and password-recovery e-mails (see docs/SUPABASE.md for the templates). */
export async function GET(req: Request) {
  const params = new URL(req.url).searchParams;
  const token_hash = params.get("token_hash"), type = params.get("type");
  if (isConfigured() && token_hash && (type === "invite" || type === "recovery")) {
    const { error } = await (await supabaseServer()).auth.verifyOtp({ token_hash, type });
    if (!error) return NextResponse.redirect(new URL("/admin/definir-senha", siteUrl()));
  }
  return NextResponse.redirect(new URL("/admin/login?erro=link", siteUrl()));
}
