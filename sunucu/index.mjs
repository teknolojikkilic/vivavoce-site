import { createHash as H, createHmac, randomBytes, scryptSync, timingSafeEqual } from 'node:crypto';
const E = process.env, DB = E.DATABASE_URL, B = 'medya';
const OK = ['https://vivavocechoir.com.tr', 'https://www.vivavocechoir.com.tr', 'https://vivavoce-korosu.onrender.com'];
const api = 'https://' + new URL(DB).hostname.replace(/^[^.]+/, 'api') + '/sql';
const q = async (query, ...params) => {
  const r = await fetch(api, { method: 'POST', headers: { 'Neon-Connection-String': DB }, body: JSON.stringify({ query, params }) });
  const j = await r.json();
  if (!r.ok) throw Error(j.message);
  return j.rows;
};
const sha = s => H('sha256').update(s).digest('hex');
class Hata extends Error { constructor(k, m) { super(m); this.k = k; } }
const dur = (k, m) => { throw new Hata(k, m); };
const s = (v, n) => String(v ?? '').replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, n);
const ozet = p => { const t = randomBytes(16); return t.toString('hex') + ':' + scryptSync(p, t, 64).toString('hex'); };
const uyar = (p, h) => { const [t, x] = h.split(':'); return timingSafeEqual(Buffer.from(x, 'hex'), scryptSync(p, Buffer.from(t, 'hex'), 64)); };
const ayar = async a => (await q('select deger from ayar where ad=$1', a))[0]?.deger;
const sifre = p => { p = String(p ?? ''); if (p.length < 8 || p.length > 200) dur(400, 'Şifre en az 8 karakter olmalı.'); return p; };
const sinir = async (tur, ip, kisi, toplam, dk) => {
  const [r] = await q("select count(*)::int t,(count(*) filter (where ip=$2))::int k from deneme where tur=$1 and zaman>now()-$3*interval '1 minute'", tur, ip, dk);
  if (r.k >= kisi || r.t >= toplam) dur(429, 'Çok fazla deneme yapıldı. Biraz sonra tekrar deneyin.');
  await q('insert into deneme(tur,ip) values($1,$2)', tur, ip);
};
const oturum = async () => { const t = randomBytes(32).toString('hex'); await q("insert into oturum(ozet,bitis) values($1,now()+interval '7 days')", sha(t)); return { token: t }; };
const kok = () => new URL(E.AWS_ENDPOINT_URL_S3);
const yol = k => kok().pathname.replace(/\/$/, '') + '/' + B + '/' + k;
const imza = (method, key, tip) => {
  const u = kok(), d = new Date().toISOString().replace(/[-:]|\.\d+/g, ''), g = d.slice(0, 8), sc = `${g}/${E.AWS_REGION}/s3/aws4_request`;
  const en = encodeURIComponent, sh = tip ? 'content-type;host' : 'host';
  const p = [['X-Amz-Algorithm', 'AWS4-HMAC-SHA256'], ['X-Amz-Credential', E.AWS_ACCESS_KEY_ID + '/' + sc], ['X-Amz-Date', d], ['X-Amz-Expires', '3600'], ['X-Amz-SignedHeaders', sh]].map(([a, b]) => a + '=' + en(b)).join('&');
  const c = [method, yol(key), p, (tip ? 'content-type:' + tip + '\n' : '') + 'host:' + u.host + '\n', sh, 'UNSIGNED-PAYLOAD'].join('\n');
  const h = (k, v) => createHmac('sha256', k).update(v).digest();
  const k = h(h(h(h('AWS4' + E.AWS_SECRET_ACCESS_KEY, g), E.AWS_REGION), 's3'), 'aws4_request');
  return u.origin + yol(key) + '?' + p + '&X-Amz-Signature=' + createHmac('sha256', k).update(['AWS4-HMAC-SHA256', d, sc, sha(c)].join('\n')).digest('hex');
};
const TIP = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'video/mp4': 'mp4', 'video/webm': 'webm', 'video/quicktime': 'mov' };
const MB = 1048576, sinirB = t => t.startsWith('video') ? 100 * MB : 10 * MB;
const liste = async () => (await q("select id,tur,kaynak,baslik from medya where hazir order by id desc")).map(m => ({ ...m, kaynak: m.tur === 'youtube' ? m.kaynak : kok().origin + yol(m.kaynak) }));
const istekKaydet = async (...d) => {
  const k = randomBytes(24).toString('hex');
  await q('insert into istek(ad,sanatci,sarki,bildirim) values($1,$2,$3,$4)', ...d, k);
  // E-posta gitmezse istek yine panelde durur.
  try {
    const r = await fetch('https://vivavoce-bildirim.kozal4045.workers.dev', { method: 'POST', body: k, signal: AbortSignal.timeout(8000) });
    if (!r.ok) console.error('bildirim', r.status);
  } catch (e) { console.error('bildirim', e); }
};
const acik = {
  durum: async () => ({ kurulu: !!(await ayar('sifre')) }),
  medya: liste,
  program: () => q('select id,tur,baslik,tarih from program order by zaman desc limit 50'),
  istek: async (b, ip) => {
    if (b.web) return { tamam: 1 };
    const so = s(b.sarki, 120); if (!so) dur(400, 'Şarkı adını yazın.');
    await sinir('istek', ip, 5, 300, 60);
    await istekKaydet(s(b.ad, 60), s(b.sanatci, 80), so);
    return { tamam: 1 };
  },
  // bildirim.mjs (Cloudflare Worker) tek kullanımlık kodla isteği buradan okur, sonra e-posta atar.
  bildirim: async b => (await q('update istek set bildirim=null where bildirim=$1 returning ad,sanatci,sarki', s(b.k, 60) || '-'))[0] ?? dur(404, 'Bulunamadı.'),
  kur: async (b, ip) => {
    await sinir('giris', ip, 10, 60, 15);
    const p = sifre(b.sifre), k = await ayar('kurulum');
    if (!k || await ayar('sifre') || sha(s(b.kod, 50).toUpperCase()) !== k) dur(403, 'Kurulum kodu yanlış ya da daha önce kullanılmış.');
    const r = await q("insert into ayar(ad,deger) values('sifre',$1) on conflict do nothing returning ad", ozet(p));
    if (!r.length) dur(403, 'Şifre zaten belirlenmiş.');
    await q("delete from ayar where ad='kurulum'");
    return oturum();
  },
  giris: async (b, ip) => {
    await sinir('giris', ip, 10, 60, 15);
    const h = await ayar('sifre'); if (!h || !uyar(String(b.sifre ?? '').slice(0, 200), h)) dur(401, 'Şifre yanlış.');
    await q("delete from deneme where zaman<now()-interval '1 day'"); await q('delete from oturum where bitis<now()');
    return oturum();
  }
};
const gizli = {
  istekler: () => q('select id,ad,sanatci,sarki,okundu,zaman from istek order by id desc limit 500'),
  'istek-okundu': async b => { await q('update istek set okundu=$2 where id=$1', +b.id, !!b.okundu); return { tamam: 1 }; },
  'istek-sil': async b => { await q('delete from istek where id=$1', +b.id); return { tamam: 1 }; },
  sifre: async (b, ip) => {
    await sinir('giris', ip, 10, 60, 15);
    const p = sifre(b.yeni); if (!uyar(String(b.eski ?? '').slice(0, 200), await ayar('sifre'))) dur(403, 'Şu anki şifre yanlış.');
    await q("update ayar set deger=$1 where ad='sifre'", ozet(p)); await q('delete from oturum');
    return oturum();
  },
  youtube: async b => {
    const m = /(?:youtu\.be\/|[?&]v=|\/(?:shorts|embed|live)\/)([\w-]{11})(?![\w-])/.exec(s(b.adres, 300)); if (!m) dur(400, 'YouTube linki anlaşılamadı.');
    await q("insert into medya(tur,kaynak,baslik,hazir) values('youtube',$1,$2,true)", m[1], s(b.baslik, 100)); return { tamam: 1 };
  },
  yukle: async b => {
    const u = TIP[b.tip]; if (!u) dur(400, 'Bu dosya türü olmaz. MP4, WebM, MOV, JPG, PNG ya da WebP seçin.');
    if (!(b.boyut > 0) || b.boyut > sinirB(b.tip)) dur(400, 'Dosya çok büyük. Video en fazla 100 MB, fotoğraf 10 MB.');
    const key = randomBytes(12).toString('hex') + '.' + u;
    const [r] = await q('insert into medya(tur,kaynak,baslik,hazir) values($1,$2,$3,false) returning id', b.tip.startsWith('video') ? 'video' : 'foto', key, s(b.baslik, 100));
    return { id: r.id, adres: imza('PUT', key, b.tip) };
  },
  hazir: async b => {
    const [m] = await q('select kaynak,tur from medya where id=$1', +b.id); if (!m) dur(404, 'Dosya bulunamadı.');
    const r = await fetch(kok().origin + yol(m.kaynak), { method: 'HEAD' });
    if (!r.ok || +r.headers.get('content-length') > sinirB(m.tur)) { await gizli['medya-sil'](b); dur(400, 'Dosya yüklenemedi ya da çok büyük.'); }
    await q('update medya set hazir=true where id=$1', +b.id); return { tamam: 1 };
  },
  'medya-sil': async b => {
    const [m] = await q('select kaynak,tur from medya where id=$1', +b.id);
    if (m && m.tur !== 'youtube') { const r = await fetch(imza('DELETE', m.kaynak), { method: 'DELETE' }); if (!r.ok && r.status !== 404) dur(502, 'Dosya silinemedi, tekrar deneyin.'); }
    await q('delete from medya where id=$1', +b.id); return { tamam: 1 };
  },
  'medya-duzenle': async b => { await q('update medya set baslik=$2 where id=$1', +b.id, s(b.baslik, 100)); return { tamam: 1 }; },
  'program-kaydet': async b => {
    const id = s(b.id, 20), ad = s(b.baslik, 80), t = s(b.tarih, 60); if (!id || !ad || !t) dur(400, 'Etkinlik adını ve tarihini yazın.');
    await q('insert into program(id,tur,baslik,tarih) values($1,$2,$3,$4) on conflict(id) do update set tur=$2,baslik=$3,tarih=$4', id, b.tur === 'Prova' ? 'Prova' : 'Konser', ad, t); return { tamam: 1 };
  },
  'program-sil': async b => { await q('delete from program where id=$1', s(b.id, 20)); return { tamam: 1 }; },
  cikis: async (b, ip, t) => { await q('delete from oturum where ozet=$1', t); return { tamam: 1 }; }
};
const isle = async r => {
  const o = r.headers.get('origin'), h = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store', vary: 'Origin' };
  if (OK.includes(o)) Object.assign(h, { 'access-control-allow-origin': o, 'access-control-allow-headers': 'authorization,content-type', 'access-control-allow-methods': 'POST', 'access-control-max-age': '86400' });
  const ver = (v, k = 200) => new Response(JSON.stringify(v), { status: k, headers: h });
  if (r.method === 'OPTIONS') return new Response(null, { status: 204, headers: h });
  try {
    if (r.method !== 'POST') dur(405, 'POST gerekli.');
    const ad = new URL(r.url).pathname.split('/').filter(Boolean).pop() ?? '', t = await r.text();
    if (t.length > 5000) dur(413, 'İstek çok büyük.');
    let b; try { b = JSON.parse(t || '{}') ?? {}; } catch { dur(400, 'Geçersiz istek.'); }
    const ip = sha('vv' + (r.headers.get('x-forwarded-for') ?? '').split(',')[0].trim()).slice(0, 16);
    if (Object.hasOwn(acik, ad)) return ver(await acik[ad](b, ip));
    if (!Object.hasOwn(gizli, ad)) dur(404, 'Bulunamadı.');
    const tk = sha((r.headers.get('authorization') ?? '').replace('Bearer ', ''));
    if (!(await q('select 1 from oturum where ozet=$1 and bitis>now()', tk)).length) dur(401, 'Oturum kapandı, tekrar giriş yapın.');
    return ver(await gizli[ad](b, ip, tk));
  } catch (e) {
    if (e instanceof Hata) return ver({ hata: e.message }, e.k);
    console.error(e); return ver({ hata: 'Bir sorun oldu, tekrar deneyin.' }, 500);
  }
};
export default { fetch: isle };
