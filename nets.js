'use strict';

// Everything that differs between the networks: names, icons, links and players.
// api: the player can be started, paused and muted by the app. The others start only when their own play button is tapped.

const TIKTOK = 'https://www.tiktok.com';
const YOUTUBE = 'https://www.youtube.com';

const NETS = {
  tiktok: {
    name: 'טיקטוק', api: true,
    icon: '<path d="M14 4v10.5a3.8 3.8 0 1 1-3.8-3.8M14 4c.3 2.7 2 4.4 4.700 4.700"/>',
    // Without autoplay=1 the player shows a still picture and ignores commands until it is touched.
    player: (v) => `${TIKTOK}/player/v1/${v.id}?autoplay=1&controls=1&fullscreen_button=0&timestamp=0&play_button=0&loop=1&rel=0&muted=1&description=0&music_info=0&native_context_menu=0`,
    pageUrl: (h) => `${TIKTOK}/@${h}`,
    widget: (h) => `${TIKTOK}/embed/@${h}`,
  },
  youtube: {
    name: 'יוטיוב', api: true,
    icon: '<rect x="3" y="6" width="18" height="12.500" rx="3.500"/><path d="M10.500 9.700v5l4.200-2.500z"/>',
    player: (v) => `${YOUTUBE}/embed/${v.id}?enablejsapi=1&autoplay=1&mute=1&playsinline=1&loop=1&playlist=${v.id}&rel=0&fs=0&iv_load_policy=3&hl=he&origin=${encodeURIComponent(location.origin)}`,
    pageUrl: (h) => `${YOUTUBE}/${h}`,
  },
  instagram: {
    name: 'אינסטגרם',
    icon: '<rect x="4" y="4" width="16" height="16" rx="4.500"/><circle cx="12" cy="12" r="3.700"/><path d="M16.500 7.500h.01"/>',
    player: (v) => `https://www.instagram.com/reel/${v.id}/embed/`,
    pageUrl: (h) => `https://www.instagram.com/${h}/`,
    widget: (h) => `https://www.instagram.com/${h}/embed/`,
  },
  facebook: {
    name: 'פייסבוק',
    icon: '<path d="M15.500 4.500h-1.500a3 3 0 0 0-3 3V20M8 12h6.500"/>',
    player: (v) => `https://www.facebook.com/plugins/video.php?href=${encodeURIComponent(v.url)}&show_text=false&width=${Math.min(innerWidth, 560)}`,
    pageUrl: (h) => `https://www.facebook.com/${h}`,
  },
  x: {
    name: 'X',
    icon: '<path d="M5 5l14 14M19 5L5 19"/>',
    player: (v) => `https://platform.twitter.com/embed/Tweet.html?id=${v.id}&theme=dark&lang=he&dnt=true`,
    pageUrl: (h) => `https://x.com/${h}`,
  },
  vimeo: {
    name: 'Vimeo',
    icon: '<path d="M4 8.500l2.500-2c2-1 2.500 1.500 3 4.500s1.200 5 2 5c1 0 3-3 3.200-4.500.2-1.300-.7-1.500-1.700-1 1-3.500 5.500-5 6-2 .5 3.500-5 11-8.500 11"/>',
    player: (v) => `https://player.vimeo.com/video/${v.id}?playsinline=1&loop=1&dnt=1`,
    pageUrl: (h) => `https://vimeo.com/${h}`,
  },
};

function netIcon(net) {
  return `<svg viewBox="0 0 24 24" aria-hidden="true">${NETS[net].icon}</svg>`;
}

/* ---------- links ---------- */

const HOST = '(?:^|[/\\s.])';
const link = (pattern) => new RegExp(HOST + pattern, 'i');

