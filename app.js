/* Us — a little website for long-distance couples.
 * Everything is stored in this browser (localStorage). Use Export/Import
 * in Settings to share with your partner's device. */
(() => {
  "use strict";

  // ---------- Data ----------
  const KEY = "us-data-v1";
  const blank = () => ({
    settings: {
      nameA: "", cityA: "", tzA: "", wakeA: "08:00", sleepA: "23:00",
      nameB: "", cityB: "", tzB: "", wakeB: "08:00", sleepB: "23:00",
      since: "", me: "A", u: 0,
    },
    plans: [], notes: [], bucket: [], memories: [], daily: [],
    mood: { A: null, B: null },
    pings: { A: null, B: null },
    deleted: {},
  });

  let data = load();
  function load() {
    try {
      const raw = JSON.parse(localStorage.getItem(KEY));
      if (raw) return Object.assign(blank(), raw, { settings: Object.assign(blank().settings, raw.settings), pings: Object.assign(blank().pings, raw.pings) });
    } catch (_) { /* ignore */ }
    return blank();
  }
  // Local copy: the only store when the page runs on its own (e.g. GitHub
  // Pages), and a quick-start cache when the shared database is connected.
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); return true; }
    catch (_) { if (!db) toast("This browser's storage is full — try removing some photos."); return false; }
  }
  const uid = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 8);
  const now = () => Date.now();
  // ---------- Who's who ----------
  // On the shared page each of you is signed in with your claude.ai account.
  // members/<your id> holds your own details; the first two people to join
  // are "A" and "B" (in the order they joined). On its own, without sign-in,
  // the page has one user: you are "A" and your partner is "B".
  const PERSON_KEYS = ["name", "city", "tz", "wake", "sleep"];
  let viewer = { id: null, name: "", avatarUrl: "" };
  let members = [], membersLoaded = false, legacy = null, joinFilled = false;
  const rawMood = {}, rawPings = {};
  const slotIds = () => ({ A: members[0]?.id || null, B: members[1]?.id || null });
  function getMe() {
    if (!db) return "A";
    const i = members.findIndex((m) => m.id === viewer.id);
    return i === 0 ? "A" : i === 1 ? "B" : null;
  }
  const otherOf = (p) => (p === "B" ? "A" : "B");
  function applyMembers() {
    if (!db) return;
    const ids = slotIds(), def = blank().settings;
    ["A", "B"].forEach((p) => {
      const m = members[p === "A" ? 0 : 1];
      PERSON_KEYS.forEach((k) => (data.settings[k + p] = (m && typeof m[k] === "string" && m[k]) || def[k + p]));
      data.mood[p] = ids[p] ? rawMood[ids[p]] || null : null;
      data.pings[p] = ids[p] ? rawPings[ids[p]] || null : null;
    });
  }

  // ---------- Shared database ----------
  // When hosted with the db capability, every item lives in the shared
  // database so both partners see changes live: plans/<id>, notes/<id>,
  // bucket/<id>, memories/<id>, daily/<YYYY-MM-DD>, us/settings (the date
  // you got together), and per person members/<id>, mood/<id>, pings/<id>
  // (each person can only change their own).
  const LISTS = ["plans", "notes", "bucket", "memories", "daily"];
  let db = null, assets = null, dbReadOnly = false;
  const plain = (o) => JSON.parse(JSON.stringify(o));

  function dbFail(e) {
    const code = e && e.code;
    if (code === "quota_exceeded") toast("The shared database is full — delete some old items or photos.");
    else if (code === "invalid_argument" && !dbReadOnly) { dbReadOnly = true; toast("You can view but not edit — ask your partner to invite you as an Editor."); }
    else toast("Couldn't save to the cloud — check your connection.");
    setSync("error");
  }
  async function writeDoc(path, body) {
    if (!db) return save();
    try { await db.doc(path).set(plain(body)); setSync("ok"); return true; }
    catch (e) {
      if (e && e.code === "unavailable") {
        await new Promise((r) => setTimeout(r, 400 + Math.random() * 800));
        try { await db.doc(path).set(plain(body)); setSync("ok"); return true; } catch (e2) { dbFail(e2); return false; }
      }
      dbFail(e); return false;
    }
  }
  async function putItem(list, item) {
    item.u = now();
    save();
    return writeDoc(`${list}/${item.id}`, item);
  }
  async function removeItem(list, id) {
    data[list] = data[list].filter((x) => x.id !== id);
    data.deleted[id] = now();
    save();
    if (db) { try { await db.doc(`${list}/${id}`).delete(); } catch (e) { dbFail(e); } }
  }
  const putMood = (p) => { save(); return db ? writeDoc("mood/" + viewer.id, data.mood[p] || {}) : true; };

  function setSync(state) {
    const el = $("#syncBadge"), info = $("#syncInfo");
    const map = {
      local: ["📱 This device", "Saved in this browser only. Open the shared page on claude.ai to sync with your partner automatically."],
      connecting: ["⏳ Connecting…", "Connecting to your shared database…"],
      ok: ["☁️ Synced", "Everything saves to your shared database and shows up live on your partner's device."],
      slow: ["⚠️ Offline?", "Can't reach the shared database right now — showing what was saved last. Changes will sync when you're back online."],
      error: ["⚠️ Not saved", "The last change didn't reach the shared database. Check your connection and try again."],
    };
    const [label, text] = map[state] || map.local;
    if (el) { el.textContent = label; el.dataset.state = state; el.title = text; }
    if (info) info.textContent = text;
  }

  async function connectDb() {
    if (!window.claude || typeof window.claude.use !== "function") { setSync("local"); return; }
    setSync("connecting");
    try { db = await window.claude.use("db"); } catch (_) { db = null; }
    try { assets = await window.claude.use("assets"); } catch (_) { assets = null; }
    if (!db) { setSync("local"); return; }
    try {
      const u = await window.claude.use("user");
      if (u) { const m = await u.me(); viewer = { id: m.id, name: m.name || "", avatarUrl: m.avatarUrl || "" }; }
    } catch (_) { /* no identity */ }
    legacy = Object.assign({}, data.settings);
    $$(".local-only").forEach((el) => (el.hidden = true));
    $(".partner-edit").hidden = true; $(".partner-view").hidden = false;
    $(".partner-edit").disabled = true;
    applyMembers(); renderAll(); updateJoin();

    // First time on the shared database: move anything saved in this browser up.
    try {
      const [s0, ...lists] = await Promise.all([db.doc("us/settings").get(), ...LISTS.map((l) => db.collection(l).limit(1).get())]);
      const remoteEmpty = !s0.exists && lists.every((q) => q.empty);
      if (remoteEmpty && LISTS.some((l) => data[l].length)) {
        if (legacy.since) await writeDoc("us/settings", { since: legacy.since });
        for (const l of LISTS) for (const it of data[l]) await writeDoc(`${l}/${it.id}`, it);
        toast("Moved your saved data to the shared database ☁️");
      }
    } catch (_) { /* subscriptions below report problems */ }

    const timer = setTimeout(() => setSync("slow"), 10000);
    const live = (meta) => { if (!meta.fromCache) { clearTimeout(timer); setSync("ok"); } };
    const onErr = (e) => { clearTimeout(timer); if (e && e.code !== "revoked") dbFail(e); else setSync("slow"); };

    LISTS.forEach((l) => (l === "daily" ? db.collection(l).orderBy("date", "desc").limit(30) : db.collection(l)).onSnapshot((snap) => {
      data[l] = snap.docs.map((d) => Object.assign({}, d.data(), { id: d.id }));
      live(snap.metadata); save(); renderAll();
    }, onErr));
    db.doc("us/settings").onSnapshot((d) => {
      const body = d.exists ? d.data() : {};
      data.settings.since = typeof body.since === "string" ? body.since : "";
      if (body.nameA || body.nameB) legacy = Object.assign({}, body, legacy.nameA ? legacy : {});
      live(d.metadata); save(); renderAll();
    }, onErr);
    db.collection("members").onSnapshot((snap) => {
      members = snap.docs
        .map((d) => Object.assign({}, d.data(), { id: d.id }))
        .filter((m) => typeof m.name === "string" && m.name)
        .sort((x, y) => (x.joined || 0) - (y.joined || 0) || x.id.localeCompare(y.id));
      membersLoaded = !snap.metadata.fromCache || membersLoaded || snap.size > 0;
      applyMembers(); checkPartnerPing(false);
      live(snap.metadata); save(); renderAll(); updateJoin();
    }, onErr);
    db.collection("mood").onSnapshot((snap) => {
      for (const k of Object.keys(rawMood)) delete rawMood[k];
      snap.docs.forEach((d) => (rawMood[d.id] = d.data()));
      applyMembers(); live(snap.metadata); save(); renderMood(); renderClocks();
    }, onErr);
    db.collection("pings").onSnapshot((snap) => {
      // Keep my own taps that haven't finished saving yet.
      for (const k of Object.keys(rawPings)) if (!(k === viewer.id && pingPending)) delete rawPings[k];
      snap.docs.forEach((d) => { if (!(d.id === viewer.id && pingPending)) rawPings[d.id] = d.data(); });
      applyMembers(); checkPartnerPing(true);
      live(snap.metadata); save(); renderThinking(); renderStats();
    }, onErr);
  }
  // Partner just tapped "thinking of you": celebrate on this screen.
  let seenPartnerPing = null, pingPending = false;
  function checkPartnerPing(celebrate) {
    const mine = getMe(); if (!mine) return;
    const partner = otherOf(mine), last = (data.pings[partner] && data.pings[partner].last) || 0;
    if (!slotIds()[partner]) return;
    if (celebrate && seenPartnerPing !== null && last > seenPartnerPing) { hearts(); toast(`${nameOf(partner)} is thinking of you 💭`); }
    seenPartnerPing = last;
  }

  // ---------- Joining ----------
  function updateJoin() {
    const notice = $("#notice");
    let msg = "";
    if (db && !viewer.id) msg = "Sign in to claude.ai to join this page — until then you can only look around.";
    else if (db && membersLoaded && !getMe() && members.length >= 2) {
      msg = `This page belongs to ${members[0].name} & ${members[1].name}. You can look around, but only they can add things.`;
      dbReadOnly = true;
    }
    notice.textContent = msg; notice.hidden = !msg;
    const show = !!(db && viewer.id && membersLoaded && !getMe() && members.length < 2);
    document.body.classList.toggle("joining", show);
    $("#join").hidden = !show;
    if (show) {
      const jf = $("#joinForm"), first = members[0];
      $("#joinTitle").textContent = first ? `${first.name} is waiting for you 💕` : "Welcome 💕";
      $("#joinSub").textContent = first
        ? `You're signed in. Add your details to join ${first.name} here — after that, everything you add shows up as you.`
        : "You're signed in. Tell us a little about you — this links your account to this page, so everything you add shows up as you. Then invite your partner.";
      const av = $("#joinAvatar"); av.hidden = !viewer.avatarUrl; if (viewer.avatarUrl) av.src = viewer.avatarUrl;
      if (!joinFilled) {
        joinFilled = true;
        const slot = first ? "B" : "A", old = legacy || {};
        jf.name.value = old["name" + slot] || viewer.name || "";
        jf.city.value = old["city" + slot] || "";
        jf.tz.value = (findCity(jf.city.value) || [])[3] || old["tz" + slot] || localTZ;
        jf.wake.value = old["wake" + slot] || "08:00";
        jf.sleep.value = old["sleep" + slot] || "23:00";
      }
    }
    // Greeting in the top bar once you're in.
    const mine = getMe(), hello = $("#hello");
    hello.hidden = !(db && mine);
    if (db && mine) {
      $("#helloName").textContent = `Hi, ${nameOf(mine)}`;
      const img = $("#helloAvatar"); img.hidden = !viewer.avatarUrl; if (viewer.avatarUrl) img.src = viewer.avatarUrl;
    }
  }
  document.getElementById("joinForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target, btn = f.querySelector("button[type=submit]");
    const body = { name: f.name.value.trim(), city: f.city.value.trim(), tz: f.tz.value, wake: f.wake.value, sleep: f.sleep.value, joined: now() };
    if (!body.name) return;
    btn.disabled = true; btn.textContent = "Joining…";
    const ok = await writeDoc("members/" + viewer.id, body);
    btn.disabled = false; btn.textContent = "Join";
    if (!ok) return;
    if (!members.some((m) => m.id === viewer.id)) members.push(Object.assign({}, body, { id: viewer.id }));
    applyMembers(); renderAll(); updateJoin(); loadWeather();
    showTab("home");
    toast(members.length < 2 ? "You're in! Now invite your partner from the Share menu 💌" : `You're in — welcome! 💞`);
  });

  // Page-made confirm dialog (browser confirm() is blocked on hosted pages).
  function ask(message, yes = "OK") {
    return new Promise((resolve) => {
      const m = $("#modal");
      $("#modalMsg").textContent = message;
      $("#modalYes").textContent = yes;
      m.hidden = false; $("#modalYes").focus();
      const done = (v) => { m.hidden = true; $("#modalYes").onclick = $("#modalNo").onclick = m.onkeydown = null; resolve(v); };
      $("#modalYes").onclick = () => done(true);
      $("#modalNo").onclick = () => done(false);
      m.onkeydown = (e) => { if (e.key === "Escape") done(false); };
    });
  }

  // ---------- Cities ----------
  const CITIES = [
    ["New York", 40.71, -74.01, "America/New_York"], ["Los Angeles", 34.05, -118.24, "America/Los_Angeles"],
    ["Chicago", 41.88, -87.63, "America/Chicago"], ["Toronto", 43.65, -79.38, "America/Toronto"],
    ["Vancouver", 49.28, -123.12, "America/Vancouver"], ["Mexico City", 19.43, -99.13, "America/Mexico_City"],
    ["São Paulo", -23.55, -46.63, "America/Sao_Paulo"], ["Buenos Aires", -34.6, -58.38, "America/Argentina/Buenos_Aires"],
    ["Bogotá", 4.71, -74.07, "America/Bogota"], ["Lima", -12.05, -77.04, "America/Lima"],
    ["London", 51.51, -0.13, "Europe/London"], ["Dublin", 53.35, -6.26, "Europe/Dublin"],
    ["Paris", 48.86, 2.35, "Europe/Paris"], ["Berlin", 52.52, 13.4, "Europe/Berlin"],
    ["Madrid", 40.42, -3.7, "Europe/Madrid"], ["Rome", 41.9, 12.5, "Europe/Rome"],
    ["Amsterdam", 52.37, 4.9, "Europe/Amsterdam"], ["Stockholm", 59.33, 18.07, "Europe/Stockholm"],
    ["Warsaw", 52.23, 21.01, "Europe/Warsaw"], ["Athens", 37.98, 23.73, "Europe/Athens"],
    ["Istanbul", 41.01, 28.98, "Europe/Istanbul"], ["Moscow", 55.76, 37.62, "Europe/Moscow"],
    ["Cairo", 30.04, 31.24, "Africa/Cairo"], ["Lagos", 6.52, 3.38, "Africa/Lagos"],
    ["Nairobi", -1.29, 36.82, "Africa/Nairobi"], ["Addis Ababa", 9.03, 38.74, "Africa/Addis_Ababa"],
    ["Johannesburg", -26.2, 28.05, "Africa/Johannesburg"], ["Casablanca", 33.57, -7.59, "Africa/Casablanca"],
    ["Dubai", 25.2, 55.27, "Asia/Dubai"], ["Riyadh", 24.71, 46.68, "Asia/Riyadh"],
    ["Doha", 25.29, 51.53, "Asia/Qatar"], ["Tehran", 35.69, 51.39, "Asia/Tehran"],
    ["Karachi", 24.86, 67.0, "Asia/Karachi"], ["Mumbai", 19.08, 72.88, "Asia/Kolkata"],
    ["Delhi", 28.61, 77.21, "Asia/Kolkata"], ["Dhaka", 23.81, 90.41, "Asia/Dhaka"],
    ["Bangkok", 13.76, 100.5, "Asia/Bangkok"], ["Singapore", 1.35, 103.82, "Asia/Singapore"],
    ["Jakarta", -6.21, 106.85, "Asia/Jakarta"], ["Manila", 14.6, 120.98, "Asia/Manila"],
    ["Hong Kong", 22.32, 114.17, "Asia/Hong_Kong"], ["Shanghai", 31.23, 121.47, "Asia/Shanghai"],
    ["Beijing", 39.9, 116.41, "Asia/Shanghai"], ["Seoul", 37.57, 126.98, "Asia/Seoul"],
    ["Tokyo", 35.68, 139.69, "Asia/Tokyo"], ["Sydney", -33.87, 151.21, "Australia/Sydney"],
    ["Melbourne", -37.81, 144.96, "Australia/Melbourne"], ["Perth", -31.95, 115.86, "Australia/Perth"],
    ["Auckland", -36.85, 174.76, "Pacific/Auckland"], ["Honolulu", 21.31, -157.86, "Pacific/Honolulu"],
  ];
  const findCity = (name) => CITIES.find((c) => c[0].toLowerCase() === (name || "").trim().toLowerCase());

  function distanceKm(a, b) {
    const R = 6371, rad = (d) => (d * Math.PI) / 180;
    const dLat = rad(b[1] - a[1]), dLon = rad(b[2] - a[2]);
    const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a[1])) * Math.cos(rad(b[1])) * Math.sin(dLon / 2) ** 2;
    return 2 * R * Math.asin(Math.sqrt(h));
  }

  // ---------- Time helpers ----------
  const localTZ = Intl.DateTimeFormat().resolvedOptions().timeZone;
  const tzOf = (p) => data.settings["tz" + p] || localTZ;
  const nameOf = (p) => data.settings["name" + p] || (p === (getMe() || "A") ? "You" : "Your partner");
  const fmtCache = {};
  function partsIn(tz, date) {
    const f = fmtCache[tz] || (fmtCache[tz] = new Intl.DateTimeFormat("en-US", {
      timeZone: tz, hour: "numeric", minute: "numeric", hourCycle: "h23",
      weekday: "short", month: "short", day: "numeric",
    }));
    const o = {};
    f.formatToParts(date).forEach((p) => (o[p.type] = p.value));
    return o;
  }
  const minutesIn = (tz, date) => { const p = partsIn(tz, date); return (+p.hour % 24) * 60 + +p.minute; };
  const timeIn = (tz, date) => date.toLocaleTimeString([], { timeZone: tz, hour: "numeric", minute: "2-digit" });
  const dateTimeIn = (tz, date) => date.toLocaleString([], { timeZone: tz, weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" });
  const hm = (s) => { const [h, m] = (s || "0:0").split(":").map(Number); return h * 60 + m; };

  function offsetMinutes(tz, date) {
    const p = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "numeric", day: "numeric", hour: "numeric", minute: "numeric", hourCycle: "h23" })
      .formatToParts(date).reduce((o, x) => ((o[x.type] = x.value), o), {});
    const asUTC = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour % 24, +p.minute);
    return Math.round((asUTC - Math.floor(date.getTime() / 60000) * 60000) / 60000);
  }

  function isAwake(p, date) {
    const m = minutesIn(tzOf(p), date);
    const w = hm(data.settings["wake" + p]), s = hm(data.settings["sleep" + p]);
    return w < s ? m >= w && m < s : m >= w || m < s;
  }

  function dayPeriod(min) {
    if (min < 300) return "🌙 night";
    if (min < 720) return "☀️ morning";
    if (min < 1020) return "🌤 afternoon";
    if (min < 1260) return "🌆 evening";
    return "🌙 night";
  }

  function humanDuration(ms) {
    const s = Math.max(0, Math.floor(ms / 1000));
    const d = Math.floor(s / 86400), h = Math.floor((s % 86400) / 3600), m = Math.floor((s % 3600) / 60);
    if (d > 0) return `${d}d ${h}h ${m}m`;
    return `${h}h ${m}m ${s % 60}s`;
  }

  const esc = (s) => String(s ?? "").replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c]);
  const $ = (sel, root = document) => root.querySelector(sel);
  const $$ = (sel, root = document) => [...root.querySelectorAll(sel)];

  function toast(msg) {
    const t = $("#toast");
    t.textContent = msg;
    t.classList.add("show");
    clearTimeout(toast._t);
    toast._t = setTimeout(() => t.classList.remove("show"), 2400);
  }

  // ---------- Tabs ----------
  function showTab(name) {
    $$("#tabs button").forEach((b) => b.classList.toggle("active", b.dataset.tab === name));
    $$(".tab-panel").forEach((p) => p.classList.toggle("active", p.id === name));
    try { history.replaceState(null, "", "#" + (name === "settings" ? "setup" : name)); } catch (_) { /* sandboxed */ }
    window.scrollTo({ top: 0 });
  }
  $("#tabs").addEventListener("click", (e) => { if (e.target.dataset.tab) showTab(e.target.dataset.tab); });
  document.addEventListener("click", (e) => { const g = e.target.closest("[data-goto]"); if (g) showTab(g.dataset.goto); });

  // ---------- Home ----------
  function renderHeader() {
    const a = data.settings.nameA, b = data.settings.nameB;
    $("#brandNames").textContent = a && b ? `${a} & ${b}` : "Us";
    $("#heroTitle").textContent = a && b ? `${a} & ${b}` : "Together, apart";
    const ca = data.settings.cityA, cb = data.settings.cityB;
    $("#heroSub").textContent = ca && cb ? `${ca} ♥ ${cb}` : "Set your names and cities in Settings to get started.";
    document.title = a && b ? `${a} & ${b} — Us` : "Us — Together, Apart";
  }

  const MOODS = [["😊", "happy"], ["🥰", "in love"], ["🥺", "missing you"], ["🥳", "excited"], ["🫶", "grateful"],
    ["😴", "sleepy"], ["😔", "sad"], ["😰", "stressed"], ["😤", "frustrated"], ["🤒", "unwell"]];
  const WX_OPTS = [["☀️", "sunny"], ["⛅", "partly cloudy"], ["☁️", "cloudy"], ["🌧️", "rainy"], ["⛈️", "stormy"],
    ["❄️", "snowy"], ["🌫️", "foggy"], ["🌬️", "windy"], ["🥵", "hot"], ["🥶", "freezing"]];
  const moodWord = (e) => (MOODS.find((m) => m[0] === e) || [])[1] || "";
  const wxWord = (e) => (WX_OPTS.find((m) => m[0] === e) || [])[1] || "";

  function relTime(t) {
    const m = Math.round((now() - t) / 60000);
    if (m < 1) return "just now";
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h} h ago`;
    const d = Math.round(h / 24);
    return d === 1 ? "yesterday" : `${d} days ago`;
  }

  function renderClocks() {
    const d = new Date();
    ["A", "B"].forEach((p) => {
      const el = $("#clock" + p), tz = tzOf(p);
      const m = minutesIn(tz, d), parts = partsIn(tz, d), mood = data.mood[p];
      $(".who", el).textContent = nameOf(p) + (data.settings["city" + p] ? ` · ${data.settings["city" + p]}` : "");
      const feel = $(".feel", el);
      if (mood && mood.emoji) {
        feel.innerHTML = `<span class="feel-emoji">${esc(mood.emoji)}</span><span class="feel-word">feeling ${esc(moodWord(mood.emoji) || "…")}</span>` +
          (mood.note ? `<span class="feel-note">“${esc(mood.note)}”</span>` : "") +
          (mood.at ? `<span class="feel-when">${relTime(mood.at)}</span>` : "");
      } else feel.innerHTML = `<span class="feel-emoji">·</span><span class="feel-word muted">no check-in yet</span>`;
      $(".time", el).textContent = timeIn(tz, d);
      $(".meta", el).textContent = `${parts.weekday} ${parts.month} ${parts.day} · ${dayPeriod(m)}${isAwake(p, d) ? "" : " · 😴 probably asleep"}`;
      $(".wx", el).innerHTML = weatherHtml(p);
    });
    const diff = (offsetMinutes(tzOf("B"), d) - offsetMinutes(tzOf("A"), d)) / 60;
    $("#tzDiff").textContent = diff === 0
      ? "Same time zone 🎉"
      : `${nameOf("B")} is ${Math.abs(diff)} h ${diff > 0 ? "ahead" : "behind"}`;
  }

  // ---------- Weather ----------
  // Live weather from Open-Meteo (free, no key) where the page may reach it;
  // hosted claude.ai pages block outside requests, so there each of you can
  // tap your weather in the check-in instead.
  const WMO = (c, day) => c === 0 ? [day ? "☀️" : "🌙", "clear"] : c <= 2 ? [day ? "🌤️" : "☁️", "mostly clear"] : c === 3 ? ["☁️", "cloudy"]
    : c <= 48 ? ["🌫️", "foggy"] : c <= 57 ? ["🌦️", "drizzle"] : c <= 67 ? ["🌧️", "rain"] : c <= 77 ? ["❄️", "snow"]
    : c <= 82 ? ["🌦️", "showers"] : c <= 86 ? ["🌨️", "snow showers"] : ["⛈️", "thunderstorms"];
  const wx = { A: null, B: null }; let wxBlocked = false;
  async function loadWeather() {
    if (wxBlocked) return;
    for (const p of ["A", "B"]) {
      const c = findCity(data.settings["city" + p]);
      if (!c) { wx[p] = null; continue; }
      if (wx[p] && wx[p].city === c[0] && now() - wx[p].at < 30 * 60000) continue;
      try {
        const r = await fetch(`https://api.open-meteo.com/v1/forecast?latitude=${c[1]}&longitude=${c[2]}&current=temperature_2m,weather_code,is_day&timezone=auto`);
        if (!r.ok) throw new Error(r.status);
        const j = await r.json(), cur = j.current;
        wx[p] = { city: c[0], at: now(), t: Math.round(cur.temperature_2m), code: cur.weather_code, day: cur.is_day === 1 };
      } catch (_) { wxBlocked = true; break; }
    }
    renderClocks();
  }
  function weatherHtml(p) {
    const w = wx[p], mood = data.mood[p];
    if (w) {
      const [icon, word] = WMO(w.code, w.day);
      return `${icon} ${w.t}°C / ${Math.round(w.t * 9 / 5 + 32)}°F · ${word}`;
    }
    if (mood && mood.weather) return `${esc(mood.weather)} ${esc(wxWord(mood.weather))} <span class="muted">(shared in check-in)</span>`;
    return `<span class="muted">Weather: tap it in today's check-in</span>`;
  }

  function visits() {
    return data.plans.filter((p) => p.type === "visit").sort((a, b) => a.start - b.start);
  }

  function renderCountdown() {
    const t = now(), vs = visits();
    const current = vs.find((v) => v.start <= t && (v.end || v.start + 864e5) > t);
    const next = vs.find((v) => v.start > t);
    const bar = $("#countdownBar");
    if (current) {
      $("#countdownBig").textContent = "Together now 💕";
      $("#countdownLabel").textContent = `${current.title} · ${humanDuration((current.end || current.start + 864e5) - t)} left — make it count!`;
      bar.style.width = "100%";
      return;
    }
    if (!next) {
      $("#countdownBig").textContent = "—";
      $("#countdownLabel").innerHTML = `No visit planned yet. <button class="link" data-goto="plans">Plan one →</button>`;
      bar.style.width = "0";
      return;
    }
    $("#countdownBig").textContent = humanDuration(next.start - t);
    $("#countdownLabel").textContent = `until ${next.title} · ${dateTimeIn(tzOf(getMe()), new Date(next.start))}`;
    const prev = [...vs].reverse().find((v) => (v.end || v.start) <= t);
    const from = prev ? prev.end || prev.start : next.created || t;
    const pct = next.start > from ? ((t - from) / (next.start - from)) * 100 : 0;
    bar.style.width = Math.min(100, Math.max(2, pct)) + "%";
  }

  function callWindows() {
    const slot = 15 * 60000, start = Math.ceil(now() / slot) * slot, out = [];
    let cur = null;
    for (let i = 0; i < 192; i++) {
      const t = start + i * slot, d = new Date(t);
      if (isAwake("A", d) && isAwake("B", d)) {
        if (!cur) cur = { from: t, to: t + slot }; else cur.to = t + slot;
      } else if (cur) { out.push(cur); cur = null; }
    }
    if (cur) out.push(cur);
    return out;
  }

  function renderCallWindows() {
    const ws = callWindows(), ul = $("#callWindows");
    const both = isAwake("A", new Date()) && isAwake("B", new Date());
    const pill = $("#callNow");
    pill.className = "pill " + (both ? "ok" : "no");
    pill.textContent = both ? "✅ You're both awake right now — call!" : "💤 One of you is probably asleep";
    if (!ws.length) { ul.innerHTML = `<li class="empty">No overlap today — try adjusting awake hours in Settings, or leave a voice note.</li>`; return; }
    ul.innerHTML = ws.slice(0, 2).map((w) => {
      const f = new Date(w.from), t = new Date(w.to), hrs = ((w.to - w.from) / 36e5).toFixed(1).replace(/\.0$/, "");
      const dayDiff = Math.round((new Date(f).setHours(0, 0, 0, 0) - new Date().setHours(0, 0, 0, 0)) / 864e5);
      const when = w.from <= now() + 15 * 60000 ? "Now" : dayDiff === 0 ? "Later today" : dayDiff === 1 ? "Tomorrow" : f.toLocaleDateString([], { weekday: "long" });
      return `<li><div class="muted small">${when} (your time)</div><b>${esc(nameOf("A"))}:</b> ${timeIn(tzOf("A"), f)}–${timeIn(tzOf("A"), t)} &nbsp; <b>${esc(nameOf("B"))}:</b> ${timeIn(tzOf("B"), f)}–${timeIn(tzOf("B"), t)} <span class="muted small">(${hrs}h)</span></li>`;
    }).join("");
  }

  function renderStats() {
    const s = data.settings;
    if (s.since) {
      const days = Math.floor((now() - new Date(s.since + "T00:00").getTime()) / 864e5);
      $("#statDays").textContent = days >= 0 ? days.toLocaleString() : "—";
      const sd = new Date(s.since + "T00:00"), today = new Date(); today.setHours(0, 0, 0, 0);
      let next = new Date(today.getFullYear(), sd.getMonth(), sd.getDate());
      if (next < today) next = new Date(today.getFullYear() + 1, sd.getMonth(), sd.getDate());
      const left = Math.round((next - today) / 864e5);
      $("#statAnniv").textContent = left === 0 ? "Today! 🎉" : `${left} days`;
    } else { $("#statDays").textContent = "—"; $("#statAnniv").textContent = "—"; }
    $("#statVisits").textContent = visits().filter((v) => v.start > now()).length;
    $("#statThoughts").textContent = ((data.pings.A?.count || 0) + (data.pings.B?.count || 0)).toLocaleString();
  }

  function renderDistance() {
    const s = data.settings, a = findCity(s.cityA), b = findCity(s.cityB), ul = $("#distFacts");
    if (!a || !b) {
      $("#distBig").textContent = "— km";
      $("#distSub").textContent = "apart · pick both cities in Settings";
      ul.innerHTML = `<li class="empty">Choose your cities from the list in Settings to see how far apart you are.</li>`;
      return;
    }
    const km = distanceKm(a, b), mi = km * 0.621371, n = (x) => Math.round(x).toLocaleString();
    if (km < 1) { $("#distBig").textContent = "0 km"; $("#distSub").textContent = "same city! 🎉"; ul.innerHTML = `<li class="empty">You're in the same place — go hug!</li>`; return; }
    $("#distBig").textContent = `${n(km)} km`;
    $("#distSub").textContent = `${n(mi)} miles apart`;
    const facts = [
      ["✈️", `About <b>${(km / 800 + 0.5).toFixed(1)} hours</b> by plane, non-stop`],
      ["🚗", `<b>${(km / 100 / 24).toFixed(1)} days</b> of non-stop driving at 100 km/h — if there were a road`],
      ["🚶", `<b>${n(km / 5 / 24)} days</b> of walking without a break`],
      ["🌍", `<b>${((km / 40075) * 100).toFixed(1)}%</b> of the way around the Earth`],
      ["⚡", `Your messages cover it in <b>${((km / 299792) * 1000).toFixed(1)} ms</b> at the speed of light`],
      ["💌", `A paper-plane letter at 30 km/h would take <b>${n(km / 30 / 24)} days</b>`],
    ];
    ul.innerHTML = facts.map(([i, t]) => `<li><span>${i}</span><span class="grow">${t}</span></li>`).join("");
  }

  // ---------- Moon ----------
  function renderMoon() {
    const syn = 29.530588853, phase = (((now() - Date.UTC(2000, 0, 6, 18, 14)) / 864e5 / syn) % 1 + 1) % 1;
    const names = [["🌑", "New moon"], ["🌒", "Waxing crescent"], ["🌓", "First quarter"], ["🌔", "Waxing gibbous"],
      ["🌕", "Full moon"], ["🌖", "Waning gibbous"], ["🌗", "Last quarter"], ["🌘", "Waning crescent"]];
    const [e, name] = names[Math.round(phase * 8) % 8];
    const lit = Math.round(((1 - Math.cos(2 * Math.PI * phase)) / 2) * 100);
    const toFull = Math.round((((0.5 - phase) % 1 + 1) % 1) * syn);
    $("#moonEmoji").textContent = e;
    $("#moonName").textContent = `${name} · ${lit}% lit`;
    $("#moonSub").textContent = toFull === 0
      ? "It's a full moon — look up tonight and you're looking at the same thing 🌕"
      : `Next full moon in ${toFull} day${toFull === 1 ? "" : "s"}. However far apart, it's the same moon — look up and wave.`;
  }

  // ---------- Note of the day ----------
  const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
  const prettyDay = (k) => new Date(k + "T00:00").toLocaleDateString([], { weekday: "long", month: "long", day: "numeric" });
  const df = $("#dailyForm");
  function renderDaily() {
    const today = dayKey(), list = [...data.daily].filter((x) => x && x.date && x.text).sort((a, b) => b.date.localeCompare(a.date));
    const cur = list.find((x) => x.date === today), shown = cur || list[0];
    const text = $("#dailyText");
    $("#daily").classList.toggle("stale", !cur);
    $("#dailyDate").textContent = prettyDay(today);
    if (shown) {
      text.textContent = shown.text;
      $("#dailyBy").textContent = cur
        ? `— ${nameOf(shown.by)}${shown.at ? ", " + relTime(shown.at) : ""}`
        : `From ${prettyDay(shown.date)} — nobody has written today's note yet.`;
    } else {
      text.textContent = "No note yet. Write the first one — a good-morning, a plan for tonight, or just “I love you”.";
      $("#dailyBy").textContent = "";
    }
    $("#dailyEdit").textContent = cur ? "Edit today's note" : "Write today's note";
    const hist = list.filter((x) => x !== shown).slice(0, 14);
    $(".daily-history").hidden = !hist.length;
    $("#dailyHistory").innerHTML = hist.map((x) => `<li><div class="grow"><div class="sub">${esc(prettyDay(x.date))} · ${esc(nameOf(x.by))}</div>${esc(x.text)}</div></li>`).join("");
  }
  $("#dailyEdit").addEventListener("click", () => {
    const cur = data.daily.find((x) => x.date === dayKey());
    df.text.value = cur ? cur.text : "";
    $("#dailyCount").textContent = `${df.text.value.length} / 500`;
    df.hidden = false; $("#dailyEdit").hidden = true; df.text.focus();
  });
  df.text.addEventListener("input", () => ($("#dailyCount").textContent = `${df.text.value.length} / 500`));
  $("#dailyCancel").addEventListener("click", () => { df.hidden = true; $("#dailyEdit").hidden = false; });
  df.addEventListener("submit", (e) => {
    e.preventDefault();
    const text = df.text.value.trim();
    if (!getMe()) return;
    if (!text) { toast("Write something first ✍️"); return; }
    const key = dayKey();
    let item = data.daily.find((x) => x.date === key);
    if (item) { item = Object.assign({}, item, { text, by: getMe(), at: now() }); data.daily = data.daily.map((x) => (x.date === key ? item : x)); }
    else { item = { id: key, date: key, text, by: getMe(), at: now() }; data.daily.push(item); }
    df.hidden = true; $("#dailyEdit").hidden = false;
    renderDaily(); toast("Today's note saved 📝");
    putItem("daily", item);
  });

  // ---------- Thinking of you ----------
  let pingTimer = null;
  $("#thinkBtn").addEventListener("click", () => {
    const me = getMe(); if (!me) return;
    const cur = data.pings[me] || { count: 0 };
    data.pings[me] = { count: (cur.count || 0) + 1, last: now() };
    if (db) { rawPings[viewer.id] = data.pings[me]; pingPending = true; }
    hearts(); renderThinking(); renderStats();
    // Gather quick taps into one save.
    clearTimeout(pingTimer);
    pingTimer = setTimeout(async () => {
      save();
      if (db) { await writeDoc("pings/" + viewer.id, data.pings[me]); pingPending = false; }
    }, 700);
  });
  function renderThinking() {
    const me = getMe() || "A", other = otherOf(me), mine = data.pings[me], theirs = data.pings[other];
    const waiting = db && !slotIds()[other];
    $("#thinkBtn").disabled = !getMe() || waiting;
    $("#thinkBtn span").textContent = waiting ? "Waiting for your partner to join" : `I'm thinking of you, ${nameOf(other)}`;
    const parts = [];
    if (theirs && theirs.last) parts.push(`<b>${esc(nameOf(other))}</b> last thought of you ${relTime(theirs.last)}`);
    parts.push(`You've sent ${mine?.count || 0} · ${esc(nameOf(other))} has sent ${theirs?.count || 0}`);
    $("#thinkStats").innerHTML = parts.join("<br>");
  }
  function hearts() {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const box = $("#hearts");
    for (let i = 0; i < 14; i++) {
      const h = document.createElement("span");
      h.textContent = ["💗", "💖", "💕", "♥"][i % 4];
      h.style.left = Math.random() * 96 + "vw";
      h.style.animationDelay = Math.random() * 0.6 + "s";
      h.style.fontSize = 16 + Math.random() * 22 + "px";
      box.appendChild(h);
      setTimeout(() => h.remove(), 3200);
    }
  }

  function renderMood() {
    const mine = getMe();
    $(".card.mood").hidden = !mine;
    $$(".mood-person").forEach((el) => {
      if (!mine) return;
      el.dataset.person = mine;
      const p = mine, m = data.mood[p];
      $(".who", el).textContent = `${nameOf(p)} (you)`;
      $(".mood-picker", el).innerHTML = MOODS.map(([e, w]) => `<button type="button" class="${m && m.emoji === e ? "active" : ""}" data-emoji="${e}" title="${w}" aria-label="${w}">${e}</button>`).join("");
      $(".wx-picker", el).innerHTML = `<span class="muted small">Weather:</span>` + WX_OPTS.map(([e, w]) => `<button type="button" class="${m && m.weather === e ? "active" : ""}" data-wx="${e}" title="${w}" aria-label="${w}">${e}</button>`).join("");
      const note = $(".mood-note", el);
      if (document.activeElement !== note) note.value = m?.note || "";
      $(".mood-updated", el).textContent = m?.at ? `Updated ${new Date(m.at).toLocaleString([], { dateStyle: "medium", timeStyle: "short" })}` : "";
    });
  }
  $(".mood-people").addEventListener("click", (e) => {
    const btn = e.target.closest("[data-emoji],[data-wx]"); if (!btn) return;
    const p = getMe(); if (!p) return;
    const cur = data.mood[p] || {};
    if (btn.dataset.emoji) data.mood[p] = { ...cur, emoji: btn.dataset.emoji, at: now() };
    else data.mood[p] = { ...cur, weather: cur.weather === btn.dataset.wx ? "" : btn.dataset.wx, at: now() };
    if (db) rawMood[viewer.id] = data.mood[p];
    renderMood(); renderClocks(); putMood(p);
  });
  $(".mood-people").addEventListener("change", (e) => {
    if (!e.target.classList.contains("mood-note")) return;
    const p = getMe(); if (!p) return;
    data.mood[p] = { ...(data.mood[p] || {}), note: e.target.value.trim(), at: now() };
    if (db) rawMood[viewer.id] = data.mood[p];
    renderMood(); renderClocks(); putMood(p);
  });

  const TYPE_ICON = { visit: "✈️", call: "📞", date: "🍿", other: "📌" };
  function planLine(p) {
    const s = new Date(p.start);
    const both = `${esc(nameOf("A"))}: ${dateTimeIn(tzOf("A"), s)} · ${esc(nameOf("B"))}: ${dateTimeIn(tzOf("B"), s)}`;
    const end = p.end ? ` → ${new Date(p.end).toLocaleDateString([], { month: "short", day: "numeric" })}` : "";
    return `<span>${TYPE_ICON[p.type] || "📌"}</span><div class="grow"><div><strong>${esc(p.title)}</strong>${end}</div><div class="sub">${both}</div>${p.note ? `<div class="sub">${esc(p.note)}</div>` : ""}</div>`;
  }
  function renderUpcoming() {
    const up = data.plans.filter((p) => (p.end || p.start) >= now()).sort((a, b) => a.start - b.start).slice(0, 4);
    $("#upcomingList").innerHTML = up.length ? up.map((p) => `<li>${planLine(p)}</li>`).join("") : `<li class="empty">Nothing on the calendar yet.</li>`;
  }

  // ---------- Plans ----------
  let calMonth = new Date(); calMonth.setDate(1);
  $("#planForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target, start = new Date(f.start.value).getTime(), end = f.end.value ? new Date(f.end.value).getTime() : null;
    if (end && end < start) { toast("End must be after start"); return; }
    const item = { id: uid(), title: f.title.value.trim(), type: f.type.value, start, end, note: f.note.value.trim(), created: now() };
    data.plans.push(item);
    f.reset(); renderAll(); toast("Added to your calendar 💕");
    putItem("plans", item);
  });
  $("#planList").addEventListener("click", async (e) => {
    const id = e.target.closest("[data-del]")?.dataset.del;
    if (id && await ask("Delete this plan?", "Delete")) { removeItem("plans", id); renderAll(); }
  });
  function renderPlans() {
    const sorted = [...data.plans].sort((a, b) => a.start - b.start);
    $("#planList").innerHTML = sorted.length ? sorted.map((p) => `<li class="${(p.end || p.start) < now() ? "past" : ""}">${planLine(p)}<button class="icon-btn" data-del="${p.id}" title="Delete">✕</button></li>`).join("")
      : `<li class="empty">No plans yet — add your next visit above!</li>`;
    renderCalendar();
  }
  function renderCalendar() {
    const y = calMonth.getFullYear(), m = calMonth.getMonth();
    const first = new Date(y, m, 1), startDay = new Date(y, m, 1 - first.getDay());
    const today = new Date().toDateString();
    let html = `<div class="cal-head"><button class="icon-btn" id="calPrev">‹</button><strong>${first.toLocaleDateString([], { month: "long", year: "numeric" })}</strong><button class="icon-btn" id="calNext">›</button></div><div class="cal-grid">`;
    html += ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => `<div class="cal-dow">${d}</div>`).join("");
    for (let i = 0; i < 42; i++) {
      const d = new Date(startDay.getFullYear(), startDay.getMonth(), startDay.getDate() + i);
      const ds = d.getTime(), de = ds + 864e5;
      const evs = data.plans.filter((p) => p.start < de && (p.end || p.start) >= ds);
      html += `<div class="cal-day${d.getMonth() !== m ? " other" : ""}${d.toDateString() === today ? " today" : ""}"><div class="n">${d.getDate()}</div>${evs.map((p) => `<span class="cal-ev ev-${p.type}" title="${esc(p.title)}">${esc(p.title)}</span>`).join("")}</div>`;
    }
    $("#calendar").innerHTML = html + "</div>";
    $("#calPrev").onclick = () => { calMonth.setMonth(calMonth.getMonth() - 1); renderCalendar(); };
    $("#calNext").onclick = () => { calMonth.setMonth(calMonth.getMonth() + 1); renderCalendar(); };
  }

  // ---------- Notes ----------
  const noteForm = $("#noteForm");
  const syncNoteKind = () => (noteForm.openwhen.style.display = noteForm.kind.value === "openwhen" ? "" : "none");
  noteForm.kind.addEventListener("change", syncNoteKind);
  noteForm.addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target, kind = f.kind.value;
    if (kind === "openwhen" && !f.openwhen.value.trim()) { toast("Finish the “open when…” line"); return; }
    if (!getMe()) return;
    const item = { id: uid(), from: getMe(), kind, openwhen: f.openwhen.value.trim(), body: f.body.value.trim(), created: now(), opened: false };
    data.notes.unshift(item);
    putItem("notes", item);
    f.body.value = ""; f.openwhen.value = ""; renderNotes(); toast(kind === "openwhen" ? "Letter sealed ✉️" : "Note left 💌");
  });
  $("#noteList").addEventListener("click", async (e) => {
    const del = e.target.closest("[data-del]");
    if (del) { e.stopPropagation(); if (await ask("Delete this note?", "Delete")) { removeItem("notes", del.dataset.del); renderNotes(); } return; }
    const sealed = e.target.closest(".note.sealed");
    if (sealed) {
      const n = data.notes.find((x) => x.id === sealed.dataset.id);
      if (n && await ask(`Open this letter? Only open it when ${n.openwhen}.`, "Open it")) { n.opened = true; renderNotes(); putItem("notes", n); }
    }
  });
  function renderNotes() {
    const mine = getMe() || "A";
    $("#noteFrom").textContent = `From ${nameOf(mine)}, to ${nameOf(otherOf(mine))}`;
    syncNoteKind();
    const list = $("#noteList");
    if (!data.notes.length) { list.innerHTML = `<p class="empty">No notes yet. Leave the first one ♥</p>`; return; }
    list.innerHTML = data.notes.map((n) => {
      const other = n.from === "A" ? "B" : "A";
      const meta = `<div class="from">— ${esc(nameOf(n.from))} to ${esc(nameOf(other))}, ${new Date(n.created).toLocaleDateString([], { dateStyle: "medium" })}</div>`;
      const del = `<div class="actions"><button class="icon-btn" data-del="${n.id}" title="Delete">✕</button></div>`;
      if (n.kind === "openwhen" && !n.opened) {
        return `<div class="note sealed" data-id="${n.id}">${del}<div class="seal">✉️</div><div class="ow">Open when ${esc(n.openwhen)}</div><div class="small">Tap to open</div>${meta}</div>`;
      }
      return `<div class="note">${del}${n.kind === "openwhen" ? `<div class="ow">Open when ${esc(n.openwhen)}</div>` : ""}${esc(n.body)}${meta}</div>`;
    }).join("");
  }

  // ---------- Bucket ----------
  $("#bucketForm").addEventListener("submit", (e) => {
    e.preventDefault();
    const f = e.target;
    const item = { id: uid(), text: f.text.value.trim(), when: f.when.value, done: false };
    data.bucket.push(item);
    putItem("bucket", item);
    f.text.value = ""; renderBucket();
  });
  $(".bucket-cols").addEventListener("change", (e) => {
    const id = e.target.dataset.id, item = data.bucket.find((b) => b.id === id);
    if (item) { item.done = e.target.checked; renderBucket(); putItem("bucket", item); if (item.done) toast("Checked off! 🎉"); }
  });
  $(".bucket-cols").addEventListener("click", (e) => {
    const id = e.target.closest("[data-del]")?.dataset.del;
    if (id) { removeItem("bucket", id); renderBucket(); }
  });
  function renderBucket() {
    ["next", "online", "someday"].forEach((w) => {
      const items = data.bucket.filter((b) => b.when === w).sort((a, b) => a.done - b.done);
      $("#bucket-" + w).innerHTML = items.length ? items.map((b) => `<li class="${b.done ? "done" : ""}"><input type="checkbox" data-id="${b.id}" ${b.done ? "checked" : ""} /><span class="grow">${esc(b.text)}</span><button class="icon-btn" data-del="${b.id}" title="Delete">✕</button></li>`).join("")
        : `<li class="empty">Nothing here yet.</li>`;
    });
  }

  // ---------- Date ideas ----------
  const IDEAS = [
    ["cozy", "Watch the same movie in sync — count down and press play together"],
    ["cozy", "Bedtime story night: take turns reading chapters of a book aloud"],
    ["cozy", "Fall asleep on a call together"],
    ["cozy", "Have a ‘same pajamas, same snack’ night — order identical snacks for each other"],
    ["cozy", "Do a slow Sunday: video-call while you both do chores with a shared playlist"],
    ["cozy", "Stargaze from both cities and describe what you can see"],
    ["fun", "Play an online co-op or party game together"],
    ["fun", "Take a virtual museum tour and pick your favourite piece"],
    ["fun", "Two-person trivia: quiz each other on facts about yourselves"],
    ["fun", "Explore each other's neighbourhood on street view and pick your future date spots"],
    ["fun", "Have a karaoke battle over video"],
    ["fun", "Plan a dream trip together with a $0 / $1,000 / unlimited budget"],
    ["fun", "Do an online escape room as a team"],
    ["fun", "Go on a ‘walk together’: both go outside and call while you stroll"],
    ["deep", "36 questions night — take turns asking the classic ‘fall in love’ questions"],
    ["deep", "Write each other a letter and read it out loud on the call"],
    ["deep", "Talk about your five-year plan — where do you want to close the distance?"],
    ["deep", "Share three songs that remind you of each other and explain why"],
    ["deep", "Look through old photos together and tell the story behind each"],
    ["deep", "Rose, bud, thorn: share a highlight, something you're excited for, and a struggle"],
    ["creative", "Draw each other from memory, then reveal"],
    ["creative", "Make a shared playlist — one song each until you hit 20"],
    ["creative", "Start a two-person story: alternate one paragraph each day"],
    ["creative", "Do the same craft or paint-by-numbers kit side by side"],
    ["creative", "Record a little video tour of your day for each other"],
    ["creative", "Design your future home together on a floor-plan app"],
    ["food", "Cook the same recipe at the same time"],
    ["food", "Order food delivery to each other's place as a surprise"],
    ["food", "Have a blind taste test of local snacks you mailed each other"],
    ["food", "Bake-off: same recipe, compare results on camera"],
    ["food", "Wine, tea or coffee tasting night with the same three picks"],
    ["food", "Recreate the dish from your first date"],
  ];
  const QUESTIONS = [
    "What's a small thing I do that makes you feel loved?", "Where would you want to live together if money didn't matter?",
    "What's a memory of us you replay the most?", "What's something new you'd like us to try on our next visit?",
    "What song would you pick for our first dance?", "What's one habit of mine you secretly love?",
    "What was your first impression of me?", "What does a perfect lazy Sunday together look like?",
    "What's something you're proud of this week?", "What's a tradition you'd like us to start?",
    "Which moment did you know you really liked me?", "What's a place you want to show me in your city?",
    "If we had one extra day together right now, what would we do?", "What's something you've never told me?",
    "What's the best gift you've ever received?", "What's a goal you want me to cheer you on for?",
    "What three words describe us as a couple?", "What do you miss most about being in the same place?",
    "What are you looking forward to this month?", "What's one thing that would make the distance easier?",
    "If our relationship were a movie, what genre would it be?", "What's a skill you'd want us to learn together?",
  ];
  let ideaCat = "all", lastIdea = null;
  $("#ideaFilters").addEventListener("click", (e) => {
    if (!e.target.dataset.cat) return;
    ideaCat = e.target.dataset.cat;
    $$("#ideaFilters .chip").forEach((c) => c.classList.toggle("active", c === e.target));
  });
  $("#ideaSpin").addEventListener("click", () => {
    const pool = IDEAS.filter((i) => ideaCat === "all" || i[0] === ideaCat).map((i) => i[1]).filter((i) => i !== lastIdea);
    lastIdea = pool[Math.floor(Math.random() * pool.length)];
    $("#ideaText").textContent = lastIdea;
    $("#ideaSchedule").disabled = false;
  });
  $("#ideaSchedule").addEventListener("click", () => {
    if (!lastIdea) return;
    const f = $("#planForm");
    f.title.value = lastIdea; f.type.value = "date";
    showTab("plans"); f.start.focus();
    toast("Pick a time that works for you both");
  });
  function renderQotd() {
    const d = new Date(), idx = Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / 864e5) % QUESTIONS.length;
    $("#qotd").textContent = QUESTIONS[idx];
  }

  // ---------- Memories ----------
  function resizeImage(file, max = 1000, quality = 0.8, asBlob = false) {
    return new Promise((resolve, reject) => {
      const img = new Image(), url = URL.createObjectURL(file);
      img.onload = () => {
        const scale = Math.min(1, max / Math.max(img.width, img.height));
        const c = document.createElement("canvas");
        c.width = Math.round(img.width * scale); c.height = Math.round(img.height * scale);
        c.getContext("2d").drawImage(img, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        if (asBlob) c.toBlob((b) => (b ? resolve(b) : reject(new Error("encode"))), "image/jpeg", quality);
        else resolve(c.toDataURL("image/jpeg", quality));
      };
      img.onerror = reject;
      img.src = url;
    });
  }
  $("#memoryForm").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector("button[type=submit]");
    let photo = null, photoId = null;
    const file = f.photo.files[0];
    if (file) {
      btn.disabled = true; btn.textContent = "Saving…";
      try {
        if (db && assets) {
          // Full photo goes to the artifact's file storage; the row keeps a pointer.
          const up = await assets.upload(await resizeImage(file, 1600, 0.85, true));
          photoId = up.id; photo = "/_blob/" + up.id;
        } else {
          // No file storage: keep a small copy inside the item (DB docs cap at 256 KB).
          photo = await resizeImage(file, 1000, 0.8);
          if (db && photo.length > 200000) photo = await resizeImage(file, 700, 0.7);
        }
      } catch (_) { toast("Couldn't save that photo"); btn.disabled = false; btn.textContent = "Save memory"; return; }
      btn.disabled = false; btn.textContent = "Save memory";
    }
    const m = { id: uid(), title: f.title.value.trim(), date: f.date.value, text: f.text.value.trim(), photo, photoId };
    data.memories.push(m);
    if (!(await putItem("memories", m)) && !db) { data.memories.pop(); return; }
    f.reset(); renderMemories(); toast("Memory saved 📸");
  });
  $("#memoryList").addEventListener("click", async (e) => {
    const id = e.target.closest("[data-del]")?.dataset.del;
    if (!id || !(await ask("Delete this memory?", "Delete"))) return;
    const m = data.memories.find((x) => x.id === id);
    removeItem("memories", id); renderMemories();
    if (m && m.photoId && assets) { try { await assets.delete(m.photoId); } catch (_) { /* may be your partner's upload */ } }
  });
  const safeImg = (u) => typeof u === "string" && (/^data:image\/(jpeg|png|webp|gif);base64,/.test(u) || /^\/_blob\/[\w.-]+$/.test(u));
  function renderMemories() {
    const ms = [...data.memories].sort((a, b) => b.date.localeCompare(a.date));
    $("#memoryList").innerHTML = ms.length ? ms.map((m) => `<div class="memory"><div class="actions"><button class="icon-btn" data-del="${m.id}" title="Delete">✕</button></div><div class="date">${new Date(m.date + "T00:00").toLocaleDateString([], { dateStyle: "long" })}</div><h2>${esc(m.title)}</h2>${safeImg(m.photo) ? `<img src="${esc(m.photo)}" alt="${esc(m.title)}" loading="lazy" />` : ""}${m.text ? `<p>${esc(m.text)}</p>` : ""}</div>`).join("")
      : `<p class="empty">Your story starts here — add your first memory.</p>`;
  }

  // ---------- Settings ----------
  const sf = $("#settingsForm");
  (function initSettings() {
    let zones = [];
    try { zones = Intl.supportedValuesOf("timeZone"); } catch (_) { zones = [...new Set(CITIES.map((c) => c[3]))].sort(); }
    if (!zones.includes(localTZ)) zones.unshift(localTZ);
    const opts = zones.map((z) => `<option value="${z}">${z.replace(/_/g, " ")}</option>`).join("");
    $$(".tz-select").forEach((s) => (s.innerHTML = opts));
    $("#cityList").innerHTML = CITIES.map((c) => `<option value="${c[0]}">`).join("");
    // Picking a known city fills in its time zone.
    [[sf.city, sf.tz], [sf.pCity, sf.pTz], [$("#joinForm").city, $("#joinForm").tz]].forEach(([c, t]) =>
      c.addEventListener("change", () => { const x = findCity(c.value); if (x) t.value = x[3]; }));
  })();
  const FIELDS = { name: "pName", city: "pCity", tz: "pTz", wake: "pWake", sleep: "pSleep" };
  function fillSettings() {
    if (sf.contains(document.activeElement)) return; // don't clobber typing when a live update arrives
    const s = data.settings, mine = getMe() || "A", other = otherOf(mine), def = blank().settings;
    PERSON_KEYS.forEach((k) => {
      sf[k].value = s[k + mine] || (k === "tz" ? localTZ : def[k + mine]);
      sf[FIELDS[k]].value = s[k + other] || (k === "tz" ? localTZ : def[k + other]);
    });
    sf.since.value = s.since || "";
    if (db) {
      const m = members.find((x) => x.id === slotIds()[other]);
      $("#partnerInfo").innerHTML = m
        ? `<strong>${esc(m.name)}</strong>${m.city ? " · " + esc(m.city) : ""}<br><span class="muted small">${esc((m.tz || "").replace(/_/g, " "))} · awake ${esc(m.wake || "08:00")}–${esc(m.sleep || "23:00")}</span>`
        : `<span class="muted">Hasn't joined yet. Open <b>Share</b> on this page and invite them by email as an <b>Editor</b> — they'll be asked for their details when they open it.</span>`;
    }
  }
  sf.addEventListener("submit", async (e) => {
    e.preventDefault();
    const mine = getMe(); if (!mine) return;
    const other = otherOf(mine), sinceBefore = data.settings.since;
    PERSON_KEYS.forEach((k) => (data.settings[k + mine] = sf[k].value.trim()));
    if (!db) PERSON_KEYS.forEach((k) => (data.settings[k + other] = sf[FIELDS[k]].value.trim()));
    data.settings.since = sf.since.value;
    data.settings.u = now();
    save(); renderAll(); loadWeather(); toast("Saved ♥");
    if (db) {
      const m = members.find((x) => x.id === viewer.id) || {};
      const body = { joined: m.joined || now() };
      PERSON_KEYS.forEach((k) => (body[k] = data.settings[k + mine]));
      Object.assign(m, body);
      await writeDoc("members/" + viewer.id, body);
      if (data.settings.since !== sinceBefore) await writeDoc("us/settings", { since: data.settings.since });
    }
  });

  $("#exportBtn").addEventListener("click", () => {
    const blob = new Blob([JSON.stringify(data, null, 2)], { type: "application/json" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `us-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(a.href), 1000);
  });
  $("#importFile").addEventListener("change", async (e) => {
    const file = e.target.files[0]; if (!file) return;
    try {
      const inc = JSON.parse(await file.text());
      merge(inc);
      save(); renderAll();
      if (db) {
        if (data.settings.since) await writeDoc("us/settings", { since: data.settings.since });
        for (const l of LISTS) for (const it of data[l]) await writeDoc(`${l}/${it.id}`, it);
        for (const id of Object.keys(data.deleted)) for (const l of LISTS) { try { await db.doc(`${l}/${id}`).delete(); } catch (_) { /* ignore */ } }
      }
      toast("Backup merged 💞");
    } catch (_) { toast("That file doesn't look like an Us backup"); }
    e.target.value = "";
  });
  function merge(inc) {
    if (!inc || typeof inc !== "object" || !Array.isArray(inc.plans)) throw new Error("bad file");
    Object.assign(data.deleted, inc.deleted || {});
    ["plans", "notes", "bucket", "memories"].forEach((k) => {
      const map = new Map(data[k].map((x) => [x.id, x]));
      (inc[k] || []).forEach((x) => { const mine = map.get(x.id); if (!mine || (x.u || 0) > (mine.u || 0)) map.set(x.id, x); });
      data[k] = [...map.values()].filter((x) => !data.deleted[x.id]);
    });
    ["A", "B"].forEach((p) => { const a = data.mood[p], b = inc.mood?.[p]; if (b && (!a || (b.at || 0) > (a.at || 0))) data.mood[p] = b; });
    ["A", "B"].forEach((p) => { const a = data.pings[p], b = inc.pings?.[p]; if (b && (!a || (b.count || 0) > (a.count || 0))) data.pings[p] = b; });
    if (inc.settings && (inc.settings.u || 0) > (data.settings.u || 0)) {
      data.settings = Object.assign(blank().settings, inc.settings);
    }
  }
  $("#copyBtn").addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(JSON.stringify(data)); toast("Backup copied — paste it into a note to keep it safe"); }
    catch (_) { toast("Copy isn't allowed here — try Export instead"); }
  });
  $("#resetBtn").addEventListener("click", async () => {
    const msg = db
      ? "Erase EVERYTHING for both of you — plans, notes, memories and settings? This can't be undone."
      : "Erase all data on this device? Export a backup first if you want to keep it.";
    if (!(await ask(msg, "Erase"))) return;
    if (db) {
      try {
        for (const l of LISTS) for (const it of [...data[l]]) await db.doc(`${l}/${it.id}`).delete();
        const ids = members.map((m) => m.id);
        for (const p of ["us/settings", ...ids.flatMap((id) => ["mood/" + id, "pings/" + id, "members/" + id])]) {
          try { await db.doc(p).delete(); } catch (_) { /* only the page owner can remove the other person's details */ }
        }
      } catch (e) { dbFail(e); }
    }
    try { localStorage.removeItem(KEY); } catch (_) { /* ignore */ }
    data = blank(); renderAll(); toast("All cleared");
  });

  // ---------- Boot ----------
  function renderAll() {
    renderHeader(); fillSettings(); renderDaily(); renderClocks(); renderDistance(); renderCountdown();
    renderCallWindows(); renderStats(); renderMood(); renderThinking(); renderMoon(); renderUpcoming();
    renderPlans(); renderNotes(); renderBucket(); renderMemories(); renderQotd(); updateJoin();
  }
  renderAll();
  let initial = location.hash.slice(1);
  if (initial === "setup") initial = "settings";
  if (initial && $("#" + CSS.escape(initial) + ".tab-panel")) showTab(initial);
  else if (!window.claude && !data.settings.nameA) showTab("settings");

  connectDb();
  setInterval(() => { renderClocks(); renderCountdown(); }, 1000);
  setInterval(() => { renderCallWindows(); renderStats(); renderUpcoming(); renderDaily(); renderThinking(); renderMoon(); }, 60000);
  loadWeather();
  setInterval(loadWeather, 15 * 60000);
})();
