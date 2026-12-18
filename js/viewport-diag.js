// 铺满整机诊断面板：网址加 ?diag=1 才出现，只在本页显示，不上传任何数据
export function showViewportDiag(getState) {
  const probe = document.createElement("div");
  probe.style.cssText = "position:fixed;visibility:hidden;pointer-events:none;width:0;height:100lvh;padding:env(safe-area-inset-top) 0 env(safe-area-inset-bottom);box-sizing:content-box;";
  document.body.append(probe);
  const unit = (u) => {
    probe.style.height = u;
    return Math.round(parseFloat(getComputedStyle(probe).height));
  };
  const hitAt = (y) => {
    const el = document.elementFromPoint(innerWidth / 2, y);
    return el ? `${el.tagName.toLowerCase()}${el.id ? "#" + el.id : ""}${el.classList[0] ? "." + el.classList[0] : ""}` : "无";
  };

  const panel = document.createElement("pre");
  panel.style.cssText =
    "position:fixed;left:8px;top:calc(env(safe-area-inset-top) + 56px);z-index:2147483647;margin:0;padding:8px 10px;max-width:calc(100vw - 16px);font:12px/1.45 ui-monospace,monospace;color:#fff;background:rgba(10,12,18,0.82);border-radius:8px;white-space:pre-wrap;pointer-events:auto;";
  document.body.append(panel);

  const render = () => {
    const st = getState();
    const root = document.documentElement;
    const cs = getComputedStyle(root);
    const safe = getComputedStyle(probe);
    const stage = document.querySelector(".world-stage")?.getBoundingClientRect();
    panel.textContent = [
      `铺满整机  ${root.classList.contains("is-device-fill") ? "开" : "关"}`,
      `UA iPhone ${/iPhone|iPod/.test(navigator.userAgent)}`,
      `screen    ${screen.width} × ${screen.height}`,
      `inner     ${innerWidth} × ${innerHeight}`,
      `lvh/dvh/svh ${unit("100lvh")} / ${unit("100dvh")} / ${unit("100svh")}`,
      `safe-area 上 ${safe.paddingTop} 下 ${safe.paddingBottom}`,
      `画布高    ${st.h}   偏移 ${st.offsetY}`,
      `scrollY   ${Math.round(scrollY)}   overflow ${cs.overflowY}`,
      `舞台      top ${stage ? Math.round(stage.top) : "-"}  高 ${stage ? Math.round(stage.height) : "-"}`,
      `顶边元素  ${hitAt(2)}`,
      `底边元素  ${hitAt(innerHeight - 2)}`,
    ].join("\n");
  };
  render();
  setInterval(render, 1000);
}
