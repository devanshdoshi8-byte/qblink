import { createClient } from "https://esm.sh/@supabase/supabase-js@2.49.1";
import { enforceSecurity } from "../_shared/security.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};

function jsonResp(status: number, body: Record<string, unknown>) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, "Content-Type": "application/json" },
  });
}

function normalizeIndianMobile(raw: string): { valid: boolean; clean: string; error?: string } {
  let digits = (raw || "").replace(/\D/g, "");
  if (digits.startsWith("91") && digits.length === 12) {
    digits = digits.slice(2);
  } else if (digits.startsWith("0") && digits.length === 11) {
    digits = digits.slice(1);
  }
  if (!/^[6-9]\d{9}$/.test(digits)) {
    return { valid: false, clean: digits, error: "Enter a valid 10-digit Indian mobile number." };
  }
  return { valid: true, clean: digits };
}

async function sha256Hex(input: string): Promise<string> {
  const bytes = new TextEncoder().encode(input);
  const digest = await crypto.subtle.digest("SHA-256", bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, "0"))
    .join("");
}

function timingSafeEqualStr(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i += 1) {
    diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  }
  return diff === 0;
}

function generateOtp6(): string {
  const arr = new Uint32Array(1);
  crypto.getRandomValues(arr);
  return String(100000 + (arr[0] % 900000));
}

Deno.serve(async (req) => {
  const sec = await enforceSecurity(req, corsHeaders, {
    bucket: "reset-password-sms",
    maxRequests: 10,
    windowMs: 60_000,
    burstMax: 5,
    burstWindowMs: 10_000,
  });
  if (req.method === "OPTIONS") {
    return new Response("ok", { headers: sec.headers });
  }
  if (sec.blocked) {
    return sec.blocked;
  }

  const supabaseUrl = Deno.env.get("SUPABASE_URL") ?? "";
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
  const fast2smsKey = Deno.env.get("FAST2SMS_API_KEY") ?? "";

  if (!supabaseUrl || !serviceKey) {
    return jsonResp(500, { success: false, error: "Server auth configuration missing." });
  }

  const admin = createClient(supabaseUrl, serviceKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });

  let payload: Record<string, unknown>;
  try {
    payload = JSON.parse(sec.rawBody);
  } catch {
    return jsonResp(400, { success: false, error: "Invalid JSON payload." });
  }

  const action = String(payload.action || "");
  const rawPhone = String(payload.phone || "");
  const norm = normalizeIndianMobile(rawPhone);
  if (!norm.valid) {
    return jsonResp(400, { success: false, error: norm.error });
  }
  const cleanPhone = norm.clean;

  if (action === "send") {
    if (!fast2smsKey) {
      return jsonResp(500, { success: false, error: "SMS gateway is not configured." });
    }

    const { data: userId, error: lookupErr } = await admin.rpc("find_auth_user_by_phone", {
      p_digits: cleanPhone,
    });
    if (lookupErr) {
      return jsonResp(500, { success: false, error: "Could not look up account." });
    }
    if (!userId) {
      // Return generic response to prevent phone-number enumeration
      return jsonResp(200, {
        success: true,
        message: "If an account exists with this mobile number, we've sent a 6-digit code.",
      });
    }

    // Rate limit: max 3 requests per 15 min & 30s cooldown
    const fifteenAgo = new Date(Date.now() - 15 * 60 * 1000).toISOString();
    const { data: recentRows } = await admin
      .from("sms_password_resets")
      .select("created_at")
      .eq("phone_digits", cleanPhone)
      .gte("created_at", fifteenAgo)
      .order("created_at", { ascending: false });

    if (recentRows && recentRows.length > 0) {
      const lastAgeMs = Date.now() - new Date(recentRows[0].created_at).getTime();
      if (lastAgeMs < 30_000) {
        return jsonResp(429, {
          success: false,
          error: "Please wait 30 seconds before requesting another code.",
        });
      }
      if (recentRows.length >= 3) {
        return jsonResp(429, {
          success: false,
          error: "Too many SMS reset requests. Please try again in 15 minutes.",
        });
      }
    }

    const otp = generateOtp6();
    const otpHash = await sha256Hex(`${cleanPhone}:${otp}`);
    const expiresAt = new Date(Date.now() + 10 * 60 * 1000).toISOString();

    const { error: insertErr } = await admin.from("sms_password_resets").insert({
      phone_digits: cleanPhone,
      user_id: userId,
      otp_hash: otpHash,
      expires_at: expiresAt,
    });

    if (insertErr) {
      return jsonResp(500, { success: false, error: "Failed to store reset code." });
    }

    const smsResp = await fetch("https://www.fast2sms.com/dev/bulkV2", {
      method: "POST",
      headers: {
        authorization: fast2smsKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        route: "q",
        message: `Your Qblink password reset code is ${otp}. Valid for 10 minutes. Do not share this code.`,
        language: "english",
        flash: 0,
        numbers: cleanPhone,
      }),
    });

    const smsJson = await smsResp.json().catch(() => null);
    if (!smsResp.ok || !smsJson?.return) {
      const msg = Array.isArray(smsJson?.message)
        ? smsJson.message.join(", ")
        : smsJson?.message || `Fast2SMS error (${smsResp.status})`;
      return jsonResp(502, { success: false, error: msg });
    }

    return jsonResp(200, {
      success: true,
      message: "If an account exists with this mobile number, we've sent a 6-digit code.",
    });
  }

  if (action === "verify_and_reset") {
    const otp = String(payload.otp || "").replace(/\D/g, "");
    const newPassword = String(payload.newPassword || "");

    if (otp.length !== 6) {
      return jsonResp(400, { success: false, error: "Enter the 6-digit SMS code." });
    }
    if (newPassword.length < 6) {
      return jsonResp(400, {
        success: false,
        error: "Password must be at least 6 characters.",
      });
    }

    const { data: row, error: fetchErr } = await admin
      .from("sms_password_resets")
      .select("id, user_id, otp_hash, attempts, expires_at")
      .eq("phone_digits", cleanPhone)
      .is("used_at", null)
      .order("created_at", { ascending: false })
      .limit(1)
      .maybeSingle();

    if (fetchErr || !row) {
      return jsonResp(400, {
        success: false,
        error: "No active reset code found. Request a new one.",
      });
    }

    if (new Date(row.expires_at).getTime() < Date.now()) {
      return jsonResp(400, {
        success: false,
        error: "This code has expired. Request a new one.",
      });
    }

    if (row.attempts >= 5) {
      return jsonResp(429, {
        success: false,
        error: "Too many wrong attempts. Request a new code.",
      });
    }

    const expectedHash = await sha256Hex(`${cleanPhone}:${otp}`);
    if (!timingSafeEqualStr(expectedHash, String(row.otp_hash || ""))) {
      await admin
        .from("sms_password_resets")
        .update({ attempts: row.attempts + 1 })
        .eq("id", row.id);
      return jsonResp(400, {
        success: false,
        error: "Invalid verification code. Please check and try again.",
      });
    }

    const { error: updErr } = await admin.auth.admin.updateUserById(row.user_id, {
      password: newPassword,
    });

    if (updErr) {
      return jsonResp(500, {
        success: false,
        error: updErr.message || "Could not update password.",
      });
    }

    await admin
      .from("sms_password_resets")
      .update({ used_at: new Date().toISOString() })
      .eq("id", row.id);

    return jsonResp(200, {
      success: true,
      message: "Password updated. Please sign in.",
    });
  }

  return jsonResp(400, { success: false, error: "Unsupported action." });
});
