/**
 * Cloudflare Pages Functions 미들웨어 — vercel.json 설정 이전
 *
 * 1) redirects: AI 학습·수집 봇 User-Agent → 307 /blocked.html
 *    - UA 정규식 문자열은 원래 vercel.json 의 값을 한 글자도 바꾸지 않고 그대로 옮겼다.
 *    - 예외 경로(원래 source: /((?!blocked\.html|api/).*)): /blocked.html…, /api/…
 * 2) Vercel 기본 html 처리: /blocked.html·/index.html 같은 .html 주소를
 *    리다이렉트 없이 200 으로 응답한다(Cloudflare 기본은 .html → 308).
 *    내부에서 확장자 없는 자산 경로로 요청하므로 _headers 에도 /blocked 규칙을 함께 둔다.
 */
const BOT_RE = new RegExp(".*(GPTBot|OAI-SearchBot|ChatGPT-User|ClaudeBot|Claude-Web|anthropic-ai|PerplexityBot|Perplexity-User|Google-Extended|Applebot-Extended|CCBot|Bytespider|Amazonbot|Diffbot|ImagesiftBot|cohere-ai|YouBot|AI2Bot|DuckAssistBot).*");

// 원래 vercel.json source: /((?!blocked\.html|api/).*)
const EXCEPT_RE = /^\/(?:blocked\.html|api\/)/;

// vercel.json headers 의 /(.*) 규칙 — 미들웨어가 직접 만드는 307 응답에는 _headers 가 붙지 않으므로 여기에도 넣는다.
const BASE_HEADERS = {
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "SAMEORIGIN",
  "Referrer-Policy": "strict-origin-when-cross-origin",
  "Permissions-Policy": "geolocation=(self), camera=(), microphone=()",
};

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const pathname = url.pathname;
  const ua = request.headers.get("user-agent") || "";

  if (!EXCEPT_RE.test(pathname) && BOT_RE.test(ua)) {
    // vercel.json: permanent:false → 307
    return new Response(null, {
      status: 307,
      headers: { Location: "/blocked.html", ...BASE_HEADERS },
    });
  }

  if (pathname.endsWith(".html") && env && env.ASSETS) {
    const clean = pathname === "/index.html" ? "/" : pathname.slice(0, -".html".length) || "/";
    const target = new URL(url.toString());
    target.pathname = clean;
    return env.ASSETS.fetch(new Request(target.toString(), request));
  }

  return context.next();
}
