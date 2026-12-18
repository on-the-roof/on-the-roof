// 天台介绍只切换阅读层。背景照常走时，唱片与环境声继续播放。
export function initAbout({ ui, discShelf }) {
  const entry = document.getElementById("btnAbout");
  const dialog = document.getElementById("aboutRoof");
  if (!entry || !dialog || document.body.classList.contains("plate-mode")) return;

  const close = document.getElementById("closeAbout");
  const languages = dialog.querySelectorAll(".about-languages button");
  const copies = dialog.querySelectorAll(".about-copy");
  const preview = new URLSearchParams(location.search).get("preview");
  const previewLanguage = preview === "about-zh" ? "zh-CN" : preview === "about-en" ? "en" : "";
  const languageKey = "ontheroof.aboutLanguage";

  function setLanguage(lang) {
    for (const copy of copies) {
      copy.inert = copy.lang !== lang;
      if (!copy.inert) copy.scrollTop = 0;
    }
    for (const button of languages) button.setAttribute("aria-pressed", String(button.lang === lang));
    close.setAttribute("aria-label", lang === "zh-CN" ? "关闭介绍" : "Close");
  }

  function openAbout() {
    if (dialog.open) return;
    ui.setDrawerOpen(false);
    discShelf.dismissHint();
    discShelf.setListOpen(false);
    discShelf.setOpen(false);
    document.body.classList.add("about-open");
    dialog.showModal();
    dialog.querySelector(".about-copy:not([inert])").scrollTop = 0;
  }

  async function closeAbout(showRecord = false) {
    if (!dialog.open || dialog.classList.contains("is-leaving")) return;
    // 介绍淡出的同时只浮出文中这张唱片，等对话框关闭后再交给键盘操作。
    const record = showRecord && discShelf.openOriginal();
    dialog.classList.add("is-leaving");
    const fade = dialog.getAnimations().find(animation => animation.animationName === "about-leave");
    if (fade) await fade.finished.catch(() => {});
    dialog.close();
    dialog.classList.remove("is-leaving");
    document.body.classList.remove("about-open");
    const target = record && discShelf.isOpen() ? record : entry;
    target.focus({ preventScroll: true });
  }

  entry.addEventListener("click", openAbout);
  close.addEventListener("click", () => closeAbout());
  dialog.addEventListener("cancel", event => {
    event.preventDefault();
    closeAbout();
  });
  dialog.addEventListener("keydown", event => event.stopPropagation());
  let onBackdrop = false;
  dialog.addEventListener("pointerdown", event => { onBackdrop = event.target === dialog; });
  dialog.addEventListener("click", event => {
    if (onBackdrop && event.target === dialog) closeAbout();
    onBackdrop = false;
  });
  for (const button of dialog.querySelectorAll(".about-listen")) {
    button.addEventListener("click", () => closeAbout(true));
  }
  for (const button of languages) {
    button.addEventListener("click", () => {
      if (button.getAttribute("aria-pressed") === "true") return;
      setLanguage(button.lang);
      if (!previewLanguage) {
        try { localStorage.setItem(languageKey, button.lang); } catch {}
      }
    });
  }

  let saved;
  try { saved = localStorage.getItem(languageKey); } catch {}
  setLanguage(previewLanguage || (saved === "zh-CN" ? "zh-CN" : "en"));
  if (previewLanguage) openAbout();
}
