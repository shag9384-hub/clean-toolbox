// Cloudflare Pages Function: /api/search
// 이식한 핸들러(functions/_lib/handlers/search.js, 원본: api/search.js)를 어댑터로 감싼다.
import handler from '../_lib/handlers/search.js';
import { adapt } from '../_lib/vercel-adapter.js';

// vercel.json headers: /api/(.*) → X-Robots-Tag: noindex
export const onRequest = adapt(handler, { headers: { 'X-Robots-Tag': 'noindex' } });
