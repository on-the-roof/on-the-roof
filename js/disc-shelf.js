// 独立选碟层（单排横向空气渐隐长廊 + 极细月光丝线 + 阻尼翻阅手感）
// 左侧：On the Roof 原创（吸入式透明迷你 CD 机交互与站内播放）；右侧：收藏专辑（跳转 Apple Music）

// 排列规则：自制碟固定第一；facing 标记置顶的碟，正面朝外，按数组顺序排；
// 其余收藏立在右侧 CD 架上，只露侧脊，按地区（日本 → 华语 → 西洋 → 电影原声）分段，段内按发行年份。
// year：原版发行年份（Apple Music 上的重制版日期不算）。
// appleId：Apple Music 专辑编号；Apple Music 上没有这张专辑时改填 appleArtistId，点击跳到歌手页；appleStore 见 appleHref。
// cover：封面地址；Apple Music 上没有的封面存到 assets/covers/，没有封面的收藏会显示只有歌手和专辑名的素封面。
// discTone：碟面的两个颜色，取自封面。note：悬停时在封面上浮现的一句话（英文短评，两三行内；作品名可用 <i> 标斜体）；留空则不显示
const EP01 = "https://media.ontheroof.me/music/tuesday-at-ten";

const DEMO_DISCS = [
  // —— 自制碟（只放一张）：首张 EP《Tuesday at Ten》，音频托管在 media.ontheroof.me（不进 git），曲目与时长以 MUSIC_PLAN.md 为准 ——
  {
    id: "tuesday-at-ten",
    kind: "original",
    note: "A Tuesday. Ten in the morning. Nowhere I have to be.",
    title: "Tuesday at Ten",
    artist: "On the Roof",
    year: "2026",
    cover: "assets/covers/tuesday-at-ten.webp",
    // 封面《闻秋》沿用白猫与西湖原画，播放时的蓝金盘面独立保留。
    coverGradient: "linear-gradient(170deg, #1d6fdc 0%, #4a9ff0 46%, #a9d8f6 70%, #f2c94c 100%)",
    discArt: "linear-gradient(145deg, #1a5cc4 0%, #2f82e0 42%, #d9b03c 78%, #f2cf62 100%)", // 不要接近天色的浅蓝段：碟露在晴空前，浅蓝会和天融在一起
    tracks: [
      { id: "01", title: "Twenty Years of This Lake", duration: 184, audio: `${EP01}/01-twenty-years-of-this-lake.m4a`,
            scene: { hour: 10, weather: "clear" } },
      { id: "02", title: "Tuesday Afternoon", duration: 198, audio: `${EP01}/02-tuesday-afternoon.m4a`,
            scene: { hour: 14.5, weather: "clear" } },
      { id: "03", title: "All the Springs I Missed", duration: 187, audio: `${EP01}/03-all-the-springs-i-missed.m4a`,
            scene: { sunAlt: 10, weather: "cloudy" } },
      { id: "04", title: "Parting Clouds", duration: 213, audio: `${EP01}/04-parting-clouds.m4a`,
            scene: { sunAlt: 2, weather: "rain", cues: [{ atSec: 95, weather: "cloudy" }, { atSec: 150, weather: "clear" }] } },
      { id: "05", title: "The Rest, Tomorrow", duration: 169, audio: `${EP01}/05-the-rest-tomorrow.m4a`,
            scene: { hour: 22, weather: "clear" } },
    ],
  },

  // —— 置顶 ——
  { id: "zimmer-interstellar", facing: true, discTone: ["#67767e", "#c7d6dc"], kind: "collection", note: "The music is the picture. My number one score.", title: "Interstellar", artist: "Hans Zimmer", year: "2014",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/f4/5b/73/f45b735a-8d7a-9713-b217-0f8e1593c28b/794043201943.jpg/600x600bb.jpg", appleId: "1533983552" },
  { id: "utada-first-love", facing: true, discTone: ["#161313", "#be9d90"], kind: "collection", note: "My first Utada album, bought in college. Still the best there is.", title: "First Love", artist: "Hikaru Utada", year: "1999",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/77/67/00/77670013-e2ed-437a-dc30-e9cb74056cbe/00600406427052.rgb.jpg/600x600bb.jpg", appleId: "1440763349" },
  { id: "one-fine-spring-day", facing: true, discTone: ["#342e2b", "#8d8575"], kind: "collection", note: "The first Korean film score I ever bought. Delicate, start to finish.", title: "One Fine Spring Day", artist: "Cho Sung-woo", year: "2001",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/29/64/64/296464cc-7e5b-7501-2a6f-9727d4454925/8809856795359.jpg/600x600bb.jpg", appleId: "1618391973", appleStore: "cn" },
  { id: "sakamoto-opus", facing: true, discTone: ["#060505", "#151414"], kind: "collection", note: "I played it countless times but never owned it. This one is for the master.", title: "Opus", artist: "Ryuichi Sakamoto", year: "2024",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/b9/7a/02/b97a0206-d37b-43c8-dda3-6f9795f8e00c/196872221275.jpg/600x600bb.jpg", appleId: "1753124262" },
  { id: "horner-legends-of-the-fall", facing: true, discTone: ["#1c0c10", "#94614a"], kind: "collection", note: "No score leaves me calmer than this one.", title: "Legends of the Fall", artist: "James Horner", year: "1995",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/10/9f/22/109f2277-09a0-fc55-3d60-1b3ca205d83a/mzi.slmfckvm.jpg/600x600bb.jpg", appleId: "158599719" },
  { id: "xjapan-blue-blood", facing: true, discTone: ["#005aa8", "#95807b"], kind: "collection", note: "The most lyrical rock band I know. I still miss them.", title: "BLUE BLOOD", artist: "X JAPAN", year: "1989",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/67/93/62/6793629a-6dd2-7a31-897b-16705035bc97/4582290386072.jpg/600x600bb.jpg", appleId: "1536880970" },
  { id: "faye-sky", facing: true, discTone: ["#745e65", "#d8e1ef"], kind: "collection", note: "Of all her albums, this is the one I love most.", title: "天空", artist: "王菲", year: "1994",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/4e/32/27/4e3227be-806c-6609-e43c-c08899368a2d/06UMGIM45206.rgb.jpg/600x600bb.jpg", appleId: "1443363496" },

  // —— CD 架 · 日本 ——
  { id: "globe-globe", discTone: ["#130e1f", "#7e7999"], kind: "collection", note: "Komuro showed me dance music could carry a real melody.", title: "globe", artist: "globe", year: "1996",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/f5/c8/2d/f5c82d29-6c5c-b257-ea79-ade98601ee0f/s05.tbydvsua.jpg/600x600bb.jpg", appleId: "75074399" },
  { id: "fukuyama-sakurazaka", discTone: ["#82807b", "#d1cec6"], kind: "collection", note: "One song, and spring comes back.", title: "桜坂", artist: "Masaharu Fukuyama", year: "2000",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music128/v4/d5/74/74/d574742c-502e-a528-a781-999107ea0598/00600406445780.rgb.jpg/600x600bb.jpg", appleId: "1444884294" },
  { id: "misia-remix-2002", discTone: ["#eeeeea", "#ffffff"], kind: "collection", note: "Her voice survives every remix.", title: "MISIA REMIX 2002 WORLD PEACE", artist: "MISIA", year: "2001",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/19/2b/0d/192b0da7-6624-e158-1a77-8b15d1733a6b/jacket_BVXX00941B00Z_550.jpg/600x600bb.jpg", appleId: "1536023971", appleStore: "cn" },
  { id: "miki-imai-song-book", discTone: ["#f4f8ec", "#ffffff"], kind: "collection", note: "One of my favorite tribute albums.", title: "Miki Imai Song Book -Take Me To The Sunshine-", artist: "Various Artists", year: "2006",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music/c6/9d/99/mzi.aexarite.jpg/600x600bb.jpg", appleId: "129059782" },
  { id: "utada-fantome", discTone: ["#2d2724", "#eff0f3"], kind: "collection", note: "Quieter and older than <i>First Love</i>. Braver, too.", title: "Fantôme", artist: "Hikaru Utada", year: "2016",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music221/v4/33/c7/f7/33c7f769-589b-9c48-fe2f-e2d0a4781ec4/16UMGIM59612.rgb.jpg/600x600bb.jpg", appleId: "1428766398" },
  { id: "lisa-lander", discTone: ["#2e2144", "#f47468"], kind: "collection", note: "I bought it for <i>Homura</i>. And even more for Rengoku.", title: "LANDER", artist: "LiSA", year: "2022",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/31/b7/6d/31b76dd3-5fef-180e-bbe6-7d4880227ccd/4547366588255.jpg/600x600bb.jpg", appleId: "1647502606" },

  // —— CD 架 · 华语 ——
  { id: "tom-chang-sea", discTone: ["#413029", "#c78c49"], kind: "collection", note: "Everyone sang it. He sang it best.", title: "大海", artist: "张雨生", year: "1992",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music/bb/cd/8d/mzi.wnkiqjca.jpg/600x600bb.jpg", appleId: "202968029" },
  { id: "jeff-chang-tolerance", discTone: ["#505f77", "#abbdd9"], kind: "collection", note: "A voice that forgives everything.", title: "宽容", artist: "张信哲", year: "1995",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/42/c0/4f/42c04fa0-c293-c107-cb81-423a678ecb99/4894859313772.jpg/600x600bb.jpg", appleId: "1622573549", appleStore: "cn" },
  { id: "jacky-snow-wolf-lake", discTone: ["#5d2d39", "#785657"], kind: "collection", note: "My favorite Jacky album is actually his musical.", title: "雪狼湖", artist: "张学友", year: "1997",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/f3/ac/83/f3ac8355-bde2-282e-181e-66b03650d4fa/00602488995474.rgb.jpg/600x600bb.jpg", appleId: "1444026536" },
  { id: "shunza-home", discTone: ["#0a0e0a", "#435440"], kind: "collection", note: "Still the best song about going home.", title: "回家", artist: "顺子", year: "1997",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music6/v4/3d/20/78/3d2078a2-c02c-2e49-b91c-4ee7f6a95a0e/dj.vhalmeqf.jpg/600x600bb.jpg", appleId: "156209178" },
  { id: "jay-jay", discTone: ["#1b2031", "#d3a68a"], kind: "collection", note: "Where it all started.", title: "杰伦", artist: "周杰伦", year: "2000",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/60/4c/f3/604cf3da-2be3-f55e-9b6d-cf0792d9d870/JAY.jpg/600x600bb.jpg", appleId: "535790918" },
  { id: "jay-fantasy", discTone: ["#3b1919", "#b15832"], kind: "collection", note: "Every song a different world.", title: "范特西", artist: "周杰伦", year: "2001",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music124/v4/a4/f2/f0/a4f2f0d4-cc80-d1a0-7f20-a0cc842a523c/JAY.jpg/600x600bb.jpg", appleId: "535739206" },
  { id: "kit-chan-reinterpreting", discTone: ["#171616", "#a5a5a5"], kind: "collection", note: "Old songs, translated into her voice.", title: "重译", artist: "陈洁仪", year: "2001",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music112/v4/ba/74/8b/ba748b75-1543-00f4-0496-b2a1882a3282/cover.jpg/600x600bb.jpg", appleId: "1641042790" },
  { id: "jay-eight-dimensions", discTone: ["#0d100b", "#e0a770"], kind: "collection", note: "Three albums, three years. I bought every one.", title: "八度空间", artist: "周杰伦", year: "2002",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/96/c8/a1/96c8a1d8-8077-b8a7-8600-80b2abf1fe20/JAY.jpg/600x600bb.jpg", appleId: "536161722" },

  // —— CD 架 · 西洋 ——
  { id: "mckennitt-book-of-secrets", discTone: ["#4d2c19", "#a27136"], kind: "collection", note: "The Celtic record I love most.", title: "The Book of Secrets", artist: "Loreena McKennitt", year: "1997",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/66/f7/bd/66f7bd84-2598-51b7-399d-e163b2349a0b/00602537646500.rgb.jpg/600x600bb.jpg", appleId: "1440855447" },
  { id: "norah-come-away", discTone: ["#010001", "#87717e"], kind: "collection", note: "Warm, unhurried, never trying too hard.", title: "Come Away With Me", artist: "Norah Jones", year: "2002",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music122/v4/a0/a0/8d/a0a08df2-390b-ad05-0d32-6673bcf7a2a9/13UABIM02784.rgb.jpg/600x600bb.jpg", appleId: "1624173298" },

  // —— CD 架 · 电影原声 ——
  { id: "remedios-love-letter", discTone: ["#2a2b23", "#ffffff"], kind: "collection", note: "The first Japanese film score I ever bought. Delicate, like the film.", title: "Love Letter", artist: "REMEDIOS", year: "1995",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music211/v4/0f/9a/c9/0f9ac9a4-f340-bef3-1209-7e0ea0e2b006/NOPA-7360.jpg/600x600bb.jpg", appleId: "1793266738", appleStore: "cn" },
  { id: "horner-titanic", discTone: ["#7f4d5c", "#ece6e6"], kind: "collection", note: "The first soundtrack I ever bought.", title: "Titanic", artist: "James Horner", year: "1997",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music126/v4/ed/9b/75/ed9b75fd-e5af-64aa-1452-4c5390a6991b/5099706321323.jpg/600x600bb.jpg", appleId: "205743706" },
  { id: "zimmer-pearl-harbor", discTone: ["#4c3f41", "#a59a90"], kind: "collection", note: "<i>Tennessee</i> takes me straight back to the film.", title: "Pearl Harbor", artist: "Hans Zimmer", year: "2001",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music125/v4/57/03/4e/57034ee1-2719-51b5-ecfe-b4cc56e6ae10/mzi.szmtwkur.jpg/600x600bb.jpg", appleId: "98416611" },
  { id: "zimmer-black-hawk-down", discTone: ["#1d1511", "#d2aa5d"], kind: "collection", note: "The opening track still gives me chills.", title: "Black Hawk Down", artist: "Hans Zimmer", year: "2002",
    cover: "https://is1-ssl.mzstatic.com/image/thumb/Music115/v4/53/da/ee/53daeeb9-0054-07ae-8f8f-d72a5a700541/00028948173228.rgb.jpg/600x600bb.jpg", appleId: "1434910611" },
];

// 封面实际显示宽度约 152px（2x 屏约 304px），Apple Music 封面取 320 档就够，比 600 档小三分之二、出得更快
function coverSrc(item) {
  return item.cover ? item.cover.replace(/\/600x600bb\.(jpg|png)$/, "/320x320bb.$1") : "";
}

// Apple Music 链接：有专辑编号跳专辑，没有就跳歌手页；geo 域名会自动跳到访客所在地区。
// 个别专辑 geo 认不出地区，会落到 Apple Music 首页或歌手页（如春逝、MISIA），用 appleStore 写死地区
function appleHref(item) {
  if (item.appleId) return `https://geo.music.apple.com/${item.appleStore ? item.appleStore + "/" : ""}album/${item.appleId}`;
  if (item.appleArtistId) return `https://geo.music.apple.com/artist/${item.appleArtistId}`;
  return "";
}

export function initDiscShelf({ onSlotClick, onListeningChange, onPlaybackChange, onOpenChange } = {}) {
  let trackStarted = false; // 下一次同步播放状态时告诉切景：刚开播一首
  const cornerDisc = document.getElementById("cornerDisc");
  const discPill = document.getElementById("discPill");
  const btnDisc = document.getElementById("btnDisc");
  const discPlatter = document.getElementById("discPlatter");
  const discLabel = document.getElementById("discLabel");
  const discArtEl = btnDisc?.querySelector(".disc-art");
  const discControls = document.getElementById("discControls");
  const btnPlayPause = document.getElementById("btnDiscPlayPause");
  const btnNext = document.getElementById("btnDiscNext");
  const btnChevron = document.getElementById("btnDiscChevron");
  const listEl = document.getElementById("discList");
  const listTitleEl = document.getElementById("discListTitle");
  const listTracksEl = document.getElementById("discListTracks");
  const seekEl = document.getElementById("discSeek");
  const seekNowEl = document.getElementById("discSeekNow");
  const seekEndEl = document.getElementById("discSeekEnd");
  const shelf = document.getElementById("discShelf");
  const track = document.getElementById("discShelfTrack");
  const rail = document.getElementById("discRail");
  const railTrack = rail?.querySelector(".disc-rail-track");
  const railThumb = document.getElementById("discRailThumb");
  const hero = document.getElementById("hero");

  if (!cornerDisc || !discPill || !btnDisc || !shelf || !track) return null;

  // 默认液态玻璃胶囊，保留 ?cd=1 裸盘对照
  const cdStyle = new URLSearchParams(window.location.search).get("cd");
  const isBare = cdStyle === "1";
  cornerDisc.classList.toggle("style-pill", !isBare);
  cornerDisc.classList.toggle("style-bare", isBare);

  const reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches || false;

  let isOpen = false;
  let activeAlbum = null; // 当前已装入 CD 机的自制专辑对象
  let trackIndex = 0;
  let playbackState = "idle"; // "idle" | "playing" | "paused"
  let ingestToken = 0;
  let activeFlyingStage = null;
  let seatTimer = 0;
  let swapTimer = 0;
  let isListOpen = false;
  let listedAlbumId = null;

  // 真实音频元素（当曲目配置了 R2 的 audio URL 时自动启用，未配置时走平滑模拟进度）
  let audioEl = null;
  let simElapsed = 0;
  let lastShownSec = -1;

  let isSeeking = false;

  const fmtTime = (sec) => {
    const t = Math.max(0, Math.floor(sec));
    return `${Math.floor(t / 60)}:${String(t % 60).padStart(2, "0")}`;
  };

  const usesRealAudio = () => Boolean(audioEl && currentTrack()?.audio && audioEl.duration > 0);
  const trackDuration = () => (usesRealAudio() ? audioEl.duration : Math.max(30, currentTrack()?.duration || 168));
  const elapsedSec = () => (usesRealAudio() ? audioEl.currentTime : simElapsed);

  // 歌单底部进度条：只在歌单打开时刷新，每秒 4 次足够平顺
  function renderElapsedTime(sec) {
    if (!seekEl || !isListOpen || isSeeking) return;
    const tick = Math.floor(sec * 4);
    if (tick === lastShownSec) return;
    lastShownSec = tick;
    paintSeek(sec);
    seekEl.value = String(sec);
  }

  function paintSeek(sec) {
    const dur = trackDuration();
    seekEl.max = String(dur);
    seekEl.style.setProperty("--p", Math.min(1, sec / dur).toFixed(4));
    seekEl.setAttribute("aria-valuetext", `${fmtTime(sec)} / ${fmtTime(dur)}`);
    if (seekNowEl) seekNowEl.textContent = fmtTime(sec);
    if (seekEndEl) seekEndEl.textContent = fmtTime(dur);
  }

  // 音频 CDN（media.ontheroof.me）不支持 Range 请求：对 Range 也回整文件 200，浏览器因此把直连流判为不可跳转
  // （seekable 恒为 0–0），拖进度条会跳回开头。对策：每首开播时后台把整首取进内存（3–4 MB），
  // 拖动时改从内存里的 Blob 播放，Blob 可任意跳转；没取完就先停在目标处等，取完立刻跳过去。
  const seekableUrls = new Map(); // 线上地址 → Promise<blob: 地址>
  const readyBlobUrls = new Map(); // 线上地址 → 已取好的 blob: 地址
  let pendingSeekToken = 0;
  let pendingSeekSec = null; // 等整首取好期间，进度条停在用户拖到的位置

  function fetchSeekable(url) {
    if (!seekableUrls.has(url)) {
      const p = fetch(url, { mode: "cors" })
        .then((r) => (r.ok ? r.blob() : Promise.reject(new Error(String(r.status)))))
        .then((b) => {
          const blobUrl = URL.createObjectURL(b);
          readyBlobUrls.set(url, blobUrl);
          return blobUrl;
        })
        .catch((err) => {
          seekableUrls.delete(url); // 失败了下次再试
          throw err;
        });
      seekableUrls.set(url, p);
    }
    return seekableUrls.get(url);
  }

  function isSeekable(sec) {
    const r = audioEl.seekable;
    for (let i = 0; i < r.length; i++) if (sec >= r.start(i) && sec <= r.end(i)) return true;
    return false;
  }

  async function seekTo(sec) {
    const tr = currentTrack();
    if (audioEl && tr?.audio && audioEl.dataset.src === tr.audio) {
      simElapsed = sec; // 换源的一瞬间 duration 还读不到，进度先按目标时间显示
      if (isSeekable(sec)) {
        audioEl.currentTime = sec;
        fadeInAudio();
      } else {
        const token = ++pendingSeekToken;
        pendingSeekSec = sec;
        audioEl.pause(); // 等待期间别让旧位置继续往下播
        discPill.classList.add("is-buffering");
        try {
          const blobUrl = await fetchSeekable(tr.audio);
          if (token !== pendingSeekToken || currentTrack() !== tr) return; // 期间切了歌或又拖了一次
          if (audioEl.src !== blobUrl) {
            audioEl.src = blobUrl;
            await new Promise((res) => audioEl.addEventListener("loadedmetadata", res, { once: true }));
            if (token !== pendingSeekToken || currentTrack() !== tr) return;
          }
          audioEl.currentTime = sec;
          if (playbackState === "playing") await audioEl.play().catch(() => {});
          fadeInAudio();
        } catch {
          audioEl.currentTime = sec; // 取不到整首就退回直接跳（可能仍回到开头）
        } finally {
          if (token === pendingSeekToken) {
            pendingSeekSec = null;
            discPill.classList.remove("is-buffering");
            if (playbackState === "playing" && audioEl.paused) audioEl.play().catch(() => {});
          }
        }
      }
    } else {
      simElapsed = sec;
    }
    lastShownSec = -1;
    renderElapsedTime(sec);
  }

  // 跳转后声音在 180ms 内轻轻淡入，避免爆音
  function fadeInAudio() {
    const t0 = performance.now();
    audioEl.volume = 0;
    const step = (now) => {
      const k = Math.max(0, Math.min(1, (now - t0) / 180));
      audioEl.volume = k;
      if (k < 1) requestAnimationFrame(step);
    };
    requestAnimationFrame(step);
  }

  // === 物理惯性盘面旋转引擎（缓启加速 / 切歌慢半拍 / 阻尼慢停，永不生硬定格） ===
  let spinAngle = 0;
  let spinOmega = 0; // deg/s
  let targetOmega = 0;
  let spinRaf = 0;
  let lastSpinTs = 0;
  const STEADY_OMEGA = 60; // 6 秒一圈：看得出在转，又不催人

  function currentTrack() {
    if (!activeAlbum) return null;
    const list = activeAlbum.tracks;
    if (Array.isArray(list) && list.length > 0) {
      return list[trackIndex % list.length];
    }
    return { id: "01", title: activeAlbum.title, duration: 168 };
  }

  function stepSpinAndProgress(now) {
    spinRaf = 0;
    if (document.hidden) {
      lastSpinTs = now;
      if (playbackState === "playing" || spinOmega > 0.2) {
        spinRaf = requestAnimationFrame(stepSpinAndProgress);
      }
      return;
    }

    const dt = Math.min(0.06, Math.max(0.004, (now - lastSpinTs) / 1000));
    lastSpinTs = now;

    // 1) 角速度平滑收敛：起转柔和加速，停转带惯性阻尼刹停
    const lerpRate = targetOmega > spinOmega ? 0.045 : 0.05;
    spinOmega += (targetOmega - spinOmega) * (1 - Math.pow(1 - lerpRate, dt * 60));
    if (Math.abs(targetOmega - spinOmega) < 0.12 && targetOmega === 0) {
      spinOmega = 0;
    }

    if (spinOmega > 0.05 && !reducedMotion) {
      spinAngle = (spinAngle + spinOmega * dt) % 360;
      if (discArtEl) {
        discArtEl.style.transform = `rotate(${spinAngle.toFixed(2)}deg)`;
      }
    }

    // 2) 播放进度推进
    if (playbackState === "playing" && activeAlbum) {
      const tr = currentTrack();
      let curSec = 0;
      if (pendingSeekSec !== null) {
        curSec = pendingSeekSec;
      } else if (audioEl && tr?.audio && audioEl.duration > 0) {
        curSec = audioEl.currentTime;
      } else {
        const dur = Math.max(30, tr?.duration || 168);
        simElapsed += dt;
        if (simElapsed >= dur) {
          simElapsed = 0;
          advanceTrack(false);
        }
        curSec = simElapsed;
      }
      renderElapsedTime(curSec);
    }

    if (playbackState === "playing" || spinOmega > 0.05) {
      spinRaf = requestAnimationFrame(stepSpinAndProgress);
    }
  }

  function ensureSpinLoop() {
    if (!spinRaf) {
      lastSpinTs = performance.now();
      spinRaf = requestAnimationFrame(stepSpinAndProgress);
    }
  }

  function pulseSpinForTrackChange() {
    if (reducedMotion) return;
    spinOmega *= 0.3; // 像在找下一首：慢半拍再柔和恢复
    ensureSpinLoop();
  }

  // === 真实音频播放封装（有 tr.audio 时走 Web Audio/HTMLAudio，无 URL 时静默跑进度方便动效联调） ===
  function syncAudioElement() {
    const tr = currentTrack();
    if (!tr || !tr.audio) {
      if (audioEl) {
        audioEl.pause();
      }
      discPill.classList.remove("is-buffering");
      return;
    }

    if (!audioEl) {
      audioEl = new Audio();
      audioEl.crossOrigin = "anonymous";
      audioEl.preload = "auto";
      audioEl.addEventListener("waiting", () => {
        if (playbackState === "playing") {
          discPill.classList.add("is-buffering");
          targetOmega = 0;
        }
      });
      audioEl.addEventListener("playing", () => {
        discPill.classList.remove("is-buffering");
        if (playbackState === "playing") {
          targetOmega = STEADY_OMEGA;
          ensureSpinLoop();
        }
      });
      audioEl.addEventListener("ended", () => {
        if (playbackState === "playing") advanceTrack(false);
      });
    }

    if (audioEl.dataset.src !== tr.audio) {
      pendingSeekToken++; // 切歌作废还没完成的拖动
      pendingSeekSec = null;
      audioEl.src = readyBlobUrls.get(tr.audio) || tr.audio; // 取好过整首就直接用可跳转的内存版
      audioEl.dataset.src = tr.audio;
      audioEl.currentTime = 0;
      fetchSeekable(tr.audio).catch(() => {}); // 后台取整首，供拖动进度条用
    }

    if (playbackState === "playing") {
      discPill.classList.add("is-buffering");
      audioEl.play().catch(() => {
        discPill.classList.remove("is-buffering");
      });
    } else {
      audioEl.pause();
      discPill.classList.remove("is-buffering");
    }
  }

  // === 曲名轻柔纵向翻页替换 ===
  function setLabelText(text, animate = false) {
    if (!discLabel) return;
    if (swapTimer) {
      clearTimeout(swapTimer);
      swapTimer = 0;
    }
    if (!animate || reducedMotion || discLabel.textContent === text) {
      discLabel.classList.remove("is-swapping");
      discLabel.textContent = text;
      return;
    }
    discLabel.classList.add("is-swapping");
    swapTimer = window.setTimeout(() => {
      discLabel.textContent = text;
      discLabel.classList.remove("is-swapping");
      swapTimer = 0;
    }, 180);
  }

  function syncPlayingUI({ animateLabel = false } = {}) {
    const isPlaying = playbackState === "playing";
    const hasDisc = playbackState !== "idle" && Boolean(activeAlbum);
    const tr = currentTrack();

    discPill.dataset.state = playbackState;
    btnDisc.classList.toggle("is-spinning", isPlaying);
    btnDisc.setAttribute("aria-pressed", String(isPlaying));

    if (discControls) {
      setRegionHidden(discControls, !hasDisc);
    }
    if (btnPlayPause) {
      btnPlayPause.setAttribute("aria-label", isPlaying ? "Pause" : "Play");
      btnPlayPause.title = isPlaying ? "Pause" : "Play";
    }

    if (!hasDisc) {
      setLabelText("Listen", animateLabel);
      renderElapsedTime(0);
    } else {
      setLabelText(tr?.title || activeAlbum.title, animateLabel);
    }

    if (hero) {
      hero.classList.toggle("is-listening", isPlaying);
    }

    track.querySelectorAll(".jewel-card").forEach((card) => {
      const isCurrent = Boolean(activeAlbum) && card.dataset.discId === activeAlbum.id;
      card.classList.toggle("is-playing", isCurrent && isPlaying);
      card.classList.toggle("is-loaded", isCurrent);
      const tag = card.querySelector(".jewel-tag");
      if (tag && card.classList.contains("is-original")) {
        if (isCurrent && isPlaying) tag.textContent = "Playing";
        else if (isCurrent && playbackState === "paused") tag.textContent = "Paused";
        else tag.textContent = "▶ Play";
      }
    });

    targetOmega = isPlaying ? STEADY_OMEGA : 0;
    if (isPlaying || spinOmega > 0.05) {
      ensureSpinLoop();
    }
    syncTrackList();
    onListeningChange?.(isPlaying);
    syncAudioElement();
    // trackStarted：这一次是装碟或换了一首（含点同一首重播、播完接上），切景要整首重新进场
    onPlaybackChange?.({ ...getPlayback(), trackStarted });
    trackStarted = false;
  }

  function clearFlyingStage() {
    if (activeFlyingStage) {
      activeFlyingStage.remove();
      activeFlyingStage = null;
    }
    discPill.classList.remove("is-disc-out");
    track.querySelectorAll(".jewel-card.is-ejecting").forEach((c) => {
      c.classList.remove("is-ejecting");
      const peek = c.querySelector(".jewel-peek-disc");
      if (peek) peek.style.visibility = "";
    });
  }

  function triggerSeatBounce() {
    if (seatTimer) clearTimeout(seatTimer);
    discPill.classList.remove("is-seated");
    void discPill.offsetWidth;
    discPill.classList.add("is-seated");
    seatTimer = window.setTimeout(() => {
      discPill.classList.remove("is-seated");
      seatTimer = 0;
    }, 420);
  }

  // 在指定位置生成一张可飞行的整碟：外层管位移与缩放，内层管自转；虹彩面在飞行中渐变成专辑盘面
  function createFlyer(item, peek) {
    const size = peek.offsetWidth;
    const stageEl = peek.parentElement;
    const scale = stageEl ? stageEl.getBoundingClientRect().width / Math.max(1, stageEl.offsetWidth) : 1;
    const pr = peek.getBoundingClientRect();
    const x = pr.left + pr.width / 2;
    const y = pr.top + pr.height / 2;
    const stage = document.createElement("div");
    stage.className = "flying-disc-stage";
    const el = document.createElement("div");
    el.className = "flying-disc";
    el.style.width = el.style.height = `${size}px`;
    el.style.margin = `${-size / 2}px 0 0 ${-size / 2}px`;
    const inner = document.createElement("div");
    inner.className = "flying-disc-inner";
    const art = document.createElement("div");
    art.className = "flying-disc-art";
    if (item.discArt) art.style.background = item.discArt;
    const face = peek.cloneNode(true);
    face.classList.add("flying-disc-face");
    inner.append(art, face);
    el.appendChild(inner);
    stage.appendChild(el);
    document.body.appendChild(stage);
    return { stage, el, inner, art, face, x, y, scale, size };
  }

  // === 装碟：一张碟从头走到尾（从盒中完全抽出 420ms → 浮起 100ms → 直线飞到胶囊圆盘 560ms → 起转） ===
  async function runSlotInSequence(item, cardEl) {
    const token = ++ingestToken;
    clearFlyingStage();
    setListOpen(false);

    const prevAlbum = activeAlbum;
    const isReplacing = Boolean(prevAlbum && prevAlbum.id !== item.id);

    if (reducedMotion) {
      activeAlbum = item;
      trackIndex = 0;
      simElapsed = 0;
      playbackState = "playing";
      trackStarted = true;
      if (discArtEl && item.discArt) discArtEl.style.background = item.discArt;
      setOpen(false);
      onSlotClick?.("in");
      syncPlayingUI({ animateLabel: true });
      return;
    }

    const peek = cardEl?.querySelector(".jewel-peek-disc");
    const EASE = "cubic-bezier(0.37, 0, 0.25, 1)";
    const PULL_MS = 420; // 与 main.css 里 .is-ejecting 的抽碟时长一致：整张碟完全离开盒子才起飞
    const LIFT_MS = 100;
    const FLY_MS = 560;
    const LAND_ANGLE = 120;

    // 1) 碟从盒子右侧抽出；换碟时，胶囊里的旧碟同时原地停转淡出
    cardEl?.classList.add("is-ejecting");
    if (isReplacing) {
      targetOmega = 0;
      onSlotClick?.("eject");
      discPill.classList.add("is-disc-out");
    }
    await new Promise((resolve) => window.setTimeout(resolve, PULL_MS));
    if (token !== ingestToken) return;

    if (peek && discPlatter) {
      // 2) 浮起一小拍，连廊同时淡出；3) 沿直线边飞边缩，落到胶囊圆盘上
      const fl = createFlyer(item, peek);
      activeFlyingStage = fl.stage;
      peek.style.visibility = "hidden";
      setOpen(false);

      const pr = discPlatter.getBoundingClientRect();
      const tx = pr.left + pr.width / 2;
      const ty = pr.top + pr.height / 2;
      const endScale = pr.width / fl.size;
      const total = LIFT_MS + FLY_MS;
      const k = LIFT_MS / total;
      const opts = { duration: total, fill: "forwards" };
      const liftScale = fl.scale * 1.04;
      const at = (x, y, sc) => `translate(${x}px, ${y}px) scale(${sc})`;

      const fly = fl.el.animate(
        [
          { transform: at(fl.x, fl.y, fl.scale), easing: EASE, offset: 0 },
          { transform: at(fl.x, fl.y - 8, liftScale), easing: EASE, offset: k },
          { transform: at(tx, ty, endScale), offset: 1 },
        ],
        opts
      );
      fl.inner.animate([{ transform: "rotate(36deg)" }, { transform: `rotate(${LAND_ANGLE}deg)` }], { ...opts, easing: EASE });
      fl.art.animate([{ opacity: 0, offset: 0 }, { opacity: 0, offset: k }, { opacity: 1, offset: 0.7 }, { opacity: 1, offset: 1 }], opts);
      fl.face.animate([{ opacity: 0.94, offset: 0 }, { opacity: 0.94, offset: k }, { opacity: 0, offset: 0.9 }, { opacity: 0, offset: 1 }], opts);

      try {
        await fly.finished;
      } catch {
        return;
      }
      if (token !== ingestToken) return;

      // 胶囊盘面立刻接上同一角度、同一盘面，飞行碟再轻轻化开，看不出换了一张
      activeFlyingStage = null;
      fl.stage
        .animate([{ opacity: 1 }, { opacity: 0 }], { duration: 160, easing: "ease-out", fill: "forwards" })
        .finished.catch(() => {})
        .finally(() => fl.stage.remove());
    } else {
      setOpen(false);
    }

    clearFlyingStage();
    activeAlbum = item;
    trackIndex = 0;
    simElapsed = 0;
    lastShownSec = -1;
    renderElapsedTime(0);
    spinOmega = 0;
    spinAngle = LAND_ANGLE;
    playbackState = "playing";
    trackStarted = true;
    if (discArtEl) {
      if (item.discArt) discArtEl.style.background = item.discArt;
      discArtEl.style.transform = `rotate(${LAND_ANGLE}deg)`;
      discArtEl.style.transition = "none"; // 落位时不再二次淡入
      window.setTimeout(() => {
        discArtEl.style.transition = "";
      }, 200);
    }
    onSlotClick?.("in");
    triggerSeatBounce();
    syncPlayingUI({ animateLabel: true });
  }

  function togglePlayPause() {
    if (!activeAlbum) return;
    playbackState = playbackState === "playing" ? "paused" : "playing";
    syncPlayingUI({ animateLabel: false });
  }

  function advanceTrack(fromUser = true) {
    const count = activeAlbum?.tracks?.length || 0;
    if (!activeAlbum) return;
    playTrackAt(count > 1 ? (trackIndex + 1) % count : trackIndex, fromUser);
  }

  function playTrackAt(index, fromUser = true) {
    if (!activeAlbum) return;
    trackIndex = index;
    simElapsed = 0;
    lastShownSec = -1;
    renderElapsedTime(0);
    playbackState = "playing";
    trackStarted = true;
    if (fromUser) pulseSpinForTrackChange();
    syncPlayingUI({ animateLabel: true });
  }

  // === 歌单：从胶囊上方升起的曲目页（可与选碟长廊同时开着，与右下角面板互斥） ===
  // 小屏放不下两个，一次只开一个
  const isSmallScreen = () => window.matchMedia("(max-width: 640px), (max-height: 520px)").matches;

  function setListOpen(next) {
    if (!listEl) return;
    const open = Boolean(next && activeAlbum);
    if (isListOpen === open) return;
    isListOpen = open;
    if (open) {
      if (isSmallScreen()) setOpen(false);
      onOpenChange?.(true); // 收起右下角面板
    }
    if (open) {
      lastShownSec = -1;
      renderElapsedTime(elapsedSec());
    }
    listEl.classList.toggle("open", open);
    setRegionHidden(listEl, !open);
    discPill.classList.toggle("list-open", open);
    if (open && !window.matchMedia("(hover: none)").matches) listEl.style.width = `${discPill.offsetWidth}px`;
    syncChevron();
  }

  function syncChevron() {
    if (!btnChevron) return;
    const text = isListOpen ? "Hide track list" : "Show track list";
    btnChevron.setAttribute("aria-expanded", String(isListOpen));
    btnChevron.setAttribute("aria-label", text);
    btnChevron.title = text;
  }

  // 换碟时才重建曲目，切歌只改高亮，避免点击途中节点被替换
  function syncTrackList() {
    if (!listEl || !listTracksEl || !activeAlbum) return;
    if (listedAlbumId !== activeAlbum.id) {
      listedAlbumId = activeAlbum.id;
      if (listTitleEl) listTitleEl.textContent = activeAlbum.title;
      listTracksEl.replaceChildren(
        ...activeAlbum.tracks.map((tr, i) => {
          const row = document.createElement("button");
          row.type = "button";
          row.className = "disc-list-row";
          const cell = (cls, text) => {
            const el = document.createElement("span");
            el.className = cls;
            el.textContent = text;
            return el;
          };
          row.append(
            cell("disc-list-no", tr.id || String(i + 1).padStart(2, "0")),
            cell("disc-list-name", tr.title),
            cell("disc-list-dur", tr.duration ? fmtTime(tr.duration) : "")
          );
          row.addEventListener("click", () => {
            if (i === trackIndex) {
              // 点正在放的这首：音乐不从头来，但画面回到这首的环境（手动调过也一样）
              trackStarted = true;
              if (playbackState === "paused") togglePlayPause();
              else syncPlayingUI();
              return;
            }
            playTrackAt(i);
          });
          const li = document.createElement("li");
          li.appendChild(row);
          return li;
        })
      );
    }
    listEl.dataset.state = playbackState;
    listTracksEl.querySelectorAll(".disc-list-row").forEach((row, i) => {
      row.classList.toggle("is-current", i === trackIndex);
      if (i === trackIndex) row.setAttribute("aria-current", "true");
      else row.removeAttribute("aria-current");
    });
    const toggle = document.getElementById("btnListPlayPause");
    toggle?.setAttribute("aria-label", playbackState === "playing" ? "Pause" : "Play");
  }

  function handleOriginalCardClick(item, cardEl) {
    // 如果点的是当前已装入的同一张专辑：直接切换播放/暂停并收起长廊
    if (activeAlbum && activeAlbum.id === item.id) {
      playbackState = playbackState === "playing" ? "paused" : "playing";
      setOpen(false);
      syncPlayingUI({ animateLabel: false });
      return;
    }
    runSlotInSequence(item, cardEl);
  }

  // === 阻尼惯性滑行状态（鼠标滚轮 / 桌面轻拨拖拽 / 方向键共享同一平滑目标） ===
  let targetScroll = 0;
  let smoothRaf = 0;
  let suppressClick = false;

  let rack = null; // 右侧 CD 架，由 renderCards 创建

  function maxScrollLeft() {
    return Math.max(0, track.scrollWidth - track.clientWidth);
  }

  function clampScroll(v) {
    return Math.max(0, Math.min(maxScrollLeft(), v));
  }

  // 触屏没有悬停：最靠近画面中央的那张显示句子
  function markCenteredCard() {
    if (!window.matchMedia("(hover: none)").matches) return;
    if (rack?.isActive()) {
      track.querySelectorAll(".jewel-card.is-centered").forEach((c) => c.classList.remove("is-centered"));
      return;
    }
    const mid = window.innerWidth / 2;
    let best = null;
    let bestD = Infinity;
    track.querySelectorAll(".jewel-card:not(.flip-card)").forEach((c) => {
      const r = c.getBoundingClientRect();
      const d = Math.abs(r.left + r.width / 2 - mid);
      if (d < bestD) {
        bestD = d;
        best = c;
      }
    });
    track.querySelectorAll(".jewel-card.is-centered").forEach((c) => c !== best && c.classList.remove("is-centered"));
    best?.classList.add("is-centered");
  }
  track.addEventListener("scroll", markCenteredCard, { passive: true });
  track.addEventListener("scroll", () => rack?.onScroll(), { passive: true });

  function updateRail() {
    const maxScroll = maxScrollLeft();
    const hasOverflow = maxScroll > 8;
    track.classList.toggle("is-overflow", hasOverflow);
    markCenteredCard();
    if (!rail || !railThumb) return;

    rail.hidden = !hasOverflow;
    if (!hasOverflow) return;

    const ratio = track.clientWidth / Math.max(1, track.scrollWidth);
    const thumbPct = Math.max(22, Math.min(82, ratio * 100));
    const progress = track.scrollLeft / maxScroll;
    const travelPct = 100 - thumbPct;

    railThumb.style.width = `${thumbPct.toFixed(2)}%`;
    railThumb.style.transform = `translateX(${((progress * travelPct) / thumbPct * 100).toFixed(2)}%)`;
    rail.setAttribute("aria-valuenow", String(Math.round(progress * 100)));
  }

  function stopSmoothScroll() {
    if (smoothRaf) {
      cancelAnimationFrame(smoothRaf);
      smoothRaf = 0;
    }
  }

  // 缓滑动画只认自己写进去的位置：手指、惯性或触控板在中途动了 scrollLeft，就立刻停下、留在用户拖到的地方。
  // 否则动画会每帧把长廊往原目标拽，手机上划回左边时被拉回来，回弹、卡顿、闪动
  function startSmoothScroll() {
    if (smoothRaf) return;
    let lastSet = track.scrollLeft;
    const step = () => {
      if (Math.abs(track.scrollLeft - lastSet) > 2) {
        smoothRaf = 0;
        targetScroll = track.scrollLeft;
        updateRail();
        return;
      }
      const diff = targetScroll - track.scrollLeft;
      if (Math.abs(diff) < 0.4) {
        track.scrollLeft = targetScroll;
        smoothRaf = 0;
        updateRail();
        return;
      }
      track.scrollLeft += diff * 0.11;
      lastSet = track.scrollLeft;
      updateRail();
      smoothRaf = requestAnimationFrame(step);
    };
    smoothRaf = requestAnimationFrame(step);
  }

  function scrollBySmooth(delta) {
    if (!smoothRaf) targetScroll = track.scrollLeft;
    targetScroll = clampScroll(targetScroll + delta);
    startSmoothScroll();
  }

  function scrollToSmooth(nextPos) {
    targetScroll = clampScroll(nextPos);
    startSmoothScroll();
  }

  // 一张正面 CD 的内容：露出的碟 + 盒子封面 + 标题
  function jewelHtml(item, origIndex = 0) {
    const isExternal = item.kind === "collection";
    const origNo = String(origIndex).padStart(2, "0");
    const [toneA, toneB] = item.discTone || ["#8fa0b4", "#dfe6ee"];
    // 找不到封面的收藏：用碟面颜色做一张只有歌手和专辑名的素封面
    const coverHtml = item.cover
      ? `<img class="jewel-cover-img" src="${coverSrc(item)}" alt="${item.title}" loading="lazy" decoding="async" draggable="false">`
      : isExternal
        ? `<div class="jewel-cover-art" style="background: linear-gradient(145deg, ${toneA} 0%, ${toneB} 100%)">
             <span class="jewel-orig-mark">${item.artist}</span>
             <span class="jewel-orig-no">${item.title}</span>
           </div>`
        : `<div class="jewel-cover-art" style="background: ${item.coverGradient}">
             <span class="jewel-orig-mark">ON THE ROOF</span>
             <span class="jewel-orig-no">NO. ${origNo}</span>
           </div>`;

    const discArt = item.discArt || `linear-gradient(145deg, ${toneA} 18%, ${toneB} 80%)`;
    const badgeText = isExternal ? "Play on Apple Music ↗" : "▶ Play";

    return `
      <div class="jewel-float-wrap">
        <div class="jewel-stage">
          <div class="jewel-peek-disc" style="--disc-art: ${discArt}" aria-hidden="true">
            <span class="jewel-peek-hub"></span>
          </div>
          <div class="jewel-case">
            <div class="jewel-spine" aria-hidden="true"></div>
            <div class="jewel-front">
              ${coverHtml}
              ${item.note ? `<div class="jewel-note" style="--tone: ${toneA}" aria-hidden="true"><span>${item.note}</span></div>` : ""}
              <div class="jewel-glare" aria-hidden="true"></div>
            </div>
          </div>
        </div>
        <div class="jewel-meta">
          <div class="jewel-title">
            <span class="jewel-name">${item.title}</span>
            <span class="jewel-action" aria-hidden="true">${isExternal ? "↗" : "▶"}</span>
          </div>
          <div class="jewel-sub">
            <span class="jewel-artist">${item.artist} · ${item.year}</span>
            <span class="jewel-tag">${badgeText}</span>
          </div>
        </div>
      </div>
    `;
  }

  function renderCards() {
    track.innerHTML = "";
    let prevKind = null;
    let origIndex = 0;

    // 没有标 facing 的收藏全部上架；?rack=60 可临时把架子填到 60 张，预览收藏变多后的样子
    const spineItems = DEMO_DISCS.filter((d) => d.kind === "collection" && !d.facing);
    const rackCount = Math.min(300, Number(new URLSearchParams(window.location.search).get("rack")) || spineItems.length);

    DEMO_DISCS.forEach((item, index) => {
      if (spineItems.includes(item)) return;
      if (prevKind === "original" && item.kind !== "original") {
        const divider = document.createElement("div");
        divider.className = "jewel-divider";
        divider.setAttribute("aria-hidden", "true");
        track.appendChild(divider);
      }
      prevKind = item.kind;

      const isExternal = item.kind === "collection";
      if (!isExternal) origIndex++;
      const el = document.createElement(isExternal ? "a" : "button");
      el.className = `jewel-card is-${item.kind}`;
      el.style.setProperty("--float-delay", `${(-index * 1.25).toFixed(2)}s`);
      el.style.setProperty("--float-dur", `${(6.4 + (index % 3) * 0.7).toFixed(2)}s`);
      el.dataset.discId = item.id;
      el.draggable = false;

      if (isExternal) {
        el.href = appleHref(item);
        el.target = "_blank";
        el.rel = "noopener noreferrer";
        el.setAttribute("aria-label", `${item.title} by ${item.artist} — Play on Apple Music`);
      } else {
        el.type = "button";
        el.setAttribute("aria-label", `Play ${item.title}`);
      }

      el.innerHTML = jewelHtml(item, origIndex);

      const onFocusCard = (event) => {
        if (event?.type === "pointerenter" && track.classList.contains("wait-for-pointer")) return;
        track.classList.add("has-focus");
        el.classList.add("is-focused");
      };

      const onBlurCard = () => {
        if (!isOpen || !shelf.classList.contains("original-only")) el.classList.remove("is-focused");
        el.style.setProperty("--rx", "0deg");
        el.style.setProperty("--ry", "0deg");
        el.style.setProperty("--gx", "25%");
        el.style.setProperty("--gy", "18%");
        if (!track.querySelector(".jewel-card.is-focused")) {
          track.classList.remove("has-focus");
        }
      };

      el.addEventListener("pointerenter", onFocusCard);
      el.addEventListener("focus", onFocusCard);
      el.addEventListener("pointerleave", onBlurCard);
      el.addEventListener("blur", onBlurCard);

      el.addEventListener(
        "pointermove",
        (e) => {
          if (!el.classList.contains("is-focused") && !dragMoved) onFocusCard();
          const rect = el.getBoundingClientRect();
          const nx = (e.clientX - rect.left) / Math.max(1, rect.width) - 0.5;
          const ny = (e.clientY - rect.top) / Math.max(1, rect.height) - 0.5;
          el.style.setProperty("--ry", `${(nx * 9).toFixed(2)}deg`);
          el.style.setProperty("--rx", `${(-ny * 7.5).toFixed(2)}deg`);
          el.style.setProperty("--gx", `${(50 + nx * 56).toFixed(1)}%`);
          el.style.setProperty("--gy", `${(36 + ny * 50).toFixed(1)}%`);
        },
        { passive: true }
      );

      el.addEventListener("click", (e) => {
        if (suppressClick) {
          e.preventDefault();
          e.stopPropagation();
          return;
        }
        if (!isExternal) {
          handleOriginalCardClick(item, el);
        }
      });

      track.appendChild(el);
    });

    rack = null;
    if (spineItems.length) {
      rack = createRack(Array.from({ length: rackCount }, (_, i) => spineItems[i % spineItems.length]));
      track.appendChild(rack.el);
    }
  }

  // 浅色侧脊配深字，深色侧脊配白字
  function isLightTone(hex) {
    const [r, g, b] = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
    return r * 0.299 + g * 0.587 + b * 0.114 > 150;
  }

  // CD 架：侧脊朝外立着；划到哪张，哪张就地翻成正面（与前面的 CD 一样），两边的往左右让开
  function createRack(items) {
    const n = items.length;
    const SPINE = 15; // 每张侧脊占宽
    const LEAD = 42; // 架子左侧预留，供左边的侧脊让位
    const SHIFT_L = 60; // 左边让开的距离
    const CARD_L = 48; // 翻正后盒子左缘相对原侧脊左缘的偏移
    const cardW = () => (isSmallScreen() ? 128 : 152);
    const shiftR = () => cardW() - CARD_L + 26 - SPINE; // 右边让开的距离，含露出的碟

    const el = document.createElement("div");
    el.className = "disc-rack";
    el.style.width = `${LEAD + n * SPINE + 115}px`;

    const slots = items.map((item, i) => {
      const tone = item.discTone?.[0] || "#8fa0b4";
      const slot = document.createElement("div");
      slot.className = `spine-slot${isLightTone(tone) ? " is-light" : ""}`;
      slot.style.left = `${LEAD + i * SPINE}px`;
      slot.style.setProperty("--tone", tone);
      slot.setAttribute("aria-hidden", "true");
      slot.innerHTML = `<div class="spine-body"><span class="spine-title">${item.title}</span><span class="spine-artist">${item.artist}</span></div>`;
      el.appendChild(slot);
      return slot;
    });

    // 整排共用一个透明链接，始终指向当前翻正的那张
    const hit = document.createElement("a");
    hit.className = "rack-hit";
    hit.target = "_blank";
    hit.rel = "noopener noreferrer";
    hit.tabIndex = 0;
    hit.draggable = false;
    hit.setAttribute("aria-label", "More CDs");
    el.appendChild(hit);

    let index = -1;
    let pointerX = null;

    function flipOf(i) {
      let flip = slots[i].querySelector(".flip-slot");
      if (!flip) {
        // 第一次划到才生成正面，收藏再多也不会一次拉一堆封面
        flip = document.createElement("div");
        flip.className = "flip-slot";
        flip.innerHTML = `<div class="jewel-card is-collection flip-card">${jewelHtml(items[i]).replace('loading="lazy" ', "")}</div>`;
        slots[i].appendChild(flip);
        void flip.offsetWidth; // 先落定起始角度，首次也能播放翻面
      }
      return flip;
    }

    function select(i) {
      if (i === index) return;
      if (index >= 0) {
        slots[index].classList.remove("is-open");
        slots[index].querySelector(".flip-card")?.classList.remove("is-focused");
      }
      index = i;
      if (i >= 0) {
        const item = items[i];
        const card = flipOf(i).querySelector(".flip-card");
        slots[i].classList.add("is-open");
        card.classList.add("is-focused");
        track.classList.add("has-focus");
        const href = appleHref(item);
        if (href) hit.href = href;
        else hit.removeAttribute("href"); // 找不到链接的碟也可以摆着，只是点了不跳转
        hit.setAttribute("aria-label", `${item.title} by ${item.artist}${href ? " — Play on Apple Music" : ""}`);
      } else {
        hit.removeAttribute("href");
        if (!track.querySelector(".jewel-card.is-focused")) track.classList.remove("has-focus");
      }
      const right = shiftR();
      slots.forEach((slot, k) => {
        const dx = i < 0 || k === i ? 0 : k < i ? -SHIFT_L : right;
        slot.style.transform = dx ? `translateX(${dx}px)` : "";
      });
    }

    // 按落点算该翻哪张：停在翻正的盒子上就不变，越过边缘才轮到旁边那张（按让开后的位置算）
    function indexAt(clientX) {
      const px = clientX - el.getBoundingClientRect().left - LEAD;
      if (index < 0) return px >= 0 && px < n * SPINE ? Math.floor(px / SPINE) : -1;
      const x = index * SPINE;
      if (px < x - SHIFT_L + SPINE * 0.2) return Math.max(0, Math.min(index - 1, Math.floor((px + SHIFT_L) / SPINE)));
      if (px >= x + SPINE + shiftR()) return Math.min(n - 1, Math.floor((px - shiftR()) / SPINE));
      return index;
    }

    function reset() {
      pointerX = null;
      select(-1);
    }

    const onMouse = (e) => {
      if (track.classList.contains("wait-for-pointer")) return;
      if (e.pointerType !== "mouse" || track.classList.contains("is-dragging")) return;
      pointerX = e.clientX;
      select(indexAt(pointerX));
    };
    hit.addEventListener("pointerenter", onMouse);
    hit.addEventListener("pointermove", onMouse, { passive: true });
    hit.addEventListener("pointerleave", (e) => e.pointerType === "mouse" && reset());
    hit.addEventListener("focus", () => hit.matches(":focus-visible") && index < 0 && select(0));
    hit.addEventListener("blur", reset);
    hit.addEventListener("keydown", (e) => {
      const dir = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
      if (!dir) return;
      e.preventDefault();
      e.stopPropagation();
      select(Math.max(0, Math.min(n - 1, index + dir)));
    });
    hit.addEventListener("click", (e) => {
      if (suppressClick) {
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (e.detail === 0) return; // 键盘回车，直接打开
      const i = indexAt(e.clientX);
      if (i < 0) {
        setOpen(false); // 点在架子两侧的留白上，等同点空白处
        return;
      }
      // 触屏没有悬停：第一下翻过来，第二下才打开
      if (i !== index) {
        e.preventDefault();
        select(i);
        const r = el.getBoundingClientRect();
        const mid = r.left + LEAD + i * SPINE - CARD_L + cardW() / 2;
        if (mid < cardW() / 2 + 16 || mid > window.innerWidth - cardW() / 2 - 40) scrollBySmooth(mid - window.innerWidth / 2);
      }
    });

    return {
      el,
      reset,
      isActive: () => index >= 0,
      onScroll: () => pointerX !== null && select(indexAt(pointerX)),
    };
  }

  // CD 架上的碟要悬停翻到正面才生成封面，第一次翻开会空白一下；画廊打开后趁空闲把封面先取好（只取一次）
  let rackCoversPreloaded = false;
  function preloadRackCovers() {
    if (rackCoversPreloaded) return;
    rackCoversPreloaded = true;
    const run = () =>
      DEMO_DISCS.filter((d) => d.kind === "collection" && !d.facing && d.cover).forEach((d) => {
        const img = new Image();
        img.decoding = "async";
        img.src = coverSrc(d);
      });
    (window.requestIdleCallback || ((fn) => setTimeout(fn, 600)))(run);
  }

  // 收起一块区域：焦点若还在里面，先交还给胶囊上的 CD 按钮，再 aria-hidden + inert
  // （直接把含焦点的祖先设 aria-hidden，读屏会丢焦点，Chrome 会报 Blocked aria-hidden）
  function setRegionHidden(el, hidden) {
    if (!el) return;
    if (hidden && el.contains(document.activeElement)) btnDisc.focus({ preventScroll: true });
    el.setAttribute("aria-hidden", String(hidden));
    el.inert = hidden;
  }

  // 介绍只展示原创碟。保留画廊上次翻到的位置，等下次打开完整画廊时恢复。
  let galleryScroll = 0;
  function openOriginal() {
    setOpen(true, { originalOnly: true });
    return originalCard;
  }

  // 左下角的首次提示仍打开完整画廊并推荐原创碟。
  function openInvitation() {
    setOpen(true, { invitation: true });
  }

  function setOpen(next, { invitation = false, originalOnly = false } = {}) {
    if (isOpen === next) return;
    isOpen = next;
    // 淡出期间保持单张布局，避免其余唱片突然闪现。
    if (isOpen && originalOnly !== shelf.classList.contains("original-only")) {
      if (originalOnly) galleryScroll = track.scrollLeft;
      shelf.classList.toggle("original-only", originalOnly);
      updateRail();
      if (!originalOnly) track.scrollLeft = galleryScroll;
    }
    track.classList.toggle("wait-for-pointer", isOpen && (invitation || originalOnly));
    onOpenChange?.(isOpen);
    document.body.classList.toggle("shelf-open", isOpen);
    shelf.classList.toggle("open", isOpen);
    setRegionHidden(shelf, !isOpen);
    discPill.classList.toggle("open", isOpen);
    btnDisc.classList.toggle("open", isOpen);
    btnDisc.setAttribute("aria-expanded", String(isOpen));
    if (hero) {
      hero.classList.toggle("is-shelf-open", isOpen);
    }
    if (isOpen) {
      if (isSmallScreen()) setListOpen(false);
      dismissHint();
      rememberHint();
      if (originalOnly) {
        introPending = false;
        originalCard.classList.remove("intro-wait");
        track.classList.add("has-focus");
        originalCard.classList.add("is-focused");
      } else {
        recommendOriginal(invitation);
        preloadRackCovers();
        requestAnimationFrame(updateRail);
      }
    } else {
      stopRecommendation();
      stopSmoothScroll();
      rack?.reset();
      track.classList.remove("has-focus");
      track.querySelectorAll(".jewel-card.is-focused").forEach((c) => c.classList.remove("is-focused"));
    }
  }

  // 1) 点击左侧 CD 盘面或文字区：
  //    - 未装碟：点整个胶囊都开关选碟长廊
  //    - 已装碟：点圆盘开关长廊；点曲名、箭头及其余空白开关歌单
  //    统一在胶囊上按落点判断，避免点到文字上下或缝隙时误开长廊
  discPill.addEventListener("click", (e) => {
    e.stopPropagation();
    const byKeyboard = e.detail === 0 && e.target === btnDisc;
    const onPlatter = e.detail > 0 && discPlatter && e.clientX <= discPlatter.getBoundingClientRect().right + 3;
    if (playbackState === "idle" || !listEl || byKeyboard || onPlatter) {
      setOpen(!isOpen);
      return;
    }
    if (discControls?.contains(e.target)) return; // 按钮缝隙与时间不响应
    setListOpen(!isListOpen);
  });

  // 进度条：拖动时只预览时间，松手才跳过去
  seekEl?.addEventListener("input", () => {
    isSeeking = true;
    paintSeek(Number(seekEl.value));
  });
  seekEl?.addEventListener("change", () => {
    isSeeking = false;
    seekTo(Number(seekEl.value));
  });
  // 松手后交还焦点，否则 D / C 等快捷键会被输入框吞掉
  seekEl?.addEventListener("pointerup", () => seekEl.blur());

  // 歌单与播放器保持同宽（触屏胶囊太窄，沿用样式表里的宽度）
  const listWidthObserver = new ResizeObserver(() => {
    if (isListOpen && listEl && !window.matchMedia("(hover: none)").matches) {
      listEl.style.width = `${discPill.offsetWidth}px`;
    }
  });
  listWidthObserver.observe(discPill);

  // 点歌单与胶囊以外的任何地方收起歌单；但在长廊里翻阅（拖拽、滑轨、点卡片）时不收
  document.addEventListener("click", (e) => {
    if (!isListOpen || cornerDisc.contains(e.target)) return;
    if (isOpen && (suppressClick || !isShelfBlank(e.target)) && shelf.contains(e.target)) return;
    setListOpen(false);
  });

  function isShelfBlank(el) {
    return el === shelf || el === track || el.classList.contains("disc-shelf-inner");
  }

  document.getElementById("btnListPlayPause")?.addEventListener("click", togglePlayPause);
  document.getElementById("btnListNext")?.addEventListener("click", () => advanceTrack(true));

  btnPlayPause?.addEventListener("click", (e) => {
    e.stopPropagation();
    togglePlayPause();
  });

  btnNext?.addEventListener("click", (e) => {
    e.stopPropagation();
    advanceTrack(true);
  });

  // 2) 点击选碟层空白处缓缓退回天台（拖拽松手后不误关）
  shelf.addEventListener("click", (e) => {
    if (suppressClick || isListOpen) return; // 歌单开着时，这一下只收歌单
    if (isShelfBlank(e.target)) {
      setOpen(false);
    }
  });

  // 3) 键盘 Esc 收起 + 左右方向键平滑翻阅
  window.addEventListener("keydown", (e) => {
    if (e.key === "Escape" && isListOpen) {
      setListOpen(false);
      return;
    }
    if (!isOpen) return;
    if (e.key === "Escape") {
      setOpen(false);
      return;
    }
    const typing = /INPUT|TEXTAREA/.test(e.target?.tagName || "");
    if (typing || e.metaKey || e.ctrlKey || e.altKey) return;
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") stopRecommendation();
    if (e.key === "ArrowRight") {
      e.preventDefault();
      scrollBySmooth(340);
    } else if (e.key === "ArrowLeft") {
      e.preventDefault();
      scrollBySmooth(-340);
    }
  });

  // 4) 鼠标滚轮映射为阻尼横向缓滑（Mac 触控板双指横滑走原生，不打架）
  track.addEventListener(
    "wheel",
    (e) => {
      if (!isOpen) return;
      if (Math.abs(e.deltaY) > Math.abs(e.deltaX)) {
        e.preventDefault();
        scrollBySmooth(e.deltaY * 1.15);
      } else {
        stopSmoothScroll();
      }
    },
    { passive: false }
  );

  track.addEventListener(
    "scroll",
    () => {
      if (!smoothRaf) targetScroll = track.scrollLeft;
      updateRail();
    },
    { passive: true }
  );

  // 5) 桌面鼠标按住轻拨拖拽 + 惯性滑行
  let dragActive = false;
  let dragMoved = false;
  let dragStartX = 0;
  let dragStartScroll = 0;
  let lastDragX = 0;
  let lastDragT = 0;
  let dragVelocity = 0;

  // 手指一按上长廊就停掉进行中的缓滑（点 CD 架边缘那张时会自动居中），交给原生触摸滚动
  track.addEventListener("touchstart", stopSmoothScroll, { passive: true, capture: true });

  track.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse") stopSmoothScroll();
    if (!isOpen || e.pointerType !== "mouse" || e.button !== 0 || maxScrollLeft() <= 8) return;
    stopSmoothScroll();
    dragActive = true;
    dragMoved = false;
    dragStartX = e.clientX;
    dragStartScroll = track.scrollLeft;
    lastDragX = e.clientX;
    lastDragT = performance.now();
    dragVelocity = 0;
  });

  window.addEventListener("pointermove", (e) => {
    if (!dragActive) return;
    const dx = e.clientX - dragStartX;
    if (!dragMoved && Math.abs(dx) > 6) {
      dragMoved = true;
      track.classList.add("is-dragging");
      rack?.reset();
      track.classList.remove("has-focus");
    }
    if (!dragMoved) return;

    const now = performance.now();
    const dt = Math.max(8, now - lastDragT);
    dragVelocity = (lastDragX - e.clientX) / dt;
    lastDragX = e.clientX;
    lastDragT = now;

    track.scrollLeft = clampScroll(dragStartScroll - dx);
    targetScroll = track.scrollLeft;
    updateRail();
  });

  const endTrackDrag = () => {
    if (!dragActive) return;
    dragActive = false;
    track.classList.remove("is-dragging");
    if (dragMoved) {
      suppressClick = true;
      window.setTimeout(() => {
        suppressClick = false;
      }, 60);
      if (Math.abs(dragVelocity) > 0.08) {
        scrollBySmooth(dragVelocity * 240);
      }
    }
  };
  window.addEventListener("pointerup", endTrackDrag);
  window.addEventListener("pointercancel", endTrackDrag);

  // 6) 底部极细月光丝线：36px 高隐形热区，支持点击跳转与按住拖滑
  if (rail && railTrack) {
    let railScrubbing = false;

    const scrubToClientX = (clientX, immediate = false) => {
      const rect = railTrack.getBoundingClientRect();
      const ratio = Math.max(0, Math.min(1, (clientX - rect.left) / Math.max(1, rect.width)));
      const dest = ratio * maxScrollLeft();
      if (immediate) {
        stopSmoothScroll();
        track.scrollLeft = dest;
        targetScroll = dest;
        updateRail();
      } else {
        scrollToSmooth(dest);
      }
    };

    rail.addEventListener("pointerdown", (e) => {
      if (e.button !== 0 && e.pointerType === "mouse") return;
      e.stopPropagation();
      railScrubbing = true;
      rail.classList.add("is-scrubbing");
      rail.setPointerCapture?.(e.pointerId);
      scrubToClientX(e.clientX, false);
    });

    rail.addEventListener("pointermove", (e) => {
      if (!railScrubbing) return;
      e.stopPropagation();
      scrubToClientX(e.clientX, true);
    });

    const endRailScrub = (e) => {
      if (!railScrubbing) return;
      railScrubbing = false;
      rail.classList.remove("is-scrubbing");
      rail.releasePointerCapture?.(e.pointerId);
      suppressClick = true;
      window.setTimeout(() => {
        suppressClick = false;
      }, 60);
    };
    rail.addEventListener("pointerup", endRailScrub);
    rail.addEventListener("pointercancel", endRailScrub);
  }

  window.addEventListener("resize", () => {
    if (isOpen) updateRail();
  });

  renderCards();

  // 预览链接不读写首次访问记录，便于重复核对节奏。
  const previewHint = new URLSearchParams(location.search).get("preview") === "disc-hint";
  const hintKey = "ontheroof.discHintSeen";
  const hint = document.getElementById("discHint");
  let showTimer;
  let dismissTimer;
  let hintExpired = false;
  function rememberHint() {
    if (!previewHint) {
      try { localStorage.setItem(hintKey, "1"); } catch {}
    }
  }

  function dismissHint() {
    clearTimeout(showTimer);
    clearTimeout(dismissTimer);
    document.removeEventListener("visibilitychange", scheduleHint);
    if (!hint || hint.hidden || hint.disabled) return;
    hint.disabled = true;
    hint.style.setProperty("--fade-from", getComputedStyle(hint).opacity);
    hint.classList.add("is-hiding");
    if (getComputedStyle(hint).animationName === "none") hint.hidden = true;
  }

  function hideWhenIdle() {
    hintExpired = true;
    if (!hint.matches(":focus, :hover")) dismissHint();
  }

  function scheduleHint() {
    clearTimeout(showTimer);
    if (document.hidden) return;
    showTimer = setTimeout(() => {
      if (document.hidden) return;
      document.removeEventListener("visibilitychange", scheduleHint);
      if (isOpen || activeAlbum || document.body.matches(".drawer-open, .view-only, .plate-mode")) return;
      try { if (!previewHint && localStorage.getItem(hintKey)) return; } catch {}
      hint.hidden = false;
      rememberHint();
      dismissTimer = setTimeout(hideWhenIdle, reducedMotion ? 8000 : 8800);
    }, 2000);
  }

  if (hint && !document.body.classList.contains("plate-mode")) {
    hint.addEventListener("animationend", e => {
      if (e.animationName === "disc-hint-out") hint.hidden = true;
    });
    for (const event of ["blur", "pointerleave"]) {
      hint.addEventListener(event, () => {
        if (hint.disabled || !hintExpired) return;
        clearTimeout(dismissTimer);
        dismissTimer = setTimeout(hideWhenIdle, 1500);
      });
    }
    hint.addEventListener("click", e => {
      btnDisc.focus({ preventScroll: true });
      openInvitation();
      if (e.detail === 0) originalCard?.focus({ preventScroll: true });
    });
    document.addEventListener("visibilitychange", scheduleHint);
    scheduleHint();
  }

  // 借用悬停样式推荐原创碟，不自动装碟。
  const originalCard = track.querySelector(".jewel-card.is-original");
  // 手机上居中卡片会自行亮起寄语，第一张等画廊展开后再显示。
  originalCard?.classList.add("intro-wait");
  let introPending = true;
  let introTimer;
  let recommending = false;
  function stopRecommendation() {
    if (introPending) return;
    clearTimeout(introTimer);
    originalCard.classList.remove("intro-wait");
    if (!recommending) return;
    recommending = false;
    originalCard.classList.remove("is-focused");
    if (!track.querySelector(".jewel-card.is-focused")) track.classList.remove("has-focus");
  }

  function recommendOriginal(invitation) {
    if ((!introPending && !invitation) || !originalCard || activeAlbum) return;
    introPending = false;
    originalCard.classList.add("intro-wait");
    if (invitation) {
      stopSmoothScroll();
      track.scrollLeft = targetScroll = 0;
      markCenteredCard();
    }
    introTimer = setTimeout(() => {
      originalCard.classList.remove("intro-wait");
      if (!isOpen || activeAlbum || track.classList.contains("has-focus") || originalCard.classList.contains("is-ejecting")) return;
      recommending = true;
      track.classList.add("has-focus");
      originalCard.classList.add("is-focused");
    }, 500);
  }

  // 让真实悬停、翻架、触摸和键盘操作立即接管，包括刚展开的半秒。
  function browseAtPointer(e) {
    if (track.classList.contains("wait-for-pointer")) {
      if (e.type === "pointerover" && e.pointerType === "mouse") return;
      track.classList.remove("wait-for-pointer");
    }
    if (e.target.closest(".jewel-card, .rack-hit")) stopRecommendation();
  }
  shelf.addEventListener("pointerover", browseAtPointer, true);
  shelf.addEventListener("pointermove", e => {
    if (track.classList.contains("wait-for-pointer")) browseAtPointer(e);
  }, { capture: true, passive: true });
  shelf.addEventListener("focusin", stopRecommendation, true);
  shelf.addEventListener("pointerdown", e => {
    track.classList.remove("wait-for-pointer");
    stopRecommendation();
  }, true);
  track.addEventListener("wheel", stopRecommendation, { passive: true });
  track.addEventListener("scroll", () => {
    // 邀请入口回到第一张时产生的滚动事件不算用户翻阅。
    if (track.scrollLeft !== 0) stopRecommendation();
  }, { passive: true });

  syncChevron();
  syncPlayingUI();
  updateRail();

  // 初始收起的区域同样设 inert，键盘 Tab 不会钻进看不见的长廊和歌单
  setRegionHidden(shelf, !isOpen);
  setRegionHidden(listEl, !isListOpen);
  setRegionHidden(discControls, playbackState === "idle" || !activeAlbum);

  // 给播歌切景用：当前播放状态、曲目与已播秒数
  function getPlayback() {
    return {
      state: activeAlbum ? playbackState : "idle",
      track: currentTrack(),
      tracks: activeAlbum?.tracks || [],
      elapsed: pendingSeekSec ?? elapsedSec(),
    };
  }

  return {
    setOpen,
    openOriginal,
    dismissHint,
    setListOpen,
    isOpen: () => isOpen,
    getPlayback,
  };
}
