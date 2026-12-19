import { createClient } from "https://esm.sh/@supabase/supabase-js@2";

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

async function sha256(value: string) {
  const bytes = new TextEncoder().encode(value);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return [...new Uint8Array(digest)].map(x => x.toString(16).padStart(2, "0")).join("");
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  const json = (body: unknown, status = 200) =>
    new Response(JSON.stringify(body), { status, headers: { ...cors, "Content-Type": "application/json" } });
  if (req.method !== "POST") return json({ error: "method_not_allowed" }, 405);

  const authHeader = req.headers.get("Authorization") || "";
  const token = authHeader.startsWith("Bearer ") ? authHeader.slice(7) : "";
  if (!token) return json({ error: "authentication_required" }, 401);

  const url = Deno.env.get("SUPABASE_URL")!;
  const anonKey = Deno.env.get("SUPABASE_ANON_KEY")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const authClient = createClient(url, anonKey, { auth: { persistSession: false } });
  const { data: { user }, error: authError } = await authClient.auth.getUser(token);
  if (authError || !user) return json({ error: "invalid_session" }, 401);

  let body: { deviceId?: string };
  try { body = await req.json(); } catch { return json({ error: "invalid_json" }, 400); }
  const deviceId = String(body.deviceId || "").trim();
  if (deviceId.length < 8 || deviceId.length > 256) return json({ error: "invalid_device_id" }, 400);

  // Hash the device identifier before storage. Android ID is a scoped, resettable identifier,
  // not an immutable hardware serial; this is abuse resistance, not an absolute device lock.
  const deviceHash = await sha256(deviceId);
  const admin = createClient(url, serviceKey, { auth: { persistSession: false } });

  const { data: existingUser, error: userLookupError } = await admin.from("hasebni_trial_claims")
    .select("expires_at").eq("user_id", user.id).maybeSingle();
  if (userLookupError) {
    console.error("trial account lookup failed", userLookupError);
    return json({ error: "trial_service_unavailable" }, 503);
  }
  if (existingUser) return json({ eligible: false, reason: "account_already_claimed", expiresAt: existingUser.expires_at });

  const { data: existingDevice, error: deviceLookupError } = await admin.from("hasebni_trial_claims")
    .select("expires_at").eq("device_hash", deviceHash).maybeSingle();
  if (deviceLookupError) {
    console.error("trial device lookup failed", deviceLookupError);
    return json({ error: "trial_service_unavailable" }, 503);
  }
  if (existingDevice) return json({ eligible: false, reason: "device_already_claimed", expiresAt: existingDevice.expires_at });

  const now = new Date();
  const expires = new Date(now);
  expires.setMonth(expires.getMonth() + 6);
  const { error: insertError } = await admin.from("hasebni_trial_claims").insert({
    user_id: user.id,
    device_hash: deviceHash,
    email_at_claim: user.email ?? null,
    started_at: now.toISOString(),
    expires_at: expires.toISOString(),
  });
  if (insertError) {
    // Unique constraints also resolve simultaneous claims safely.
    if (insertError.code === "23505") return json({ eligible: false, reason: "already_claimed" });
    console.error("trial claim insert failed", insertError);
    return json({ error: "trial_service_unavailable" }, 503);
  }

  const { error: linkError } = await admin.from("hasebni_device_links").upsert({
    user_id: user.id, device_hash: deviceHash, last_seen_at: now.toISOString()
  }, { onConflict: "device_hash" });
  if (linkError) {
    console.error("trial device link failed", linkError);
    // The claim is already committed; return its authoritative result rather than
    // inviting a retry that could look like a second claim.
  }

  return json({ eligible: true, startedAt: now.toISOString(), expiresAt: expires.toISOString() });
});
