// 全屏画面的尺寸与「画布 ↔ 屏幕」坐标换算。所有全屏画布、场景几何与点击命中都从这里取，画的和点的是同一套尺寸。
//
// 一般情况：高度取大视口（100lvh，地址栏收起时的整屏高），不用 window.innerHeight——
// 手机 Safari 的 innerHeight 只算地址栏、工具栏之间那一段，按它画就会停在地址栏上方露出底色。
//
// iPhone 竖屏「铺满整机」：fixed 元素钉在可视区里，到不了灵动岛 / 状态栏底下，
// 而 Safari 会把滚到状态栏和底部区域下面的页面内容照常画出来。所以：
//   1) 缺口 = 整机屏高 screen.height − 100lvh（状态栏 + 底部被浏览器占掉的部分）；
//   2) 舞台改成普通文档里的元素，高度 = 整机屏高；
//   3) 打开时把页面往下滚缺口的一半，舞台上下各有一半伸到状态栏和底部区域底下。
// 这时画布顶边在屏幕上方 offsetY 处：屏幕坐标 = 画布坐标 − offsetY。
const FILL_MAX_RATIO = 0.3; // 缺口超过屏高三成就当量错了，不启用

let probe = null;
let cached = null;

function isIphone() {
  return /iPhone|iPod/.test(navigator.userAgent || "");
}

function largeViewportHeight() {
  if (!document.body) return 0;
  if (!probe) {
    probe = document.createElement("div");
    probe.setAttribute("aria-hidden", "true");
    probe.style.cssText = "position:absolute;top:0;left:0;width:0;height:100vh;height:100lvh;visibility:hidden;pointer-events:none;";
    document.body.appendChild(probe);
  }
  return probe.getBoundingClientRect().height;
}

function measure() {
  const w = window.innerWidth || 1280;
  let h = window.innerHeight || 800;
  const lvh = largeViewportHeight();
  if (lvh > h) h = lvh;

  let offsetY = 0;
  let deviceH = 0;
  if (isIphone() && w <= 767 && window.screen) {
    const sw = Number(window.screen.width) || 0;
    const sh = Number(window.screen.height) || 0;
    const portrait = window.innerHeight >= window.innerWidth;
    deviceH = portrait ? Math.max(sw, sh) : Math.min(sw, sh);
    const overlap = deviceH - lvh;
    if (portrait && Number.isFinite(overlap) && overlap > 0 && overlap <= deviceH * FILL_MAX_RATIO) {
      h = deviceH;
      offsetY = overlap / 2;
    } else {
      deviceH = 0;
    }
  }

  const root = document.documentElement;
  root.classList.toggle("is-device-fill", offsetY > 0);
  root.style.setProperty("--device-screen-h", offsetY > 0 ? `${deviceH}px` : "");
  cached = { w, h, offsetY };
  if (offsetY > 0) pinScroll();
  return cached;
}

// 页面不让手动滚（html/body overflow: hidden），只由这里把它停在缺口一半的位置
function pinScroll() {
  const y = Math.round(cached?.offsetY || 0);
  if (Math.abs(window.scrollY - y) < 1) return;
  try {
    window.scrollTo({ top: y, left: 0, behavior: "instant" });
  } catch {
    window.scrollTo(0, y);
  }
}

// 本模块先于 main.js 的 resize 监听注册，尺寸变化时先更新缓存
window.addEventListener("resize", measure);
window.visualViewport?.addEventListener("resize", measure);
window.addEventListener("orientationchange", () => setTimeout(measure, 120));
window.addEventListener("scroll", () => cached?.offsetY > 0 && pinScroll(), { passive: true });

// ?diag=1：手机上看铺满整机各项数值（只读，不上传）
if (new URLSearchParams(location.search).get("diag") === "1") {
  import("./viewport-diag.js").then((m) => m.showViewportDiag(() => cached || measure()));
}

export function viewW() {
  return (cached || measure()).w;
}

export function viewH() {
  return (cached || measure()).h;
}

// 画布顶边在屏幕顶边上方多少像素（只有 iPhone 铺满整机时不为 0）
export function viewOffsetY() {
  return (cached || measure()).offsetY;
}
