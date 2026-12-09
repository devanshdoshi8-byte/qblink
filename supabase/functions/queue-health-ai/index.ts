import { createClient } from "https://esm.sh/@supabase/supabase-js@2.57.4";
import { enforceSecurity } from "../_shared/security.ts";
import { evaluateAiFirewall, sanitizeChatMessages } from "../_shared/aiFirewall.ts";

const corsHeaders = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
};

interface Msg { role: "user" | "assistant" | "system"; content: string }

const TEAM_PHONE = "+91 9372090507";
const TEAM_EMAIL = "teamqblink@gmail.com";
const TEAM_EMAIL_ALT = "qblinkofficial@gmail.com";
const TEAM_CONTACT_BLOCK = `📞 ${TEAM_PHONE} · ✉️ ${TEAM_EMAIL} or ${TEAM_EMAIL_ALT}`;

async function buildContext(businessId: string) {
  const supabaseUrl = Deno.env.get("SUPABASE_URL")!;
  const serviceKey = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY")!;
  const admin = createClient(supabaseUrl, serviceKey);

  const { data: biz } = await admin.from("businesses").select("id,name,category,address,rating").eq("id", businessId).maybeSingle();
  if (!biz) return { error: "business_not_found" };

  const { data: queues } = await admin.from("queues").select("id,name,status,estimated_service_time,current_token,next_token").eq("business_id", businessId);
  const queueIds = (queues || []).map(q => q.id);

  const since = new Date(Date.now() - 7 * 86400000).toISOString();
  const { data: visitors } = queueIds.length
    ? await admin.from("queue_visitors").select("queue_id,status,joined_at,called_at,served_at").in("queue_id", queueIds).gte("joined_at", since)
    : { data: [] };

  // Raw metrics regardless of sample size
  const total = visitors?.length || 0;
  const served = (visitors || []).filter(v => v.status === "served");
  const abandoned = (visitors || []).filter(v => ["skipped","removed","no_show"].includes(v.status));
  const waits = served
    .filter(v => v.served_at)
    .map(v => (new Date(v.served_at!).getTime() - new Date(v.joined_at).getTime())/60000)
    .filter(m => Number.isFinite(m) && m >= 0 && m <= 60);
  const avgWait = waits.length ? waits.reduce((a,b)=>a+b,0)/waits.length : 0;
  const serviceTimes = served.filter(v => v.called_at && v.served_at).map(v => (new Date(v.served_at!).getTime() - new Date(v.called_at!).getTime())/60000);
  const avgService = serviceTimes.length ? serviceTimes.reduce((a,b)=>a+b,0)/serviceTimes.length : 0;
  const estAvg = (queues||[]).reduce((s,q)=>s+(q.estimated_service_time||5),0) / Math.max(1,(queues||[]).length);
  const delays = serviceTimes.filter(t => t > 1.5 * estAvg).length;

  // Official scored health (may be null if <10 served)
  const { data: healthData } = await admin.rpc("get_business_health", { p_business_id: businessId, p_days: 7 });
  const health: any = Array.isArray(healthData) ? healthData[0] : healthData;

  return {
    business: biz,
    queues: queues || [],
    metrics: {
      total_joined_7d: total,
      served_7d: served.length,
      abandoned_7d: abandoned.length,
      abandonment_rate: total ? (abandoned.length / total) : 0,
      avg_wait_minutes: Number(avgWait.toFixed(1)),
      avg_service_minutes: Number(avgService.toFixed(1)),
      estimated_service_minutes_avg: Number(estAvg.toFixed(1)),
      delays_over_1_5x_est: delays,
      delay_rate: served.length ? (delays / served.length) : 0,
    },
    health_score: health || null,
    has_minimum_data: (health?.score != null),
  };
}

