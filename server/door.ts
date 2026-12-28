import { createHmac, scryptSync, timingSafeEqual } from 'node:crypto';
import type { IncomingMessage, ServerResponse } from 'node:http';

const COOKIE = 'first_society', TRIES = 10, WINDOW = 10 * 60_000, MONTH = 30 * 86_400;
const page = (note: string) => `<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><meta name="robots" content="noindex"><title>The First Society</title><style>:root{color-scheme:dark}body{margin:0;min-height:100vh;display:grid;place-items:center;background:#211a17;color:#f1ebe0;font:400 17px/1.45 "Segoe UI",system-ui,sans-serif}form{width:min(320px,calc(100vw - 40px));display:grid;gap:12px}h1{font-size:28px;margin:0}label{color:#b9aa9b}input,button{font:inherit;min-height:46px;border-radius:9px;border:1px solid #7a675b;background:#171210;color:inherit;padding:0 14px}button{background:#b5452c;border:0;color:#fff6ea;font-weight:600;cursor:pointer}:focus-visible{outline:2px solid #d9a441;outline-offset:2px}p{margin:0;color:#ffb59e}</style><form method="post" action="/login"><h1>The First Society</h1><label for="p">Password</label><input id="p" name="password" type="password" autocomplete="current-password" required autofocus>${note ? `<p role="alert">${note}</p>` : ''}<button>Enter</button></form></html>`;

/** The lock for a world that lives on the internet. Without a password there is no door, and only this computer can get in. */
export class Door {
  private key: Buffer; private pass: string; private misses = new Map<string, number[]>();
  constructor(password: string) { this.key = scryptSync(password, 'the-first-society', 32); this.pass = createHmac('sha256', this.key).update('come in').digest('hex'); }
  private same(a: Buffer, b: Buffer) { return a.length === b.length && timingSafeEqual(a, b); }
  opens(q: IncomingMessage) { const c = (q.headers.cookie ?? '').split(/;\s*/).find(x => x.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1); return !!c && this.same(Buffer.from(c), Buffer.from(this.pass)); }
  /** Behind a proxy on this machine, the proxy says who is really asking. Anyone else’s word for it is ignored. */
  private who(q: IncomingMessage) { const near = q.socket.remoteAddress ?? ''; const far = String(q.headers['x-forwarded-for'] ?? '').split(',').at(-1)!.trim(); return /^(::1|(::ffff:)?127\.)/.test(near) && far ? far : near; }
  private show(r: ServerResponse, s: number, note = '') { r.writeHead(s, { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'x-frame-options': 'DENY', 'referrer-policy': 'same-origin' }); r.end(page(note)); }
  /** Answers anyone who is not inside yet. */
  async greet(q: IncomingMessage, r: ServerResponse, path: string) {
    if (path !== '/login' || q.method !== 'POST') { if (path === '/' || path === '/login') return this.show(r, path === '/' ? 401 : 200); r.writeHead(401, { 'content-type': 'text/plain', 'cache-control': 'no-store' }); return void r.end('Log in first.'); }
    const id = this.who(q), now = Date.now(), past = (this.misses.get(id) ?? []).filter(t => now - t < WINDOW); if (past.length >= TRIES) return this.show(r, 429, 'Too many tries. Wait ten minutes.');
    past.push(now); if (this.misses.size > 5000) this.misses.clear(); this.misses.set(id, past); let body = ''; for await (const c of q) { body += c; if (body.length > 2000) { r.writeHead(413, { connection: 'close' }); return void r.end(); } }
    if (!this.same(scryptSync(new URLSearchParams(body).get('password') ?? '', 'the-first-society', 32), this.key)) return this.show(r, 401, 'That is not the password.');
    this.misses.delete(id); r.writeHead(303, { location: '/', 'cache-control': 'no-store', 'set-cookie': `${COOKIE}=${this.pass}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${MONTH}${q.headers['x-forwarded-proto'] === 'https' ? '; Secure' : ''}` }); r.end();
  }
}
