/* 면접 ATS 서버. 화면 파일을 보여 주고 AI 요청을 대신 보낸다.
   API 키는 이 컴퓨터(서버)의 환경 변수에만 있고 브라우저로는 가지 않는다. 따로 설치할 패키지는 없다 (Node.js 18 이상). */
const http = require('http'), fs = require('fs'), path = require('path'), crypto = require('crypto');
const KEY = process.env.ANTHROPIC_API_KEY || '', CODE = process.env.ACCESS_CODE || '', PORT = +process.env.PORT || 8080, MODEL = process.env.MODEL || 'claude-sonnet-5-6', DAILY = +process.env.DAILY_LIMIT || 200, API = process.env.API_URL || 'https://api.anthropic.com/v1/messages';
/* 접속 코드가 없으면 이 컴퓨터에서만 열린다. 인터넷에 공개할 때는 코드가 꼭 필요하다 */
const HOST = CODE ? '0.0.0.0' : '127.0.0.1', ROOT = path.join(__dirname, 'docs'), TYPE = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.ttf': 'font/ttf', '.txt': 'text/plain; charset=utf-8' };
const send = (res, s, b, t = 'application/json; charset=utf-8') => { res.writeHead(s, { 'content-type': t, 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'cache-control': 'no-store' }); res.end(t.startsWith('application/json') ? JSON.stringify(b) : b) };
const hits = new Map(), tooMany = (k, n, ms) => { const now = Date.now(), l = (hits.get(k) || []).filter(t => now - t < ms); l.push(now); hits.set(k, l); return l.length > n }; setInterval(() => hits.clear(), 36e5).unref();
let day = '', used = 0; const spend = () => { const d = new Date().toISOString().slice(0, 10); if (d !== day) { day = d; used = 0 } return ++used <= DAILY };
const sha = s => crypto.createHash('sha256').update(s).digest(), okCode = req => { if (!CODE) return true; let c = ''; try { c = decodeURIComponent(req.headers['x-access-code'] || '') } catch { } return crypto.timingSafeEqual(sha(c), sha(CODE)) };
const body = req => new Promise((ok, no) => { let n = 0; const b = []; req.on('data', d => { n += d.length; if (n > 300000) { no(Error('big')); req.destroy() } else b.push(d) }); req.on('end', () => ok(Buffer.concat(b).toString('utf8'))); req.on('error', no) });
http.createServer(async (req, res) => { try {
  const url = new URL(req.url, 'http://x'), ip = req.socket.remoteAddress || '';
  if (url.pathname === '/api/health') return send(res, 200, { ai: !!KEY, code: !!CODE });
  if (url.pathname.startsWith('/api/')) {
    if (req.method !== 'POST' || !(req.headers['content-type'] || '').startsWith('application/json')) return send(res, 405, { error: '잘못된 요청이에요' });
    if (!okCode(req)) return tooMany('bad' + ip, 10, 6e5) ? send(res, 429, { error: '여러 번 틀렸어요. 10분 뒤에 다시 시도해 주세요' }) : send(res, 401, { error: '접속 코드가 맞지 않아요' });
    if (url.pathname === '/api/check') return send(res, 200, { ok: true });
    if (url.pathname !== '/api/ai') return send(res, 404, { error: '없는 주소예요' });
    if (!KEY) return send(res, 503, { error: '서버에 API 키가 없어요' });
    if (tooMany('ai' + ip, 12, 6e4)) return send(res, 429, { error: '요청이 너무 잦아요. 잠시 후 다시 시도해 주세요' });
    let q; try { q = JSON.parse(await body(req)) } catch { return send(res, 400, { error: '요청을 읽지 못했어요' }) } if (typeof q.prompt !== 'string' || !q.prompt.trim() || q.prompt.length > 120000) return send(res, 400, { error: '내용이 없거나 너무 길어요' });
    if (!spend()) return send(res, 429, { error: '오늘 쓸 수 있는 AI 횟수를 모두 썼어요' });
    const r = await fetch(API, { method: 'POST', signal: AbortSignal.timeout(280000), headers: { 'content-type': 'application/json', 'x-api-key': KEY, 'anthropic-version': '2023-06-01' }, body: JSON.stringify({ model: MODEL, max_tokens: 16000, messages: [{ role: 'user', content: q.prompt }] }) }), v = await r.json().catch(() => ({}));
    if (!r.ok) { console.error('AI 오류', r.status, v?.error?.type, v?.error?.message); return send(res, r.status === 429 || r.status === 529 ? 429 : 502, { error: r.status === 401 ? 'API 키를 확인해 주세요' : 'AI가 답하지 못했어요. 잠시 후 다시 시도해 주세요' }) }
    return send(res, 200, { text: (v.content || []).filter(b => b.type === 'text').map(b => b.text).join('') }) }
  if (req.method !== 'GET' && req.method !== 'HEAD') return send(res, 405, { error: '잘못된 요청이에요' });
  const f = path.normalize(path.join(ROOT, decodeURIComponent(url.pathname === '/' ? '/index.html' : url.pathname))); if (!f.startsWith(ROOT + path.sep)) return send(res, 404, '없는 주소예요', 'text/plain; charset=utf-8');
  fs.readFile(f, (e, d) => e ? send(res, 404, '없는 주소예요', 'text/plain; charset=utf-8') : send(res, 200, d, TYPE[path.extname(f)] || 'application/octet-stream'));
} catch (e) { console.error(e.message); if (!res.headersSent) send(res, 500, { error: '서버에서 문제가 생겼어요' }) } }).listen(PORT, HOST, () => console.log(`열렸어요: http://localhost:${PORT}\nAI: ${KEY ? '켜짐 (' + MODEL + ')' : '꺼짐, ANTHROPIC_API_KEY가 없어요'}\n접속 코드: ${CODE ? '있음' : '없음, 이 컴퓨터에서만 열려요'}`));
