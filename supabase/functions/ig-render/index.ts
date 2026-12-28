// 인스타 카드 그리기. ig-bot만 부른다 (x-ig-secret).
// 무료 플랜 함수는 CPU를 2초까지만 쓸 수 있어 한 번에 한 장씩 그린다.
import { adminClient } from '../_shared/admin.ts';
import { json } from '../_shared/http.ts';
import { BUCKET, secretOk } from '../_shared/ig.ts';
import { bottleSvg, commentSvg } from './card.ts';
import { dataUrl, locate, prepare, shrinkArt, toJpeg } from './render.ts';
import { shapeSvg } from './shape.ts';

Deno.serve(async (req) => {
  if (!secretOk(req.headers.get('x-ig-secret'))) return json({ error: 'forbidden' }, 403);
  const admin = adminClient();
  if (!admin) return json({ error: 'server not configured' }, 500);
  const files = admin.storage.from(BUCKET);
  const read = async (path: string) => {
    const { data, error } = await files.download(path);
    if (error || !data) throw new Error(`download ${path}: ${error?.message}`);
    return new Uint8Array(await data.arrayBuffer());
  };
  const asset = (name: string) => read(`assets/${name}`);
  try {
    const job = await req.json();
    const font = await prepare(asset);
    let out: Uint8Array<ArrayBuffer>;
    if (job.kind === 'shape') out = await toJpeg(shapeSvg(job.shape), font);
    else if (job.kind === 'art') out = await shrinkArt(await read(job.from), font);
    else if (job.kind === 'bottle') {
      const [base, art] = await Promise.all([asset('base-bottle.jpg'), read(job.art)]);
      out = await toJpeg(bottleSvg(dataUrl(base), dataUrl(art), locate(art, dataUrl(art)), job.name, job.country), font);
    } else if (job.kind === 'her' || job.kind === 'his') {
      out = await toJpeg(commentSvg(dataUrl(await asset(`base-${job.kind}.jpg`)), job.text), font);
    } else return json({ error: 'unknown kind' }, 400);
    const { error } = await files.upload(job.to, out, { contentType: 'image/jpeg', upsert: true });
    if (error) throw new Error(`upload ${job.to}: ${error.message}`);
    return json({ ok: true });
  } catch (e) {
    console.error('[ig-render]', e);
    return json({ error: String(e) }, 500);
  }
});