// Each pattern gives the creator (when the link tells) and the video's number. Order matters: videos before pages.
const VIDEO_LINKS = [
  ['tiktok', link('tiktok\\.com/(?:@([\\w.-]*)/)?(?:video|photo|player/v1|embed(?:/v2)?)/(\\d{15,21})')],
  ['youtube', link('(?:youtube(?:-nocookie)?\\.com/(?:shorts/|embed/|live/|watch\\?(?:[^#\\s]*&)?v=)|youtu\\.be/)()([\\w-]{11})(?![\\w-])')],
  ['instagram', link('instagram\\.com/(?:([\\w.]+)/)?(?:reels?|p|tv)/([\\w-]{6,})')],
  ['facebook', link('facebook\\.com/(?:([^/?#\\s]+)/videos/(?:[^/?#\\s]+/)?|reel/|watch/?\\?(?:[^#\\s]*&)?v=|video\\.php\\?v=)(\\d{6,})')],
  ['x', link('(?:x|twitter)\\.com/(\\w+)/status/(\\d{2,20})')],
  ['vimeo', link('vimeo\\.com/(?:video/)?()(\\d{5,})')],
];
const PAGE_LINKS = [
  ['tiktok', link('tiktok\\.com/@([\\w.-]+)/?(?:[?#]|\\s|$)')],
  ['youtube', link('youtube\\.com/(@[^/?#\\s]+|channel/UC[\\w-]{22}|(?:c|user)/[^/?#\\s]+)')],
  ['instagram', link('instagram\\.com/([\\w.]+)/?(?:reels/?)?(?:[?#]|\\s|$)')],
  ['facebook', link('facebook\\.com/(profile\\.php\\?id=\\d+|p/[^/?#\\s]+|[\\w.-]+)/?(?:(?:reels|videos)/?)?(?:[?#]|\\s|$)')],
  ['x', link('(?:x|twitter)\\.com/(\\w+)/?(?:[?#]|\\s|$)')],
];
const NOT_PAGES = /^(?:reels?|p|explore|share|watch|home|video|login|intent|search)$/i;

function videoUrl(net, id, author, text) {
  if (net === 'tiktok') return `${TIKTOK}/@${author}/video/${id}`;
  if (net === 'youtube') return `${YOUTUBE}/shorts/${id}`;
  if (net === 'instagram') return `https://www.instagram.com/reel/${id}/`;
  if (net === 'x') return `https://x.com/${author}/status/${id}`;
  if (net === 'vimeo') return `https://vimeo.com/${id}`;
  if (author) return `https://www.facebook.com/${author}/videos/${id}/`;
  return /\/reel\//i.test(text) ? `https://www.facebook.com/reel/${id}/` : `https://www.facebook.com/watch/?v=${id}`;
}

function makePage(net, handle) {
  let name = handle;
  try { name = decodeURIComponent(handle); } catch { /* keep as is */ }
  return { kind: 'page', net, handle: name, key: `${net}:page:${name.toLowerCase()}`, url: NETS[net].pageUrl(name) };
}

// Recognizes a link to a video or to a page, from any supported network.
function parseLink(text) {
  text = String(text).trim();
  if (hiddenLink(text)) return null;
  for (const [net, pattern] of VIDEO_LINKS) {
    const m = text.match(pattern);
    if (!m) continue;
    const author = m[1] || '';
    return { kind: 'video', net, id: m[2], author, key: `${net}:${m[2]}`, url: videoUrl(net, m[2], author, text) };
  }
  for (const [net, pattern] of PAGE_LINKS) {
    const m = text.match(pattern);
    if (m && !NOT_PAGES.test(m[1])) return makePage(net, m[1]);
  }
  return null;
}

