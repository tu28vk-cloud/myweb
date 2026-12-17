(async () => {
  // never run inside someone else's frame (clickjacking)
  if (window.top !== window.self) { document.documentElement.innerHTML = ""; return; }
  const $ = s => document.querySelector(s), $$ = s => [...document.querySelectorAll(s)];
  const esc = v => String(v ?? "").replace(/[&<>"']/g, c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const KEY = "sane3-admin";
  // the key lives only in this browser: sessionStorage (gone when the tab closes) unless "remember" is ticked
  const store = { get() { try { return JSON.parse(sessionStorage.getItem(KEY) || localStorage.getItem(KEY)) || null; } catch { return null; } },
                  set(v, keep) { try { this.clear(); (keep ? localStorage : sessionStorage).setItem(KEY, JSON.stringify(v)); } catch {} },
                  clear() { try { localStorage.removeItem(KEY); sessionStorage.removeItem(KEY); } catch {} } };
  const hex = c => /^#[0-9a-f]{3,8}$/i.test(c || "") ? c : null;
  const safeUrl = u => { u = String(u || "").trim(); return /^https:\/\//i.test(u) || (!/[:\\]/.test(u) && !u.startsWith("//")) ? u : ""; };
  const toast = (t, ms = 3200) => { const e = $("#toast"); e.textContent = t; e.classList.add("on"); clearTimeout(toast.t); toast.t = setTimeout(() => e.classList.remove("on"), ms); };
  const ph = w => `radial-gradient(120% 90% at 30% 20%,${hex(w.tones?.[1]) || "#444"} 0%,${hex(w.tones?.[0]) || "#111"} 60%,#070605 100%)`;
  const ICON = {
    up: '<path d="M12 19V5m-6 6l6-6 6 6"/>', down: '<path d="M12 5v14m6-6l-6 6-6-6"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16v4z"/>', del: '<path d="M5 7h14M10 7V4h4v3m-7 0l1 13h8l1-13"/>',
    link: '<path d="M10 14a4 4 0 005.7 0l3-3a4 4 0 00-5.7-5.7l-1 1M14 10a4 4 0 00-5.7 0l-3 3a4 4 0 005.7 5.7l1-1"/>',
    star: '<path d="M12 4l2.5 5 5.5.8-4 3.9.9 5.5L12 16.6 7.1 19.2 8 13.7 4 9.8 9.5 9z"/>'
  };
  const svg = k => `<svg viewBox="0 0 24 24" aria-hidden="true">${ICON[k]}</svg>`;

  /* ---------- GitHub API ---------- */
  let cfg = store.get();
  const api = async (path, opt = {}) => {
    const r = await fetch(`https://api.github.com/repos/${cfg.owner}/${cfg.repo}${path}`, {
      ...opt, headers: { Authorization: `Bearer ${cfg.token}`, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28", ...(opt.body ? { "Content-Type": "application/json" } : {}) }
    });
    if (!r.ok) { const t = await r.text(); const e = new Error(`GitHub ${r.status}: ${t.slice(0, 200)}`); e.status = r.status; throw e; }
    return r.status === 204 ? null : r.json();
  };
  const b64utf8 = str => { const b = new TextEncoder().encode(str); let s = ""; for (let i = 0; i < b.length; i += 0x8000) s += String.fromCharCode(...b.subarray(i, i + 0x8000)); return btoa(s); };
  const utf8b64 = b64 => new TextDecoder().decode(Uint8Array.from(atob(b64.replace(/\s/g, "")), c => c.charCodeAt(0)));
  const fileB64 = blob => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(String(r.result).split(",")[1]); r.onerror = no; r.readAsDataURL(blob); });
  // blob upload with progress (XHR gives upload progress, fetch does not)
  const blobUpload = (b64, onProg) => new Promise((ok, no) => {
    const x = new XMLHttpRequest();
    x.open("POST", `https://api.github.com/repos/${cfg.owner}/${cfg.repo}/git/blobs`);
    x.setRequestHeader("Authorization", `Bearer ${cfg.token}`);
    x.setRequestHeader("Accept", "application/vnd.github+json");
    x.setRequestHeader("Content-Type", "application/json");
    x.upload.onprogress = e => e.lengthComputable && onProg?.(e.loaded / e.total);
    x.onload = () => x.status < 300 ? ok(JSON.parse(x.responseText).sha) : no(new Error(`GitHub ${x.status}: ${x.responseText.slice(0, 200)}`));
    x.onerror = () => no(new Error("انقطع الاتصال أثناء الرفع"));
    x.send(JSON.stringify({ content: b64, encoding: "base64" }));
  });
  // one commit: files = [{path, sha}] or [{path, del:true}]
  const commit = async (files, message) => {
    const ref = await api(`/git/ref/heads/${cfg.branch}`);
    const head = ref.object.sha;
    const base = await api(`/git/commits/${head}`);
    const tree = await api("/git/trees", { method: "POST", body: JSON.stringify({
      base_tree: base.tree.sha,
      tree: files.map(f => ({ path: f.path, mode: "100644", type: "blob", sha: f.del ? null : f.sha }))
    }) });
    const c = await api("/git/commits", { method: "POST", body: JSON.stringify({ message, tree: tree.sha, parents: [head] }) });
    await api(`/git/refs/heads/${cfg.branch}`, { method: "PATCH", body: JSON.stringify({ sha: c.sha }) });
  };

  /* ---------- state ---------- */
  let data = { site: {}, cats: {}, works: [] }, dirty = false, pendingDel = [], online = false;
  const setDirty = v => { dirty = v; $("#saveBtn").disabled = !online || !v; $("#conn").classList.toggle("dirty", v && online); if (online) $("#conn span").textContent = v ? "تغييرات غير محفوظة" : "متصل ومحفوظ"; };

  const loadRemote = async () => {
    const f = await api(`/contents/data/content.json?ref=${encodeURIComponent(cfg.branch)}`);
    return JSON.parse(utf8b64(f.content));
  };
  const loadLocal = async () => (await fetch("data/content.json", { cache: "no-cache" })).json();

  const connect = async () => {
    try { data = await loadRemote(); online = true; }
    catch (e) { online = false; throw e; }
    $("#connect").hidden = true; $("#demoHint").hidden = true;
    $("#conn").classList.add("ok"); setDirty(false); render();
  };

  /* ---------- render ---------- */
  const catOpts = sel => Object.entries(data.cats || {}).filter(([k]) => k !== "all").map(([k, v]) => `<option value="${esc(k)}" ${k === sel ? "selected" : ""}>${esc(v)}</option>`).join("");
  const render = () => {
    const W = data.works || [], S = data.site || {};
    $("#brandName").textContent = S.brand || "MJ";
    $("#count").textContent = W.length;
    $("#wlist").innerHTML = W.length ? W.map((w, i) => `
      <li>
        <div class="thumb ${w.ratio === "9:16" ? "v" : ""}" style="--ph:${ph(w)}">${w.poster ? `<img src="${esc(safeUrl(w.poster))}" alt="" loading="lazy">` : ""}</div>
        <div class="winfo">
          <h3>${esc(w.title)}</h3>
          <p><span>${esc(w.client)}</span><span class="badge">${esc(data.cats?.[w.cat] || w.cat)}</span><span class="badge">${esc(w.ratio)}</span>${w.sample ? '<span class="badge">تجريبي</span>' : ""}${S.showreel?.src && S.showreel.src === w.src ? '<span class="badge g">العرض الرئيسي</span>' : ""}</p>
        </div>
        <div class="wact">
          <button class="ib ${S.showreel?.src && S.showreel.src === w.src ? "on" : ""}" data-a="star" data-i="${i}" title="اجعله فيديو الواجهة" aria-label="اجعله فيديو الواجهة" ${!w.src || w.ratio !== "16:9" ? "disabled" : ""}>${svg("star")}</button>
          <button class="ib" data-a="link" data-i="${i}" title="نسخ رابط العمل" aria-label="نسخ رابط العمل">${svg("link")}</button>
          <button class="ib" data-a="up" data-i="${i}" aria-label="تحريك للأعلى" ${i === 0 ? "disabled" : ""}>${svg("up")}</button>
          <button class="ib" data-a="down" data-i="${i}" aria-label="تحريك للأسفل" ${i === W.length - 1 ? "disabled" : ""}>${svg("down")}</button>
          <button class="ib" data-a="edit" data-i="${i}" aria-label="تعديل">${svg("edit")}</button>
          <button class="ib del" data-a="del" data-i="${i}" aria-label="حذف">${svg("del")}</button>
        </div>
      </li>`).join("") : `<li><p class="meta">ماكو أعمال بعد. ابدأ من تبويب "إضافة فيديو".</p></li>`;
    $("#aCat").innerHTML = catOpts();
    $("#dropSamplesWrap").hidden = !W.some(w => w.sample);
    $("#sBrand").value = S.brand || ""; $("#sTag").value = S.tagline || "";
    $("#sWa").value = S.whatsapp || ""; $("#sIg").value = S.instagram || ""; $("#sMail").value = S.email || ""; $("#sCity").value = S.city || ""; $("#sPrice").value = S.priceFrom || ""; $("#sPriceNote").value = S.priceNote || ""; $("#sGc").value = S.goatcounter || "";
  };

  /* ---------- tabs ---------- */
  $$(".tabs button").forEach(b => b.onclick = () => {
    $$(".tabs button").forEach(x => x.setAttribute("aria-selected", x === b));
    $$(".tab").forEach(t => t.hidden = t.id !== `t-${b.dataset.t}`);
  });

  /* ---------- list actions ---------- */
  let editing = -1;
  $("#wlist").addEventListener("click", e => {
    const b = e.target.closest(".ib"); if (!b) return;
    const i = +b.dataset.i, W = data.works, w = W[i];
    if (b.dataset.a === "up" && i > 0) [W[i - 1], W[i]] = [W[i], W[i - 1]];
    if (b.dataset.a === "down" && i < W.length - 1) [W[i + 1], W[i]] = [W[i], W[i + 1]];
    if (b.dataset.a === "star") data.site.showreel = { src: w.src, poster: w.poster || "" };
    if (b.dataset.a === "del") {
      if (b.dataset.sure !== "1") { b.dataset.sure = "1"; toast("اضغط الحذف مرة ثانية للتأكيد"); setTimeout(() => delete b.dataset.sure, 3000); return; }
      W.splice(i, 1);
      [w.src, w.preview, w.poster].filter(p => p && !/^https?:/.test(p)).forEach(p => pendingDel.push(p));
      if (data.site.showreel?.src === w.src) data.site.showreel = { src: "", poster: "" };
      toast(`انحذف "${w.title}". اضغط حفظ ونشر حتى يتطبق على الموقع.`);
    }
    if (b.dataset.a === "link") {
      const url = siteUrl() + "#" + w.id;
      navigator.clipboard?.writeText(url).then(() => toast("انسخ الرابط: " + url), () => toast(url, 8000)); return;
    }
    if (b.dataset.a === "edit") {
      editing = i; eNew = { poster: null, video: null };
      $("#eCat").innerHTML = catOpts(w.cat);
      $("#eTitle").value = w.title || ""; $("#eClient").value = w.client || ""; $("#eRatio").value = w.ratio || "16:9"; $("#eDesc").value = w.desc || "";
      const th = $("#eThumb"); th.classList.toggle("v", w.ratio === "9:16");
      th.style.backgroundImage = safeUrl(w.poster) ? `url("${encodeURI(safeUrl(w.poster)).replace(/["()]/g, c => "%" + c.charCodeAt(0).toString(16))}")` : ph(w);
      eV.hidden = true; eV.removeAttribute("src"); $("#eSeek").hidden = true; $("#eNote").textContent = "";
      $("#eFrameBtn").disabled = !w.src;
      $("#edit").showModal(); return;
    }
    setDirty(true); render();
  });
  /* edit dialog: new poster image, a frame from the video, or a replacement video */
  let eNew = { poster: null, video: null }, pendingFiles = [];
  const eV = $("#eV");
  const siteUrl = () => location.href.replace(/admin\.html.*$/, "").replace(/[#?].*$/, "");
  $("#ePoster").onchange = e => { const f = e.target.files[0]; if (!f) return; eNew.poster = f; $("#eThumb").style.backgroundImage = `url("${URL.createObjectURL(f)}")`; eV.hidden = true; $("#eNote").textContent = "غلاف جديد جاهز"; };
  $("#eVideo").onchange = e => {
    const f = e.target.files[0]; if (!f) return;
    if (f.size > 400 * 1048576) { $("#eNote").textContent = "الفيديو أكبر من 400 ميغا"; return; }
    eNew.video = f; eV.src = URL.createObjectURL(f); eV.hidden = false; $("#eFrameBtn").disabled = false;
    eV.onloadedmetadata = () => { $("#eSeek").max = eV.duration.toFixed(1); $("#eSeek").value = Math.min(1, eV.duration / 3).toFixed(1); eV.currentTime = +$("#eSeek").value; $("#eSeek").hidden = false; $("#eRatio").value = eV.videoHeight > eV.videoWidth ? "9:16" : "16:9"; };
    $("#eNote").textContent = "فيديو جديد جاهز، وتكدر تختار لقطة الغلاف منه";
  };
  $("#eFrameBtn").onclick = () => {
    const w = data.works[editing]; if (!eNew.video && w?.src) { eV.src = w.src; }
    eV.hidden = false; eV.onloadedmetadata = () => { $("#eSeek").max = eV.duration.toFixed(1); eV.currentTime = +$("#eSeek").value; $("#eSeek").hidden = false; };
    eNew.frame = true; $("#eNote").textContent = "حرّك الشريط واختار اللقطة";
  };
  $("#eSeek").oninput = e => { eV.currentTime = +e.target.value; eNew.frame = true; };
  $("#edit").addEventListener("close", async () => {
    if ($("#edit").returnValue !== "ok" || editing < 0) return;
    const w = data.works[editing]; editing = -1;
    Object.assign(w, { title: $("#eTitle").value.trim(), client: $("#eClient").value.trim(), cat: $("#eCat").value, ratio: $("#eRatio").value, desc: $("#eDesc").value.trim() });
    setDirty(true); render();
    if (!eNew.poster && !eNew.video && !eNew.frame) return;
    if (!online) { toast("لازم تربط اللوحة بـ GitHub حتى ترفع ملفات"); return; }
    const stamp = Date.now().toString(36), base = w.id || ("w" + stamp);
    try {
      $("#saveBtn").disabled = true;
      if (eNew.video) {
        const up = await shrink(eNew.video, (p, n) => toast(`الفيديو كبير، جاري ضغطه${n > 1 ? " (مرة ثانية)" : ""}… ${Math.round(p * 100)}%`, 60000));
        const vPath = `videos/${base}-${stamp}.${up.ext}`;
        const sha = await blobUpload(await fileB64(up.blob), p => toast(`جاري رفع الفيديو… ${Math.round(p * 100)}%`, 60000));
        if (w.src && !/^https?:/.test(w.src)) pendingDel.push(w.src);
        if (data.site.showreel?.src === w.src) data.site.showreel.src = vPath;
        w.src = vPath; pendingFiles.push({ path: vPath, sha }); if (eV.videoWidth) w.ratio = eV.videoHeight > eV.videoWidth ? "9:16" : "16:9";
        toast("جاري تجهيز نسخة المعاينة الخفيفة…", 60000);
        const pre = await makePreview(eV);
        if (pre) { const pPath = `videos/${base}-${stamp}-preview.${pre.ext}`; pendingFiles.push({ path: pPath, sha: await blobUpload(await fileB64(pre.blob)) }); if (w.preview) pendingDel.push(w.preview); w.preview = pPath; }
      }
      let img = eNew.poster;
      if (!img && (eNew.frame || eNew.video) && eV.videoWidth) img = await grabFrom(eV);
      if (img) {
        const pPath = `posters/${base}-${stamp}.jpg`;
        pendingFiles.push({ path: pPath, sha: await blobUpload(await fileB64(img)) });
        if (w.poster && !/^https?:/.test(w.poster)) pendingDel.push(w.poster);
        if (data.site.showreel?.src === w.src) data.site.showreel.poster = pPath;
        w.poster = pPath;
      }
      delete w.sample; toast("الملفات جاهزة. اضغط حفظ ونشر."); render();
    } catch (err) { console.error(err); toast("صار خطأ بالرفع: " + err.message, 6000); }
    setDirty(true);
  });

  /* ---------- settings ---------- */
  $("#setForm").addEventListener("input", () => {
    Object.assign(data.site, { brand: $("#sBrand").value.trim(), tagline: $("#sTag").value.trim(), whatsapp: (n => /^07\d{9}$/.test(n) ? "964" + n.slice(1) : n.replace(/^00/, ""))($("#sWa").value.replace(/\D/g, "")), instagram: $("#sIg").value.trim(), email: $("#sMail").value.trim(), city: $("#sCity").value.trim(), priceFrom: $("#sPrice").value.replace(/\D/g, ""), priceNote: $("#sPriceNote").value.trim(), goatcounter: $("#sGc").value.trim().toLowerCase().replace(/[^a-z0-9-]/g, "") });
    $("#brandName").textContent = data.site.brand || "MJ"; setDirty(true);
  });
  $("#logout").onclick = () => { store.clear(); cfg = null; online = false; location.reload(); };

  /* ---------- save ---------- */
  const contentFile = async () => ({ path: "data/content.json", sha: await blobUpload(b64utf8(JSON.stringify(data, null, 2) + "\n")) });
  $("#saveBtn").onclick = async () => {
    const btn = $("#saveBtn"); btn.disabled = true; btn.textContent = "جاري الحفظ…";
    try {
      const files = [...pendingFiles, await contentFile(), ...[...new Set(pendingDel)].map(path => ({ path, del: true }))];
      await commit(files, "تحديث محتوى الموقع من لوحة التحكم");
      pendingDel = []; pendingFiles = []; setDirty(false);
      toast("انحفظ. الموقع يتحدث خلال دقيقة تقريباً.");
    } catch (e) { console.error(e); toast("صار خطأ بالحفظ: " + e.message, 6000); setDirty(true); }
    btn.textContent = "حفظ ونشر";
  };
  addEventListener("beforeunload", e => { if (dirty && online) e.preventDefault(); });

  /* ---------- add video ---------- */
  let file = null;
  const pv = $("#pv"), drop = $("#drop");
  const pick = f => {
    if (!f || !f.type.startsWith("video/")) { toast("اختار ملف فيديو (MP4)"); return; }
    file = f;
    pv.src = URL.createObjectURL(f); pv.hidden = false; drop.classList.add("has");
    pv.onloadedmetadata = () => {
      const vert = pv.videoHeight > pv.videoWidth;
      $("#aRatio").value = vert ? "9:16" : "16:9";
      $("#seek").max = pv.duration.toFixed(1); $("#seek").value = Math.min(1, pv.duration / 3).toFixed(1);
      pv.currentTime = +$("#seek").value;
      const mb = f.size / 1048576;
      $("#fileMeta").textContent = `${pv.videoWidth}×${pv.videoHeight} · ${pv.duration.toFixed(1)} ثانية · ${mb.toFixed(1)}MB${mb > 400 ? " · كبير جداً" : mb > 34 ? " · راح ينضغط تلقائياً قبل الرفع" : ""}`;
      $("#framePick").hidden = false;
      if (!$("#aTitle").value) $("#aTitle").value = f.name.replace(/\.[^.]+$/, "").replace(/[-_]+/g, " ");
    };
  };
  $("#file").onchange = e => pick(e.target.files[0]);
  ["dragenter", "dragover"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.add("over"); }));
  ["dragleave", "drop"].forEach(t => drop.addEventListener(t, e => { e.preventDefault(); drop.classList.remove("over"); }));
  drop.addEventListener("drop", e => pick(e.dataTransfer.files[0]));
  $("#seek").oninput = e => { pv.currentTime = +e.target.value; };

  const grabFrom = v => new Promise(ok => {
    const vert = v.videoHeight > v.videoWidth, scale = Math.min(1, (vert ? 1280 : 1920) / Math.max(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * scale); c.height = Math.round(v.videoHeight * scale);
    c.getContext("2d").drawImage(v, 0, 0, c.width, c.height);
    c.toBlob(ok, "image/jpeg", .84);
  });
  const grabPoster = () => grabFrom(pv);
  /* GitHub refuses big files sent from the browser (37MB went through, 52MB did not), so a video over 34MB is re-encoded here first (real time, keeps sound) */
  const MAXB = 34 * 1048576;
  const shrink = async (file, onProg) => {
    if (file.size <= MAXB) return { blob: file, ext: /\.webm$/i.test(file.name) ? "webm" : "mp4" }; // .mov (H.264) is served as .mp4 so every browser plays it
    const type = ["video/mp4;codecs=avc1,mp4a.40.2", "video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9,opus", "video/webm"].find(t => window.MediaRecorder && MediaRecorder.isTypeSupported(t));
    const url = URL.createObjectURL(file);
    const open = async () => {
      const v = document.createElement("video"); v.playsInline = true; v.preload = "auto"; v.src = url; v.volume = 0.0001;
      await new Promise((ok, no) => { v.onloadedmetadata = ok; v.onerror = () => no(new Error("ما گدرت أقرا الفيديو")); });
      return v;
    };
    try {
      const dur = (await open()).duration || 0;
      if (!type || !HTMLMediaElement.prototype.captureStream || !dur) throw new Error("الفيديو أكبر من 34 ميغا، وهذا المتصفح ما يگدر يضغطه. جرب Chrome أو Edge.");
      let bps = Math.min(9e6, Math.floor(MAXB * 8 * 0.9 / dur) - 160000);
      if (bps < 2.2e6) throw new Error("الفيديو طويل وحجمه كبير. خلي الفيديو أقصر من دقيقة ونص، أو اضغطه قبل الرفع.");
      const pass = async n => {
        const v = await open(), st = v.captureStream(), parts = [];
        const rec = new MediaRecorder(st, { mimeType: type, videoBitsPerSecond: bps, audioBitsPerSecond: 160000 });
        rec.ondataavailable = e => e.data.size && parts.push(e.data);
        const stopped = new Promise(r => rec.onstop = r);
        await v.play(); rec.start(1000);
        await new Promise(done => { const t = setInterval(() => { onProg?.(Math.min(1, v.currentTime / dur), n); if (v.ended || v.currentTime >= dur - 0.05) { clearInterval(t); done(); } }, 100); });
        if (rec.state !== "inactive") rec.stop();
        await stopped; v.pause(); v.removeAttribute("src"); v.load();
        return new Blob(parts, { type: type.split(";")[0] });
      };
      let blob = await pass(1);
      if (blob.size > MAXB * 1.15) { bps = Math.max(1.5e6, Math.floor(bps * MAXB / blob.size * 0.85)); blob = await pass(2); }
      if (blob.size > 38 * 1048576) throw new Error("ما گدرت أصغّر الفيديو كفاية. خليه أقصر وجرب.");
      return { blob, ext: type.includes("mp4") ? "mp4" : "webm" };
    } finally { URL.revokeObjectURL(url); }
  };
  /* light preview clip (about 5 seconds, 720p, no sound) recorded in the browser, so cards load fast on phones */
  const makePreview = async v => {
    if (!window.MediaRecorder || !v.videoWidth) return null;
    const type = ["video/mp4;codecs=avc1", "video/mp4", "video/webm;codecs=vp9", "video/webm"].find(t => MediaRecorder.isTypeSupported(t));
    if (!type) return null;
    const vert = v.videoHeight > v.videoWidth, scale = Math.min(1, 720 / Math.min(v.videoWidth, v.videoHeight));
    const c = document.createElement("canvas"); c.width = Math.round(v.videoWidth * scale / 2) * 2; c.height = Math.round(v.videoHeight * scale / 2) * 2;
    const g = c.getContext("2d"), rec = new MediaRecorder(c.captureStream(30), { mimeType: type, videoBitsPerSecond: 1800000 }), parts = [];
    rec.ondataavailable = e => e.data.size && parts.push(e.data);
    const len = Math.min(5, v.duration || 5), start = Math.max(0, Math.min((v.duration || 0) - len, (v.duration || 0) * 0.15));
    v.muted = true; v.currentTime = start; await new Promise(r => v.onseeked = r);
    rec.start(); await v.play();
    await new Promise(done => { const draw = () => { g.drawImage(v, 0, 0, c.width, c.height); if (v.currentTime - start < len && !v.ended) requestAnimationFrame(draw); else done(); }; draw(); });
    v.pause(); rec.stop(); await new Promise(r => rec.onstop = r);
    return { blob: new Blob(parts, { type: type.split(";")[0] }), ext: type.includes("mp4") ? "mp4" : "webm" };
  };

  $("#addForm").addEventListener("submit", async e => {
    e.preventDefault();
    const msg = $("#addMsg"), bar = $("#progBar"), btn = $("#upBtn");
    msg.classList.remove("err");
    if (!online) { msg.textContent = "لازم تربط اللوحة بـ GitHub أولاً."; msg.classList.add("err"); $("#connect").hidden = false; return; }
    if (!file) { msg.textContent = "اختار فيديو أولاً."; msg.classList.add("err"); return; }
    if (file.size > 400 * 1048576) { msg.textContent = "الفيديو كلش كبير (أكثر من 400 ميغا). صدّره بحجم أصغر وجرب."; msg.classList.add("err"); return; }
    btn.disabled = true; $("#prog").hidden = false; bar.style.width = "2%";
    try {
      const id = "w" + Date.now().toString(36);
      msg.textContent = "جاري تجهيز الملف…";
      const poster = await grabPoster();
      const up = await shrink(file, (p, n) => { bar.style.width = `${2 + p * 30}%`; msg.textContent = `الفيديو كبير، جاري ضغطه${n > 1 ? " (مرة ثانية)" : ""}… ${Math.round(p * 100)}% · خلي الصفحة مفتوحة`; });
      const vPath = `videos/${id}.${up.ext}`, pPath = `posters/${id}.jpg`;
      const vB64 = await fileB64(up.blob);
      msg.textContent = "جاري رفع الفيديو…";
      const vSha = await blobUpload(vB64, p => { bar.style.width = `${32 + p * 58}%`; msg.textContent = `جاري رفع الفيديو… ${Math.round(p * 100)}%`; });
      const pSha = await blobUpload(await fileB64(poster));
      bar.style.width = "91%"; msg.textContent = "جاري تجهيز نسخة المعاينة الخفيفة…";
      let prePath = "", preSha = "";
      try { const pre = await makePreview(pv); if (pre) { prePath = `videos/${id}-preview.${pre.ext}`; preSha = await blobUpload(await fileB64(pre.blob)); } } catch (er) { console.warn("preview skipped", er); }
      bar.style.width = "95%"; msg.textContent = "جاري النشر…";
      const item = { id, title: $("#aTitle").value.trim(), client: $("#aClient").value.trim(), cat: $("#aCat").value, ratio: pv.videoWidth ? (pv.videoHeight > pv.videoWidth ? "9:16" : "16:9") : $("#aRatio").value, desc: $("#aDesc").value.trim(), src: vPath, preview: prePath, poster: pPath };
      if ($("#dropSamples").checked) data.works = data.works.filter(w => !w.sample);
      data.works.unshift(item);
      if (!data.site.showreel?.src && item.ratio === "16:9") data.site.showreel = { src: vPath, poster: pPath };
      const files = [{ path: vPath, sha: vSha }, { path: pPath, sha: pSha }, ...(preSha ? [{ path: prePath, sha: preSha }] : []), ...pendingFiles, await contentFile(), ...[...new Set(pendingDel)].map(path => ({ path, del: true }))];
      await commit(files, `إضافة عمل: ${item.title}`);
      pendingDel = []; pendingFiles = []; bar.style.width = "100%";
      msg.textContent = `تم! "${item.title}" راح يظهر بالموقع خلال دقيقة تقريباً.`;
      setDirty(false); render();
      e.target.reset(); file = null; pv.hidden = true; pv.removeAttribute("src"); drop.classList.remove("has"); $("#framePick").hidden = true;
    } catch (err) { console.error(err); msg.textContent = "صار خطأ بالرفع: " + err.message; msg.classList.add("err"); }
    btn.disabled = false; setTimeout(() => { $("#prog").hidden = true; bar.style.width = "0"; }, 1500);
  });

  /* ---------- stats (GoatCounter public counters) ---------- */
  const num = s => +String(s || "0").replace(/[^\d]/g, "") || 0;
  const loadStats = async () => {
    const code = data.site?.goatcounter, msg = $("#stMsg");
    $("#stHelp").open = !code; $("#stDash").hidden = !code;
    if (!code) { msg.textContent = "الإحصائيات مو مفعّلة بعد. اتبع الخطوات تحت."; return; }
    $("#stDash").href = `https://${code}.goatcounter.com`;
    msg.classList.remove("err"); msg.textContent = "جاري جلب الأرقام…";
    const get = async p => { try { const r = await fetch(`https://${code}.goatcounter.com/counter/${encodeURIComponent(p)}.json`); return r.ok ? num((await r.json()).count) : 0; } catch { return 0; } };
    try {
      const [total, wa] = await Promise.all([get("TOTAL"), get("whatsapp")]);
      const vids = await Promise.all((data.works || []).filter(w => !w.sample).map(async w => [w.title, await get("video-" + w.id)]));
      vids.sort((a, b) => b[1] - a[1]);
      const sum = vids.reduce((s, v) => s + v[1], 0), max = Math.max(1, ...vids.map(v => v[1]));
      $("#stTotal").textContent = total.toLocaleString("ar-IQ"); $("#stWa").textContent = wa.toLocaleString("ar-IQ"); $("#stVid").textContent = sum.toLocaleString("ar-IQ");
      $("#stBars").innerHTML = vids.length ? vids.map(([t, n]) => `<li><span>${esc(t)}</span><i style="width:${(n / max) * 100}%"></i><b>${n.toLocaleString("ar-IQ")}</b></li>`).join("") : "<li>ماكو أعمال حقيقية بعد.</li>";
      msg.textContent = total ? "" : "الأرقام صفر لحد الآن، أو خيار عرض العدادات مو مفعّل بـ GoatCounter.";
    } catch (e) { msg.textContent = "ما گدرت أجيب الأرقام: " + e.message; msg.classList.add("err"); }
  };
  $("#stRefresh").onclick = loadStats;
  $$(".tabs button").forEach(b => b.addEventListener("click", () => { if (b.dataset.t === "stats") loadStats(); }));

  /* ---------- connect form ---------- */
  const gh = location.hostname.match(/^([^.]+)\.github\.io$/i);
  $("#cOwner").value = cfg?.owner || gh?.[1] || "";
  $("#cRepo").value = cfg?.repo || (gh ? (location.pathname.split("/")[1] && !location.pathname.split("/")[1].includes(".") ? location.pathname.split("/")[1] : `${gh[1]}.github.io`) : "");
  $("#cBranch").value = cfg?.branch || "main";
  $("#showConn").onclick = () => { $("#connect").hidden = false; $("#connect").scrollIntoView({ behavior: "smooth" }); };
  $("#connForm").addEventListener("submit", async e => {
    e.preventDefault();
    cfg = { owner: $("#cOwner").value.trim(), repo: $("#cRepo").value.trim(), branch: $("#cBranch").value.trim() || "main", token: $("#cToken").value.trim() };
    if (!/^[A-Za-z0-9-]{1,39}$/.test(cfg.owner) || !/^[A-Za-z0-9._-]{1,100}$/.test(cfg.repo) || !/^[A-Za-z0-9._\/-]{1,100}$/.test(cfg.branch) || !/^(github_pat_|ghp_)[A-Za-z0-9_]{20,}$/.test(cfg.token)) {
      $("#connMsg").textContent = "تأكد من اسم الحساب والمستودع، والمفتاح لازم يبدي بـ github_pat_"; $("#connMsg").classList.add("err"); cfg = null; return;
    }
    $("#connMsg").textContent = "جاري الاتصال…"; $("#connMsg").classList.remove("err");
    try { await connect(); store.set(cfg, $("#cKeep").checked); $("#cToken").value = ""; toast("تم الربط بنجاح"); }
    catch (err) { $("#connMsg").textContent = err.status === 401 ? "المفتاح غير صحيح أو منتهي." : err.status === 404 ? "ما لكيت المستودع أو ملف المحتوى. تأكد من الاسم وصلاحيات المفتاح." : "ما صار الاتصال: " + err.message; $("#connMsg").classList.add("err"); }
  });

  /* ---------- boot ---------- */
  if (cfg?.token) {
    try { await connect(); } catch (e) { console.warn(e); $("#connect").hidden = false; $("#connMsg").textContent = "انقطع الربط، أعد إدخال المفتاح."; }
  }
  if (!online) {
    $("#demoHint").hidden = false; if (!cfg) $("#connect").hidden = false;
    try { data = await loadLocal(); } catch {}
    render(); setDirty(false);
  }
})();
