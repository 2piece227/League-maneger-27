// 1) 수집: 정해 둔 채널의 지난 하루 메시지를 디스코드 REST로 모은다.
//    창은 실행 시각이 아니라 날짜 경계(전날 09:00 ~ 오늘 09:00 KST) → 크론이 늦어도 겹치거나 빠지지 않는다.
//    포럼(미디어) 채널이면 그 채널의 스레드(글)도 읽는다. 스크린샷은 메모리에만 받아 Claude에 넘기고 디스크에 쓰지 않는다.

import { discord, log, sleep } from './lib.mjs';

const DISCORD_EPOCH = 1420070400000n;
export const snowflakeFromMs = ms => (BigInt(Math.floor(ms)) - DISCORD_EPOCH) << 22n;
export const msFromSnowflake = id => Number((BigInt(id) >> 22n) + DISCORD_EPOCH);

// now 기준 가장 최근의 hourKST 시(경계) = end, 그 24시간 전 = start
export function dayWindow(now = Date.now(), hourKST = 9) {
  const KST = 9 * 3600e3, DAY = 86400e3;
  const localMidnight = Math.floor((now + KST) / DAY) * DAY;   // KST 자정 (KST 기준 ms)
  let end = localMidnight + hourKST * 3600e3 - KST;               // → UTC ms
  if (end > now) end -= DAY;
  return { start: end - DAY, end };
}

const TEXT_TYPES = new Set([0, 5]);                 // 텍스트 · 공지
const THREAD_TYPES = new Set([10, 11, 12]);         // 스레드
const FORUM_TYPES = new Set([15, 16]);              // 포럼 · 미디어
const MESSAGE_TYPES = new Set([0, 19]);             // 일반 · 답장 (입장 알림 같은 시스템 메시지는 뺀다)
const IMAGE_TYPES = new Set(['image/png', 'image/jpeg', 'image/gif', 'image/webp']);

// 한 채널(또는 스레드)의 창 안 메시지. after= 로 오래된 쪽부터 100개씩 넘긴다.
async function readMessages(channelId, start, end) {
  const endId = snowflakeFromMs(end);
  let after = snowflakeFromMs(start) - 1n;
  const out = [];
  for (let page = 0; page < 100; page++) {
    const batch = await discord(`/channels/${channelId}/messages?limit=100&after=${after}`);
    if (!batch?.length) break;
    let maxId = after;
    for (const m of batch) {
      const id = BigInt(m.id);
      if (id > maxId) maxId = id;
      if (id < endId) out.push(m);
    }
    if (batch.length < 100 || maxId >= endId) break;
    after = maxId;
  }
  return out;
}

// 스레드 중 창 안에 마지막 메시지가 있는 것만
const touched = (t, start) => t.last_message_id && msFromSnowflake(t.last_message_id) >= start
  || msFromSnowflake(t.id) >= start;

async function forumThreads(channelId, start) {
  const list = [];
  let before = null;
  for (let page = 0; page < 20; page++) {
    const q = `limit=100${before ? `&before=${encodeURIComponent(before)}` : ''}`;
    const r = await discord(`/channels/${channelId}/threads/archived/public?${q}`);
    const threads = r?.threads ?? [];
    list.push(...threads);
    const last = threads.at(-1)?.thread_metadata?.archive_timestamp;
    if (!r?.has_more || !last || Date.parse(last) < start) break;
    before = last;
  }
  return list;
}