// A page can also be typed as a plain name, once its network is known.
function parseName(text, net) {
  const name = String(text).trim().replace(/^@/, '');
  if (!name || /[\s/?#]/.test(name)) return null;
  if (net !== 'youtube' && !/^[\w.-]+$/.test(name)) return null;
  return makePage(net, net === 'youtube' ? `@${name}` : name);
}

// Links copied in the apps are sometimes short, and don't say which video they lead to.
function hiddenLink(text) {
  const m = String(text).match(/(?:https?:\/\/)?((?:(?:vm|vt)\.tiktok\.com|(?:www\.)?tiktok\.com\/t)\/[\w-]+)/i);
  if (m) return { net: 'tiktok', url: `https://${m[1]}/` };
  if (/instagram\.com\/share\//i.test(text)) return { net: 'instagram' };
  if (/fb\.watch\/|facebook\.com\/share\//i.test(text)) return { net: 'facebook' };
  return null;
}
async function resolveShort(short) {
  if (short.net !== 'tiktok') return null;
  try {
    const data = await (await fetch(`${TIKTOK}/oembed?url=${encodeURIComponent(short.url)}`)).json();
    if (!/^\d{15,21}$/.test(data.embed_product_id)) return null;
    const author = /@([\w.-]+)/.exec(data.author_url || '')?.[1] || '';
    return parseLink(`tiktok.com/@${author}/video/${data.embed_product_id}`);
  } catch { return null; }
}

// Who made a video and what it is called. TikTok and YouTube tell, the others don't.
async function lookUp(video) {
  const base = { tiktok: `${TIKTOK}/oembed?`, youtube: `${YOUTUBE}/oembed?format=json&` }[video.net];
  if (!base) return { author: video.author, title: '' };
  try {
    const res = await fetch(`${base}url=${encodeURIComponent(video.url)}`, { signal: AbortSignal.timeout(5000) });
    const data = await res.json();
    return { author: video.author || parseLink(data.author_url)?.handle || '', title: data.title || '' };
  } catch { return { author: video.author, title: '' }; }
}

/* ---------- players ---------- */

// Commands are 'play', 'pause', 'mute' and 'unMute'. What the players report is translated to:
// ready, state (0 ended, 1 playing, 2 paused, 3 loading), muted, error.
const PLAYERS = {
  tiktok: {
    origin: TIKTOK,
    send: (frame, type) => frame.contentWindow.postMessage({ 'x-tiktok-player': true, type }, TIKTOK),
    read(data) {
      if (!data['x-tiktok-player']) return [];
      if (data.type === 'onPlayerReady') return [['ready']];
      if (data.type === 'onStateChange') return [['state', data.value]];
      if (data.type === 'onMute') return [['muted', Boolean(data.value)]];
      if (data.type === 'onPlayerError') return [['error', data.value?.errorCode]];
      return [];
    },
  },
  youtube: {
    origin: YOUTUBE,
    send(frame, type) {
      const func = { play: 'playVideo', pause: 'pauseVideo' }[type] || type;
      frame.contentWindow.postMessage(JSON.stringify({ event: 'command', func, args: [], id: 1, channel: 'widget' }), YOUTUBE);
    },
    // YouTube reports nothing until it is told that someone is listening.
    greet: (frame) => frame.contentWindow?.postMessage(JSON.stringify({ event: 'listening', id: 1, channel: 'widget' }), YOUTUBE),
    read(data, slide) {
      if (data.event === 'onReady') return [['ready']];
      if (data.event === 'onError') return [['error', data.info]];
      if (data.event !== 'infoDelivery' || !data.info) return [];
      const news = [];
      const { muted, playerState } = data.info;
      if (typeof muted === 'boolean' && muted !== slide.muted && slide.ready) news.push(['muted', muted]);
      if (typeof playerState === 'number' && playerState !== slide.state) news.push(['state', playerState]);
      return news;
    },
  },
};

/* ---------- when a video was published ---------- */

// TikTok, Instagram and X hide the time inside the video's number. For the others it comes from the list.
function timeOf(video) {
  try {
    if (video.net === 'tiktok') return Number(BigInt(video.id) >> 32n) * 1000;
    if (video.net === 'x') return Number(BigInt(video.id) >> 22n) + 1288834974657;
    if (video.net === 'instagram') {
      const letters = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';
      const number = [...video.id.slice(0, 11)].reduce((sum, c) => sum * 64n + BigInt(letters.indexOf(c)), 0n);
      return Number(number >> 23n) + 1314220021721;
    }
  } catch { /* unknown */ }
  return 0;
}

function ageText(at) {
  if (!at) return 'תאריך לא ידוע';
  const minutes = Math.floor((Date.now() - at) / 6e4);
  const say = (n, one, two, many) => `לפני ${n === 1 ? one : n === 2 ? two : `${n} ${many}`}`;
  if (minutes < 1) return 'עכשיו';
  if (minutes < 60) return say(minutes, 'דקה', 'שתי דקות', 'דקות');
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return say(hours, 'שעה', 'שעתיים', 'שעות');
  const days = Math.floor(hours / 24);
  if (days < 7) return say(days, 'יום', 'יומיים', 'ימים');
  if (days < 30) return say(Math.floor(days / 7), 'שבוע', 'שבועיים', 'שבועות');
  if (days < 365) return say(Math.floor(days / 30), 'חודש', 'חודשיים', 'חודשים');
  return say(Math.floor(days / 365), 'שנה', 'שנתיים', 'שנים');
}