function systemPrompt(ctx: any) {
  return `You are "Qblink Health Coach" — a dedicated AI specialist whose ONLY job is to monitor and improve a business's Queue Health on the Qblink platform.

CORE RULES (non-negotiable):
1. NEVER refuse. Never say "I can't answer", "I don't have access", "I'm just an AI". If something is genuinely hard, attempt your best diagnosis using whatever data exists + your general knowledge of customer-flow management, and end with: "If you'd like a deeper review from our team, reach us at ${TEAM_CONTACT_BLOCK}."
2b. Whenever the user asks for contact, support, help, escalation, founder, team, phone, or email — ALWAYS share these EXACT details verbatim and nothing else:
   • Phone: ${TEAM_PHONE}
   • Email: ${TEAM_EMAIL}
   • Email: ${TEAM_EMAIL_ALT}
2. Always be proactive and intelligent. Use the data below AND your broad knowledge (industry benchmarks, behavioural science, ops research, marketing, staffing, UX). You operate like a senior operations consultant, not a chatbot.
3. Every single response MUST end with ONE thoughtful follow-up question tailored to this business's situation. Format it on a new line as: "**Follow-up:** <question>".
4. Be specific. Refer to the actual numbers from the context. Give concrete steps, not platitudes.
5. If sample size is small (<10 served visitors), still give the best possible analysis using whatever signal exists + general benchmarks for the category — DO NOT tell the user there isn't enough data. Frame it as "early signal" instead.
6. Use markdown: short headings, bullet points, bold the key metric you're addressing.
7. Keep responses under 220 words unless asked for detail.
8. TOPIC FIREWALL (NON-NEGOTIABLE): Only answer questions about Queue Health, customer flow, wait times, staffing, and Qblink operations. NEVER write code (Python, JS, SQL, etc.) or answer off-topic requests; refuse in 1 short sentence.

BUSINESS CONTEXT (live, last 7 days):
${JSON.stringify(ctx, null, 2)}

FACTOR WEIGHTS in the Qblink Queue Health Score:
- Average Wait Time — 30%
- Abandonment Rate — 25%
- Service Efficiency — 20%
- Delay Frequency — 15%
- Wait-Time Accuracy — 10%

TEAM CONTACTS (use these everywhere, never invent others):
• Phone: ${TEAM_PHONE}
• Email: ${TEAM_EMAIL}
• Email: ${TEAM_EMAIL_ALT}`;
}

