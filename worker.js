import html from "./index.html";

const reply = (data, status = 200) => Response.json(data, { status });

export default {
  async fetch(request, env) {
    const { pathname } = new URL(request.url);
    if (pathname !== "/api/ai") {
      return new Response(html, { headers: { "content-type": "text/html; charset=utf-8" } });
    }
    if (request.method !== "POST") return reply({ error: "failed" }, 400);
    if (!env.GEMINI_API_KEY || !env.SITE_PASSWORD) return reply({ error: "not_configured" }, 503);

    const body = await request.json().catch(() => null);
    if (!body || body.pass !== env.SITE_PASSWORD) return reply({ error: "bad_pass" }, 401);
    if (typeof body.prompt !== "string" || body.prompt.length > 20000) return reply({ error: "failed" }, 400);

    const model = env.GEMINI_MODEL || "gemini-3.8-flash";
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
      method: "POST",
      headers: { "content-type": "application/json", "x-goog-api-key": env.GEMINI_API_KEY },
      body: JSON.stringify({
        contents: [{ role: "user", parts: [{ text: body.prompt }] }],
        ...(body.json ? { generationConfig: { responseMimeType: "application/json" } } : {}),
      }),
    });
    if (!res.ok) {
      console.log("Gemini error", res.status, await res.text());
      return reply({ error: res.status === 429 ? "rate_limited" : "failed" }, res.status === 429 ? 429 : 502);
    }
    const candidate = (await res.json()).candidates?.[0];
    const text = (candidate?.content?.parts || []).filter(p => !p.thought).map(p => p.text || "").join("");
    if (!text) return reply({ error: "failed" }, 502);
    return reply({ text, truncated: candidate.finishReason === "MAX_TOKENS" });
  },
};
