// Cloudflare Worker "vivavoce-bildirim": yeni şarkı isteğini e-posta olarak iletir (EMAIL bağı gerekir).
const PANEL = 'https://br-nameless-shadow-bh6uxq2k-panel.compute.c-10.eu-central-1.aws.neon.tech/bildirim';
export default {
  async fetch(r, env) {
    if (r.method !== 'POST') return new Response('yok', { status: 404 });
    const k = await r.text();
    if (!/^[0-9a-f]{48}$/.test(k)) return new Response('yok', { status: 404 });
    const p = await fetch(PANEL, { method: 'POST', body: JSON.stringify({ k }) });
    if (!p.ok) return new Response('yok', { status: 404 });
    const i = await p.json();
    await env.EMAIL.send({
      from: { email: 'istek@vivavocechoir.com.tr', name: 'Viva Voce sitesi' },
      to: 'vivavocenetwork@gmail.com',
      subject: 'Yeni şarkı isteği: ' + i.sarki,
      text: `Şarkı: ${i.sarki}\nSanatçı: ${i.sanatci || '-'}\nİsteyen: ${i.ad || '-'}\n\nTüm istekler: https://vivavocechoir.com.tr/yonetimpanel`
    });
    return new Response('tamam');
  }
};
