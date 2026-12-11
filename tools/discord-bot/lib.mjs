// 디스코드 봇 공통 도구: 설정 읽기, 로그, 디스코드 · GitHub REST 호출
// 규칙: 공개 저장소의 Actions 로그는 누구나 본다 → 로그에는 개수와 ID만. 메시지 본문 · 요약 · 비밀값은 절대 출력하지 않는다.

import { readFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import path from 'node:path';

export const HERE = path.dirname(fileURLToPath(import.meta.url));
export const log = (...a) => console.log(new Date().toISOString().slice(11, 19), ...a);
export const sleep = ms => new Promise(r => setTimeout(r, ms));

export async function loadConfig() {
  // LM27_BOT_CONFIG: 시험용으로 다른 설정 파일을 쓸 때만
  return JSON.parse(await readFile(process.env.LM27_BOT_CONFIG || path.join(HERE, 'config.json'), 'utf8'));
}

// 디스코드 ID(snowflake)는 17~20자리 숫자. '여기에-…' 같은 자리표시자는 걸러진다.
export const isId = v => typeof v === 'string' && /^\d{17,20}$/.test(v);

export function configProblems(cfg, { needPost = true } = {}) {
  const p = [];
  const chans = cfg.discord?.readChannels ?? [];
  if (!chans.length) p.push('discord.readChannels가 비어 있습니다');
  chans.forEach((c, i) => { if (!isId(c.id)) p.push(`discord.readChannels[${i}].id가 아직 자리표시자입니다`); });
  if (needPost && !isId(cfg.discord?.opsChannelId)) p.push('discord.opsChannelId가 아직 자리표시자입니다');
  (cfg.discord?.operatorIds ?? []).forEach((id, i) => { if (!isId(id)) p.push(`discord.operatorIds[${i}]가 아직 자리표시자입니다`); });
  return p;
}

// ── 디스코드 REST ───────────────────────────────────────────────
const DISCORD = 'https://discord.com/api/v10';

export async function discord(route, { method = 'GET', body } = {}) {
  const token = process.env.DISCORD_BOT_TOKEN;
  if (!token) throw new Error('DISCORD_BOT_TOKEN 비밀값이 없습니다');
  const where = `${method} ${route.split('?')[0].replace(/\d{17,20}/g, ':id')}`;
  for (let attempt = 0; attempt < 6; attempt++) {
    const res = await fetch(DISCORD + route, {
      method,
      headers: {
        Authorization: `Bot ${token}`,
        'User-Agent': 'DiscordBot (https://github.com/2piece227/League-maneger-27, 1.0)',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 429) {
      const j = await res.json().catch(() => ({}));
      await sleep(Math.ceil((j.retry_after ?? 1) * 1000) + 250);
      continue;
    }
    if (res.status >= 500) { await sleep(1000 * (attempt + 1)); continue; }
    if (!res.ok) {
      const j = await res.json().catch(() => ({}));
      const e = new Error(`디스코드 ${where} → ${res.status}${j.code ? ` (code ${j.code})` : ''}`);
      e.status = res.status;
      throw e;
    }
    // 남은 요청이 0이면 리셋까지 기다린다 (다음 호출이 429를 맞지 않게)
    if (res.headers.get('x-ratelimit-remaining') === '0') {
      await sleep(Math.ceil(Number(res.headers.get('x-ratelimit-reset-after') || 1) * 1000));
    }
    return res.status === 204 ? null : res.json();
  }
  throw new Error(`디스코드 ${where} → 재시도 한도 초과`);
}

// ── GitHub REST ─────────────────────────────────────────────────
export const ghToken = () => process.env.GH_TOKEN || process.env.GITHUB_TOKEN || '';
export const repoName = cfg => process.env.GITHUB_REPOSITORY || cfg.repo;

export async function gh(route, { method = 'GET', body } = {}) {
  const token = ghToken();
  if (!token) throw new Error('GH_TOKEN이 없습니다');
  const base = process.env.GITHUB_API_URL || 'https://api.github.com';
  const where = `${method} ${route.split('?')[0].replace(/\/\d+/g, '/:n')}`;
  for (let attempt = 0; attempt < 4; attempt++) {
    const res = await fetch(base + route, {
      method,
      headers: {
        Accept: 'application/vnd.github+json',
        'X-GitHub-Api-Version': '2022-11-28',
        Authorization: `Bearer ${token}`,
        'User-Agent': 'lm27-discord-bot',
        ...(body ? { 'Content-Type': 'application/json' } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status >= 500 || (res.status === 403 && res.headers.get('x-ratelimit-remaining') === '0')) {
      await sleep(2000 * (attempt + 1));
      continue;
    }
    if (!res.ok) {
      const e = new Error(`GitHub ${where} → ${res.status}`);
      e.status = res.status;
      throw e;
    }
    return res.status === 204 ? null : res.json();
  }
  throw new Error(`GitHub ${where} → 재시도 한도 초과`);
}

// 공개 이슈에 들어갈 글 정리: GitHub 멘션(@이름) 알림 막기, 숨은 표시(<!-- -->) 흉내 막기
export function cleanForGitHub(s) {
  return String(s ?? '')
    .replace(/<!--|-->/g, '')
    .replace(/@/g, '＠')
    .replace(/\r/g, '')
    .trim();
}

export const KST = 9 * 3600e3;
export function kstLabel(ms, withTime = true) {
  const d = new Date(ms + KST).toISOString();
  return withTime ? `${d.slice(5, 10).replace('-', '/')} ${d.slice(11, 16)}` : d.slice(0, 10);
}
