(async () => {
  /* cinematic opening: logo draws in gold, the spark flares, then the darkness opens from it */
  const op = document.getElementById("opening"), root = document.documentElement;
  let opResolve; const opDone = new Promise(r => opResolve = r);
  if (!(root.classList.contains("op-run") && op)) { op?.remove(); opResolve(); }
  if (root.classList.contains("op-run") && op) {
    op.hidden = false; op.classList.add("on");
    const end = () => {
      if (op.classList.contains("open")) return;
      const st = op.querySelector(".op-s").getBoundingClientRect();
      op.style.setProperty("--sx", `${st.left + st.width / 2}px`); op.style.setProperty("--sy", `${st.top + st.height / 2}px`);
      op.classList.add("open"); root.classList.remove("op-run");
      try { sessionStorage.setItem("mj-op", "1"); } catch (e) {}
      setTimeout(() => { op.remove(); opResolve(); }, 1500);
    };
    const flare = setTimeout(() => {
      const st = op.querySelector(".op-s").getBoundingClientRect(), cx = st.left + st.width / 2, cy = st.top + st.height / 2;
      for (let k = 0; k < 40; k++) {
        const e = document.createElement("i"), a = Math.random() * Math.PI * 2, d = 30 + Math.random() * 140;
        e.className = "spark" + (k % 3 ? "" : " line");
        e.style.cssText = `position:fixed;z-index:301;left:${cx}px;top:${cy}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d}px;--t:${.7 + Math.random()}s;--rot:${a * 57}deg`;
        e.addEventListener("animationend", () => e.remove()); document.body.appendChild(e);
      }
    }, 2150);
    const t = setTimeout(end, 2900);
    op.addEventListener("click", () => { clearTimeout(t); clearTimeout(flare); end(); });
  }

  /* 3D journey: only on capable devices, and only after the page has shown itself. Others keep the still gold ring */
  const strong3D = (() => {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    const c = navigator.connection || {};
    if (c.saveData || /(^|-)2g|3g/.test(c.effectiveType || "")) return false;
    if (navigator.deviceMemory && navigator.deviceMemory < 4) return false;
    return (navigator.hardwareConcurrency || 4) >= 4;
  })();
  if (strong3D) {
    const load3D = () => ["assets/vendor/three-lite.js", "assets/world.js"].forEach(src => { const s = document.createElement("script"); s.src = src; s.async = false; document.body.appendChild(s); });
    const loaded = new Promise(r => document.readyState === "complete" ? r() : addEventListener("load", r, { once: true }));
    Promise.all([opDone, loaded]).then(() => "requestIdleCallback" in window ? requestIdleCallback(load3D, { timeout: 1500 }) : setTimeout(load3D, 400));
  }

  let data = {};
  try { data = await (await fetch("data/content.json", { cache: "no-cache" })).json(); } catch (e) { console.warn("content.json not loaded", e); }
  const S = data.site || {}, W = data.works || [], C = data.cats || { all: "الكل" };
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
  const canHover = matchMedia("(hover: hover)").matches;
  const waNum = (n => /^07\d{9}$/.test(n) ? "964" + n.slice(1) : n.replace(/^00/, ""))(String(S.whatsapp || "").replace(/\D/g, ""));
  const waPretty = /^964\d{10}$/.test(waNum) ? `+964 ${waNum.slice(3, 6)} ${waNum.slice(6, 9)} ${waNum.slice(9)}` : `+${waNum}`;
  const wa = text => `https://wa.me/${waNum}?text=${encodeURIComponent(text)}`;
  const hex = c => /^#[0-9a-f]{3,8}$/i.test(c || "") ? c : null;
  const safeUrl = u => { u = String(u || "").trim(); return /^https:\/\//i.test(u) || (!/[:\\]/.test(u) && !u.startsWith("//")) ? u : ""; };
  const ph = w => `radial-gradient(120% 90% at 30% 20%,${hex(w.tones?.[1]) || "#444"} 0%,${hex(w.tones?.[0]) || "#111"} 60%,#070605 100%)`;
  W.forEach(w => ["src", "preview", "poster"].forEach(k => { if (w[k]) w[k] = safeUrl(w[k]); }));
  if (S.showreel) ["src", "poster"].forEach(k => { if (S.showreel[k]) S.showreel[k] = safeUrl(S.showreel[k]); });

  /* brand */
  $$("[data-brand]").forEach(e => e.textContent = S.brand || e.textContent);
  $$("[data-tagline]").forEach(e => e.textContent = S.tagline || e.textContent);
  $("#year").textContent = new Date().getFullYear();
  $("#waBtn").href = wa(`مرحبا ${S.brand || ""}، أريد أستفسر عن فيديو لمشروعي`);
  if (S.instagram) $("#igBtn").href = S.instagram; else $("#igBtn").remove();

  /* statistics: GoatCounter (no cookies). Counts visits, video views and WhatsApp clicks */
  const track = name => { try { window.goatcounter?.count?.({ path: name, title: name, event: true }); } catch (e) {} };
  if (S.goatcounter && /^[a-z0-9-]+$/.test(S.goatcounter)) {
    const g = document.createElement("script"); g.async = true; g.src = "https://gc.zgo.at/count.js";
    g.dataset.goatcounter = `https://${S.goatcounter}.goatcounter.com/count`; document.head.appendChild(g);
  }
  document.addEventListener("click", e => { if (e.target.closest?.('a[href*="wa.me"]')) track("whatsapp"); }, true);

  /* speed: on phones, slow networks or data saver, skip heavy background video and only play light previews */
  const conn = navigator.connection || {};
  const slow = !!conn.saveData || /(^|-)2g|3g/.test(conn.effectiveType || "");
  const lite = slow || matchMedia("(max-width: 760px)").matches;

  /* floating WhatsApp (phones): shows after the hero, steps aside at the contact section */
  const wf = $("#waFloat");
  if (wf && waNum) {
    wf.href = wa(`مرحبا ${S.brand || ""}، أريد أستفسر عن فيديو لمشروعي`);
    let atContact = false;
    const showWf = () => wf.classList.toggle("show", scrollY > innerHeight * 0.6 && !atContact);
    new IntersectionObserver(es => { atContact = es[0].isIntersecting; showWf(); }).observe($("#contact"));
    addEventListener("scroll", showWf, { passive: true }); showWf();
  } else wf?.remove();

  /* nav */
  const nav = $("#nav");
  const onScroll = () => nav.classList.toggle("solid", scrollY > 40);
  addEventListener("scroll", onScroll, { passive: true }); onScroll();

  /* hero showreel */
  if (S.showreel?.src && !lite) {
    const v = document.createElement("video");
    Object.assign(v, { muted: true, loop: true, playsInline: true, autoplay: !calm, preload: "auto" });
    v.setAttribute("muted", ""); v.setAttribute("playsinline", "");
    if (S.showreel.poster) v.poster = S.showreel.poster;
    v.src = S.showreel.src;
    $("#heroMedia").prepend(v);
  }

  window.__works = W; dispatchEvent(new Event("works-ready"));

  /* hero media fades as the journey starts */
  const hm = $("#heroMedia");
  const fadeHero = () => { hm.style.opacity = Math.max(0, 1 - scrollY / (innerHeight * .9)); };
  addEventListener("scroll", fadeHero, { passive: true }); fadeHero();

  /* statement: words light up while scrolling */
  const st = $(".statement");
  st.innerHTML = st.textContent.trim().split(/\s+/).map(w => `<span class="w">${esc(w)}</span> `).join("");
  const ws = $$(".statement .w");
  const lightWords = () => {
    const r = st.getBoundingClientRect(), p = Math.min(1, Math.max(0, (innerHeight * .85 - r.top) / (r.height + innerHeight * .35)));
    const n = calm ? ws.length : Math.round(p * ws.length);
    ws.forEach((w, i) => w.classList.toggle("on", i < n));
  };
  addEventListener("scroll", lightWords, { passive: true }); lightWords();

  /* contact info */
  const info = [
    ["واتساب", waNum && `<a href="https://wa.me/${waNum}" target="_blank" rel="noopener" dir="ltr">${esc(waPretty)}</a>`],
    ["إنستغرام", S.instagram && /instagram\.com\/[^/?#]+/.test(S.instagram) && `<a href="${esc(S.instagram)}" target="_blank" rel="noopener" dir="ltr">@${esc(S.instagram.match(/instagram\.com\/([^/?#]+)/)[1])}</a>`],
    ["البريد", S.email && `<a href="mailto:${esc(S.email)}" dir="ltr">${esc(S.email)}</a>`],
    ["الموقع", S.city && esc(S.city)]
  ].filter(x => x[1]);
  $("#infoList").innerHTML = info.map(([k, v]) => `<div><dt>${k}</dt><dd>${v}</dd></div>`).join("");
  $("#info").hidden = !info.length;

  /* works: alternating right / left along the centre line */
  const card = (w, i) => `
    <article class="item ${i % 2 ? "l" : "r"} ${w.ratio === "9:16" ? "v" : ""}">
      <div class="card" tabindex="0" role="button" data-i="${i}" aria-label="تشغيل ${esc(w.title)}">
        <div class="frame ${w.ratio === "9:16" ? "r916" : "r169"}">
          ${w.poster ? `<img src="${esc(w.poster)}" alt="" loading="lazy" decoding="async">` : `<div class="ph" style="--ph:${ph(w)}"></div>`}
          ${(w.preview || (w.src && !lite)) ? `<video muted loop playsinline preload="none" data-src="${esc(w.preview || w.src)}"></video>` : ""}
        </div>
        <span class="tag">${esc(C[w.cat] || "")}</span>
      </div>
      <div class="cap-out"><div><h3>${esc(w.title)}</h3><p>${esc(w.client)}</p></div><span class="n">${String(i + 1).padStart(2, "0")}</span></div>
    </article>`;
  $("#tl").insertAdjacentHTML("beforeend", W.map(card).join(""));
  if (W.some(w => w.sample)) $("#sampleNote").hidden = false;

  /* a meteor falls down the centre line as you scroll; each work stays hidden until it arrives */
  const tl = $("#tl"), fill = $("#tlFill"), met = $("#meteor"), items = [...document.querySelectorAll(".item")];
  let lastY = null, lastT = performance.now(), tail = 120, sparks = 0;
  // sparkler: embers fly off the head and stay behind along the path, then fade
  const spark = (x, y, v) => {
    if (calm || sparks > 140) return;
    const e = document.createElement("i"); sparks++;
    const kind = Math.random() < .35, a = Math.random() * Math.PI * 2, d = 6 + Math.random() * (kind ? 46 : 26);
    e.className = "spark" + (kind ? " line" : "");
    e.style.cssText = `left:${x + (Math.random() - .5) * 3}px;top:${y - Math.random() * 6}px;--dx:${Math.cos(a) * d}px;--dy:${Math.abs(Math.sin(a)) * d * .5 + 8 - v * 4}px;--t:${.9 + Math.random() * 1.6}s;--rot:${a * 57}deg`;
    e.addEventListener("animationend", () => { e.remove(); sparks--; });
    tl.appendChild(e);
  };
  let travel = 0, idleT = 0;
  const boom = $("#boom"); let boomed = false;
  const flash = document.createElement("div"); flash.className = "flash"; document.body.appendChild(flash);
  const explode = () => {
    boomed = true;
    boom.classList.remove("go"); void boom.offsetWidth; boom.classList.add("go");
    const br = boom.getBoundingClientRect();
    flash.style.setProperty("--fx", `${br.left}px`); flash.style.setProperty("--fy", `${br.top}px`);
    flash.classList.remove("go"); void flash.offsetWidth; flash.classList.add("go");
    const x = boom.offsetLeft, y = boom.offsetTop;
    for (let k = 0; k < 90; k++) {
      const e = document.createElement("i"); e.className = "spark" + (k % 3 ? "" : " big");
      const a = Math.random() * Math.PI * 2, d = 80 + Math.random() * (innerWidth < 760 ? 160 : 380);
      e.style.cssText = `left:${x}px;top:${y}px;--dx:${Math.cos(a) * d}px;--dy:${Math.sin(a) * d * .75}px;--t:${.9 + Math.random() * 1.1}s`;
      e.addEventListener("animationend", () => e.remove());
      tl.appendChild(e);
    }
  };
  const drawLine = () => {
    const r = tl.getBoundingClientRect(), tip = innerHeight * 0.58;
    const p = calm ? 1 : Math.min(1, Math.max(0, (tip - r.top) / r.height));
    const y = p * r.height;
    fill.style.transform = `scaleY(${p})`;
    met.style.transform = `translateY(${y}px)`;
    met.classList.toggle("on", p > 0 && p < 0.995 && !calm);
    const now = performance.now(), v = lastY === null ? 0 : (y - lastY) / Math.max(16, now - lastT);
    tail += (Math.min(380, 120 + Math.abs(v) * 180) - tail) * .35;
    met.style.setProperty("--tail", `${tail}px`);
    if (p > 0 && p < 0.995 && lastY !== null) {
      travel += Math.abs(y - lastY);
      const x = met.offsetLeft;
      while (travel > 5) { travel -= 5; spark(x, y, Math.sign(v)); }
    }
    if (p >= 0.995 && !boomed && !calm) explode();
    if (p < 0.9 && boomed) { boomed = false; boom.classList.remove("go"); }
    lastY = y; lastT = now;
    items.forEach(it => it.classList.toggle("in", calm || it.offsetTop + it.offsetHeight * 0.42 < y));
  };
  addEventListener("scroll", drawLine, { passive: true }); addEventListener("resize", drawLine); drawLine();
  setInterval(() => { if (met.classList.contains("on") && !document.hidden) { const y = lastY || 0; spark(met.offsetLeft, y, 0); if (Math.random() < .5) spark(met.offsetLeft, y, 0); } }, 70);
  // let the tail relax back when scrolling stops
  setInterval(() => { if (tail > 125) { tail += (120 - tail) * .25; met.style.setProperty("--tail", `${tail}px`); } }, 60);

  /* card video preview */
  const play = c => { const v = c.querySelector("video"); if (!v) return; if (!v.src) v.src = v.dataset.src; v.play().then(() => c.classList.add("playing")).catch(() => {}); };
  const stop = c => { const v = c.querySelector("video"); if (!v) return; v.pause(); c.classList.remove("playing"); };
  if (canHover) {
    $$(".card").forEach(c => { c.addEventListener("pointerenter", () => play(c)); c.addEventListener("pointerleave", () => stop(c)); });
  } else if (!calm && !slow) {
    const vo = new IntersectionObserver(es => es.forEach(e => e.isIntersecting ? play(e.target) : stop(e.target)), { threshold: .75 });
    $$(".card").forEach(c => vo.observe(c));
  }

  /* services */
  const svc = [
    ["إعلانات المطاعم", "لقطات طعام سينمائية تبرز المكوّنات والنار والتقديم، وتخلي المشاهد يجوع من أول ثانية.", ["16:9", "9:16"]],
    ["ريلز الكافيهات", "محتوى عمودي قصير بإيقاع سريع لإنستغرام وتيك توك، يعكس أجواء المكان وهويته.", ["9:16", "1:1"]],
    ["أفلام تعريفية للشركات", "قصة الشركة وخدماتها بلغة بصرية راقية، للموقع والعروض التقديمية والشاشات.", ["16:9"]],
    ["إطلاق المنتجات", "مشاهد كشف ولقطات تفصيلية تخلي منتجك بطل الإعلان.", ["16:9", "9:16"]]
  ];
  $("#svc").innerHTML = svc.map(([t, d, f]) => `<li class="rv"><h3>${t}</h3><p>${d}</p><div class="fmt">${f.map(x => `<span>${x}</span>`).join("")}</div></li>`).join("");

  /* price */
  if (S.priceFrom) {
    const pr = +S.priceFrom, k = pr >= 1000 && pr % 1000 === 0;
    $("#priceVal").textContent = k ? pr / 1000 : pr.toLocaleString("en-US");
    $("#priceUnit").textContent = k ? "ألف دينار" : "دينار";
    $("#priceCta").href = wa("مرحبا، أريد عرض سعر لفيديو لمشروعي");
    if (S.priceNote) { $("#priceNote").textContent = S.priceNote; $("#priceNote").hidden = false; }
    $("#price").hidden = false;
  }

  /* process */
  const steps = [
    ["الفكرة", "نسمع منك عن مكانك وجمهورك وهدف الفيديو، ونتفق على الاتجاه."],
    ["السيناريو والستايل", "نكتب المشاهد ونختار الألوان والإضاءة والموسيقى المناسبة لهويتك."],
    ["الإنتاج", "نولّد المشاهد بالذكاء الاصطناعي، ونركّبها ونلوّنها ونضبط الإيقاع."],
    ["التسليم", "تستلم الفيديو بجودة عالية وبالأبعاد اللي تحتاجها لكل منصة."]
  ];
  $("#steps").innerHTML = steps.map(([t, d]) => `<li class="rv"><h3>${t}</h3><p>${d}</p></li>`).join("");

  /* lightbox */
  const lb = $("#lb"), stage = $("#lbStage");
  const order = () => $$(".card").map(c => +c.dataset.i);
  let cur = -1, last = null, reel = false, tick = 0;
  const line = $("#lbLine"), bar = $("#lbLine i");
  const stopTick = () => { cancelAnimationFrame(tick); tick = 0; };
  const runLine = (dur, vid) => {
    stopTick(); line.classList.toggle("on", reel);
    if (!reel) return;
    const t0 = performance.now();
    const f = now => {
      const p = vid && vid.duration ? vid.currentTime / vid.duration : (now - t0) / dur;
      bar.style.width = `${Math.min(1, p) * 100}%`;
      if (!vid && p >= 1) { move(1); return; }
      tick = requestAnimationFrame(f);
    };
    tick = requestAnimationFrame(f);
  };
  const show = i => {
    const w = W[i]; if (!w) return;
    cur = i;
    const vert = w.ratio === "9:16";
    stage.classList.toggle("v", vert);
    stage.innerHTML = w.src
      ? `<video controls autoplay playsinline ${w.poster ? `poster="${esc(w.poster)}"` : ""} src="${esc(w.src)}"></video>`
      : `<div class="ph-big" style="--ph:${ph(w)}"><span>سيظهر الفيديو هنا بعد رفعه</span></div>`;
    $("#lbClient").textContent = `${C[w.cat] || ""} · ${w.client}`;
    $("#lbTitle").textContent = w.title;
    $("#lbDesc").textContent = w.desc || "";
    $("#lbCta").href = wa(`مرحبا، شفت عمل "${w.title}" وأريد فيديو مثله لمشروعي`);
    const link = location.href.replace(/#.*$/, "") + "#" + (w.id || "");
    $("#lbShare").href = `https://wa.me/?text=${encodeURIComponent(`${w.title}\n${link}`)}`;
    $("#lbCopied").textContent = "";
    if (w.id) try { history.replaceState(null, "", "#" + w.id); } catch (e) {}
    track("video-" + (w.id || i));
    const v = stage.querySelector("video");
    if (v && reel) v.addEventListener("ended", () => move(1));
    runLine(5000, v);
  };
  const open = (i, r = false) => { reel = r; last = document.activeElement; show(i); if (!lb.open) lb.showModal(); document.body.style.overflow = "hidden"; };
  const close = () => { stage.innerHTML = ""; lb.close(); };
  lb.addEventListener("close", () => { if (/^#/.test(location.hash) && W.some(w => "#" + w.id === location.hash)) try { history.replaceState(null, "", location.pathname + location.search); } catch (e) {} reel = false; stopTick(); line.classList.remove("on"); document.body.style.overflow = ""; stage.innerHTML = ""; last?.focus?.(); });
  function move(d) { const o = order(); if (!o.length) return; const n = o.indexOf(cur); show(o[(n + d + o.length) % o.length]); }
  $("#lbX").onclick = close;
  $("#lbCopy").onclick = async () => {
    const url = location.href;
    try { await navigator.clipboard.writeText(url); $("#lbCopied").textContent = "انسخ الرابط"; }
    catch (e) { $("#lbCopied").textContent = url; }
  };
  /* open a work directly from its link (for example …/#ember-grill) */
  const fromHash = () => { const id = decodeURIComponent(location.hash.slice(1)); const i = W.findIndex(w => w.id === id); if (i > -1) { const op = $("#opening"); if (op) op.click(); open(i); } };
  addEventListener("hashchange", fromHash); setTimeout(fromHash, 60);
  $("#lbNext").onclick = () => move(1);
  $("#lbPrev").onclick = () => move(-1);
  lb.addEventListener("click", e => { if (e.target === lb || e.target.classList.contains("lb-stage")) close(); });
  lb.addEventListener("keydown", e => { if (e.key === "ArrowLeft") move(1); if (e.key === "ArrowRight") move(-1); });
  document.addEventListener("click", e => { const c = e.target.closest(".card"); if (c) open(+c.dataset.i); });
  document.addEventListener("keydown", e => { const c = e.target.closest?.(".card"); if (c && (e.key === "Enter" || e.key === " ")) { e.preventDefault(); open(+c.dataset.i); } });


  /* over a video the cursor becomes the meteor's sparkler */
  const cu = $("#cursor"); let overCard = false;
  if (canHover && !calm) {
    let cx = -200, cy = -200;
    const emit = (n, spread) => {
      for (let k = 0; k < n; k++) {
        const s = document.createElement("i"), a = Math.random() * Math.PI * 2, d = 6 + Math.random() * spread;
        s.className = "spark" + (Math.random() < .35 ? " line" : "");
        s.style.cssText = `left:${cx}px;top:${cy}px;--dx:${Math.cos(a) * d}px;--dy:${Math.abs(Math.sin(a)) * d * .7 + 10}px;--t:${.6 + Math.random() * 1}s;--rot:${a * 57}deg`;
        s.addEventListener("animationend", () => s.remove());
        $("#csparks").appendChild(s);
      }
    };
    addEventListener("pointermove", e => {
      cx = e.clientX; cy = e.clientY;
      overCard = !!e.target.closest?.(".card") && !lb.open;
      cu.classList.toggle("on", overCard);
      cu.style.transform = `translate3d(${cx}px,${cy}px,0)`;
    }, { passive: true });
    document.addEventListener("pointerleave", () => { overCard = false; cu.classList.remove("on"); });
    setInterval(() => { if (overCard && !document.hidden) emit(2, 34); }, 45);
  }

  /* cursor leaves a trail of sparks */
  if (canHover && !calm) {
    const box = $("#csparks"); let px = null, py = null, acc = 0, live = 0;
    addEventListener("pointermove", e => {
      if (px !== null) acc += Math.hypot(e.clientX - px, e.clientY - py);
      px = e.clientX; py = e.clientY;
      if (overCard) { acc = 0; return; }
      while (acc > 14 && live < 50) {
        acc -= 14; live++;
        const s = document.createElement("i"), a = Math.random() * Math.PI * 2, d = 4 + Math.random() * 22;
        s.className = "spark" + (Math.random() < .3 ? " line" : "");
        s.style.cssText = `left:${px}px;top:${py}px;--dx:${Math.cos(a) * d}px;--dy:${Math.abs(Math.sin(a)) * d + 6}px;--t:${.5 + Math.random() * .7}s;--rot:${a * 57}deg`;
        s.addEventListener("animationend", () => { s.remove(); live--; });
        box.appendChild(s);
      }
      if (acc > 14) acc = 0;
    }, { passive: true });
  }

  /* contact form → WhatsApp */
  $("#form").addEventListener("submit", e => {
    e.preventDefault();
    const f = e.target, out = $("#formOut");
    const name = f.name.value.trim(), biz = f.biz.value.trim();
    if (!name || !biz) { out.textContent = "اكتب اسمك واسم المشروع حتى نكمل."; (name ? f.biz : f.name).focus(); return; }
    const url = wa(`مرحبا، اسمي ${name}\nالمشروع: ${biz} (${f.type.value})\n${f.msg.value.trim()}`);
    out.innerHTML = `جاهزة. إذا ما انفتح واتساب تلقائياً <a href="${esc(url)}" target="_blank" rel="noopener">اضغط هنا</a>.`;
    const a = document.createElement("a"); a.href = url; a.target = "_blank"; a.rel = "noopener"; a.click();
  });

  /* reveal on scroll */
  $$(".sec-head h2, .sec-head .sub, .contact-in > *, .info").forEach(e => e.classList.add("rv"));
  $$(".svc li, .steps li").forEach(e => e.classList.add("rv"));
  $$(".svc li").forEach((e, i) => e.style.setProperty("--d", `${i * 0.12}s`));
  $$(".steps li").forEach((e, i) => e.style.setProperty("--d", `${i * 0.35}s`));
  if (!calm && "IntersectionObserver" in window) {
    const ro = new IntersectionObserver(es => es.forEach(e => {
      if (e.isIntersecting) e.target.classList.add("in");
      else if (e.boundingClientRect.top > 0) e.target.classList.remove("in"); // hide again only when it is below the screen
    }), { rootMargin: "0px 0px -18% 0px" });
    $$(".rv").forEach(e => ro.observe(e));
  } else $$(".rv").forEach(e => e.classList.add("in"));
})();
