// 인스타 자동 게시 설치. 실행: node scripts/ig-setup.mjs
// 토큰은 화면에 보이지 않게 입력받아 Supabase 시크릿으로만 보낸다. 파일이나 git에 남기지 않는다.
// 다시 실행해도 안전하다 (새 비밀값으로 모두 갈아 끼운다). 진행 중이던 글은 그대로 남는다.
import { spawnSync } from 'node:child_process';
import { randomBytes } from 'node:crypto';
import { mkdtempSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import readline from 'node:readline';

const REF = 'ieafmosojnvcveqawnmz';
const FN = `https://${REF}.supabase.co/functions/v1/ig-bot`;
const root = join(import.meta.dirname, '..');

function fail(msg) {
  console.error(`\n❌ ${msg}`);
  process.exit(1);
}
function supabase(...args) {
  const r = spawnSync('npx', ['--yes', 'supabase@latest', ...args], { cwd: root, stdio: 'inherit' });
  if (r.status !== 0) fail(`supabase ${args[0]} 단계에서 멈췄어요. 위 메시지를 보내 주세요 (토큰은 가리고).`);
}
function hidden(question) {
  return new Promise((resolve) => {
    const rl = readline.createInterface({ input: process.stdin, output: process.stdout, terminal: true });
    rl.question(question, (a) => {
      rl.close();
      process.stdout.write('\n');
      resolve(a.trim());
    });
    // 물음은 이미 보였으니, 이제부터 치는 글자는 화면에 쓰지 않는다
    rl._writeToOutput = () => {};
  });
}
async function call(path, init) {
  const res = await fetch(FN + path, { method: 'POST', ...init });
  const body = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(body.error ?? `HTTP ${res.status}`);
  return body;
}

if (!process.stdin.isTTY) fail('터미널에서 직접 실행해 주세요.');
console.log('토큰 2개를 붙여 넣어 주세요. 보안 때문에 화면에는 안 보여요.\n');
const bot = await hidden('1) 텔레그램 봇 토큰 붙여넣고 Enter: ');
if (!/^\d+:[\w-]{30,}$/.test(bot)) fail('텔레그램 토큰 모양이 아니에요 (숫자:영문).');
const me = await fetch(`https://api.telegram.org/bot${bot}/getMe`).then((r) => r.json()).catch(() => null);
if (!me?.ok) fail('텔레그램이 이 토큰을 거부했어요. @BotFather에서 다시 확인해 주세요.');
console.log(`   ✅ @${me.result.username}`);
if (!me.result.can_join_groups) fail('봇이 그룹에 들어갈 수 없게 설정돼 있어요. @BotFather → /setjoingroups → Enable');

const ig = await hidden('2) 인스타(메타) 토큰 붙여넣고 Enter: ');
const acc = await fetch('https://graph.facebook.com/v26.0/me/assigned_instagram_accounts?fields=id,username', { headers: { Authorization: `Bearer ${ig}` } })
  .then((r) => r.json()).catch(() => null);
if (!acc?.data) fail(`메타가 이 토큰을 거부했어요: ${acc?.error?.message ?? '네트워크 오류'}`);
if (!acc.data.some((a) => a.username === 'rest_in_bottle')) fail(`토큰에 연결된 계정: ${acc.data.map((a) => a.username).join(', ') || '없음'} (rest_in_bottle이 필요해요)`);
console.log('   ✅ @rest_in_bottle');

const secret = randomBytes(24).toString('hex');
const dir = mkdtempSync(join(tmpdir(), 'ig-'));
console.log('\n[1/4] 비밀값 저장');
let saved;
try {
  const file = join(dir, 'env');
  writeFileSync(file, `TELEGRAM_BOT_TOKEN=${bot}\nIG_ACCESS_TOKEN=${ig}\nIG_SECRET=${secret}\n`, { mode: 0o600 });
  saved = spawnSync('npx', ['--yes', 'supabase@latest', 'secrets', 'set', `--remote=${REF}`, '--env-file', file], { cwd: root, stdio: 'inherit' });
} finally {
  rmSync(dir, { recursive: true, force: true });
}
if (saved.status !== 0) fail('비밀값을 저장하지 못했어요. npx supabase@latest login 을 먼저 해 주세요.');

console.log('\n[2/4] 테이블 만들기 (물어보면 Y)');
supabase('db', 'push', `--remote=${REF}`);
console.log('\n[3/4] 함수 올리기');
supabase('functions', 'deploy', 'ig-bot', 'ig-render', '--use-api', `--remote=${REF}`);

console.log('\n[4/4] 카드 재료 올리고 연결하기');
const assets = join(root, 'marketing', 'ig-assets');
try {
  for (const name of readdirSync(assets).filter((f) => /\.(jpg|ttf|wasm)$/.test(f))) {
    // 방금 바꾼 비밀값이 함수에 퍼지는 데 몇 초 걸릴 수 있다
    for (let i = 0; ; i++) {
      try {
        await call(`?asset=${encodeURIComponent(name)}`, { headers: { 'x-ig-secret': secret }, body: readFileSync(join(assets, name)) });
        break;
      } catch (e) {
        if (i >= 9) throw new Error(`${name}: ${e.message}`);
        await new Promise((r) => setTimeout(r, 3000));
      }
    }
    console.log(`   ${name}`);
  }
  const done = await call('', { headers: { 'x-ig-secret': secret, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'setup' }) });
  console.log(`\n🎉 설치 끝! 인스타 @${done.instagram}, 봇 @${done.bot}`);
  console.log(done.connected ? '\n단톡방은 이미 연결돼 있어요. /status 를 보내 보세요.' : `\n이제 텔레그램 단톡방에 이렇게 보내 주세요:\n\n   /start@${done.bot} ${secret.slice(0, 6)}\n`);
} catch (e) {
  fail(e.message);
}