export async function collect(cfg, { now = Date.now() } = {}) {
  const window = process.env.WINDOW_END
    ? { end: Date.parse(process.env.WINDOW_END), start: Date.parse(process.env.WINDOW_END) - 86400e3 }
    : dayWindow(now, cfg.window?.hourKST ?? 9);
  const { start, end } = window;
  const operators = new Set(cfg.discord.operatorIds ?? []);
  const activeByGuild = new Map();
  const raw = [];          // { m, place, channelId }
  let guildId = null, threadsRead = 0;

  for (const ch of cfg.discord.readChannels) {
    const info = await discord(`/channels/${ch.id}`);
    guildId ??= info.guild_id;
    const place = `#${info.name}`;

    if (TEXT_TYPES.has(info.type) || THREAD_TYPES.has(info.type)) {
      for (const m of await readMessages(ch.id, start, end)) raw.push({ m, place, channelId: ch.id });
    } else if (!FORUM_TYPES.has(info.type)) {
      log(`채널 ${ch.id}: 읽을 수 없는 종류(type ${info.type}) → 건너뜀`);
      continue;
    }

    // 스레드: 열린 것(서버 전체 목록에서 이 채널 것만) + 포럼이면 보관된 것까지
    if (!activeByGuild.has(info.guild_id)) {
      const r = await discord(`/guilds/${info.guild_id}/threads/active`).catch(e => {
        log(`열린 스레드 목록 실패 (${e.status ?? '?'}) → 보관된 스레드만 읽음`);
        return { threads: [] };
      });
      activeByGuild.set(info.guild_id, r.threads ?? []);
    }
    const threads = activeByGuild.get(info.guild_id).filter(t => t.parent_id === ch.id);
    if (FORUM_TYPES.has(info.type)) threads.push(...await forumThreads(ch.id, start));
    const seen = new Set();
    for (const t of threads) {
      if (seen.has(t.id) || !touched(t, start)) continue;
      seen.add(t.id);
      threadsRead++;
      const tPlace = `${place} › ${t.name}`;
      for (const m of await readMessages(t.id, start, end)) raw.push({ m, place: tPlace, channelId: t.id });
      await sleep(100);
    }
  }

  // 정리: 시스템 메시지 · 다른 봇 메시지는 빼고, 운영자 메시지는 '약속 찾기'용으로 표시
  const messages = [];
  for (const { m, place, channelId } of raw) {
    if (!MESSAGE_TYPES.has(m.type) || m.author?.bot) continue;
    const images = (m.attachments ?? [])
      .filter(a => IMAGE_TYPES.has((a.content_type || '').split(';')[0]))
      .map(a => ({ url: a.url, type: a.content_type.split(';')[0], size: a.size }));
    const otherFiles = (m.attachments ?? []).length - images.length;
    messages.push({
      id: m.id,
      channelId,
      place,
      authorId: m.author.id,            // 메모리에서만 씀 (Claude에는 가명, 이슈 · 로그에는 넣지 않음)
      operator: operators.has(m.author.id),
      time: msFromSnowflake(m.id),
      content: (m.content || '').slice(0, 4000),
      replyTo: m.message_reference?.message_id ?? null,
      images,
      otherFiles,
    });
  }
  messages.sort((a, b) => a.time - b.time);
  await downloadImages(messages, cfg);
  log(`수집: 메시지 ${messages.length}개 (운영자 ${messages.filter(m => m.operator).length}) · 스레드 ${threadsRead}개 · 이미지 ${messages.reduce((n, m) => n + m.images.filter(i => i.data).length, 0)}장`);
  return { window, guildId, messages, threadsRead };
}

// 스크린샷 내려받기 (플레이어 메시지 우선, 최대 maxImages장). 실패한 것은 조용히 뺀다.
async function downloadImages(messages, cfg) {
  const max = cfg.discord.maxImages ?? 10;
  const maxBytes = cfg.discord.maxImageBytes ?? 3_500_000;
  const queue = messages.filter(m => !m.operator).flatMap(m => m.images)
    .filter(i => !i.size || i.size <= maxBytes).slice(0, max);
  for (const img of queue) {
    try {
      const res = await fetch(img.url);
      if (!res.ok) continue;
      const buf = Buffer.from(await res.arrayBuffer());
      if (buf.length > maxBytes) continue;
      img.data = buf.toString('base64');
    } catch { /* 건너뜀 */ }
  }
}