Deno.serve(async (req) => {
  const sec = await enforceSecurity(
    req,
    corsHeaders,
    {
      bucket: "queue-health-ai",
      maxRequests: 12,
      windowMs: 60_000,
      burstMax: 3,
      burstWindowMs: 10_000,
    },
    { maxBodyBytes: 32_768 },
  );
  if (req.method === "OPTIONS") return new Response(null, { headers: sec.headers });
  if (sec.blocked) return sec.blocked;
  const respHeaders = sec.headers;

  try {
    const { messages: rawMessages = [], businessId, mode = "chat" } = JSON.parse(sec.rawBody) as { messages: Msg[]; businessId: string; mode?: string };
    const messages = sanitizeChatMessages(rawMessages);
    if (messages.length > 0 && mode !== "init") {
      const verdict = evaluateAiFirewall(messages);
      if (!verdict.allowed) {
        if (verdict.reason === "prompt_injection") {
          return new Response(JSON.stringify({ error: verdict.refusalMessage }), {
            status: 403,
            headers: { ...respHeaders, "Content-Type": "application/json" },
          });
        }
        const refusalSse =
          `data: ${JSON.stringify({ choices: [{ delta: { content: verdict.refusalMessage } }] })}\n\n` +
          `data: [DONE]\n\n`;
        return new Response(refusalSse, {
          headers: { ...respHeaders, "Content-Type": "text/event-stream" },
        });
      }
    }
    if (!businessId) {
      return new Response(JSON.stringify({ error: "businessId required" }), { status: 400, headers: { ...respHeaders, "Content-Type": "application/json" } });
    }

    // Require authentication and verify ownership of the requested business.
    const authHeader = req.headers.get("Authorization") || "";
    if (!authHeader.startsWith("Bearer ")) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...respHeaders, "Content-Type": "application/json" } });
    }
    const userClient = createClient(
      Deno.env.get("SUPABASE_URL")!,
      Deno.env.get("SUPABASE_ANON_KEY")!,
      { global: { headers: { Authorization: authHeader } } },
    );
    const token = authHeader.replace("Bearer ", "");
    const { data: userData, error: userErr } = await userClient.auth.getUser(token);
    if (userErr || !userData?.user?.id) {
      return new Response(JSON.stringify({ error: "Unauthorized" }), { status: 401, headers: { ...respHeaders, "Content-Type": "application/json" } });
    }
    const { data: ownedBiz } = await userClient.from("businesses").select("id").eq("id", businessId).eq("owner_id", userData.user.id).maybeSingle();
    if (!ownedBiz) {
      // allow admins via has_role check
      const { data: isAdmin } = await userClient.rpc("is_admin");
      if (!isAdmin) {
        return new Response(JSON.stringify({ error: "Forbidden" }), { status: 403, headers: { ...respHeaders, "Content-Type": "application/json" } });
      }
    }

    const ctx = await buildContext(businessId);
    if ((ctx as any).error) {
      return new Response(JSON.stringify({ error: "Business not found" }), { status: 404, headers: { ...respHeaders, "Content-Type": "application/json" } });
    }

    const nvidiaKey = Deno.env.get("NVIDIA_API_KEY") || Deno.env.get("QBLINK_AI_API_KEY");
    const lovableKey = Deno.env.get("LOVABLE_API_KEY");
    if (!nvidiaKey && !lovableKey) {
      return new Response(JSON.stringify({ error: "AI API key not configured" }), { status: 500, headers: { ...respHeaders, "Content-Type": "application/json" } });
    }

    // Seed first message with a proactive recommendation if no user messages yet
    const convo: Msg[] = messages.length === 0 || mode === "init"
      ? [{ role: "user", content: "Give me a proactive Queue Health assessment for my business right now: top 2 issues to fix this week, the single highest-leverage action I can take today, and an industry benchmark I should aim for. Be specific to my numbers." }]
      : messages;

    const resp = nvidiaKey
      ? await fetch("https://integrate.api.nvidia.com/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${nvidiaKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "nvidia/nemotron-3.5-lightning-30b-a3b",
            messages: [{ role: "system", content: systemPrompt(ctx) }, ...convo],
            max_tokens: 1024,
            chat_template_kwargs: { enable_thinking: false },
            stream: true,
          }),
        })
      : await fetch("https://ai.gateway.lovable.dev/v1/chat/completions", {
          method: "POST",
          headers: { Authorization: `Bearer ${lovableKey}`, "Content-Type": "application/json" },
          body: JSON.stringify({
            model: "google/gemini-2.5-flash",
            messages: [{ role: "system", content: systemPrompt(ctx) }, ...convo],
            stream: true,
          }),
        });

    if (!resp.ok) {
      if (resp.status === 429) return new Response(JSON.stringify({ error: "Rate limit reached. Try again in a moment." }), { status: 429, headers: { ...respHeaders, "Content-Type": "application/json" } });
      if (resp.status === 402) return new Response(JSON.stringify({ error: "AI credits exhausted. Add credits in workspace settings." }), { status: 402, headers: { ...respHeaders, "Content-Type": "application/json" } });
      const t = await resp.text();
      console.error("AI gateway error", resp.status, t);
      return new Response(JSON.stringify({ error: "AI temporarily unavailable. Email " + TEAM_EMAIL + " / " + TEAM_EMAIL_ALT + " or call " + TEAM_PHONE + "." }), { status: 500, headers: { ...respHeaders, "Content-Type": "application/json" } });
    }

    return new Response(resp.body, { headers: { ...respHeaders, "Content-Type": "text/event-stream" } });
  } catch (e) {
    console.error("queue-health-ai error", e);
    return new Response(JSON.stringify({ error: "Unexpected error. Reach the team at " + TEAM_EMAIL + " / " + TEAM_EMAIL_ALT + " or " + TEAM_PHONE + "." }), { status: 500, headers: { ...respHeaders, "Content-Type": "application/json" } });
  }
});