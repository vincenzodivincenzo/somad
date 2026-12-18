(async function () {
  /* API lives on Vercel; the static copy on GitHub Pages calls it cross-origin */
  const API = location.hostname.endsWith("github.io") ? "https://somadtrips.vercel.app" : "";
  const noCache = { cache: "no-store" };
  const load = (p, fallback) => fetch(p, noCache).then((r) => (r.ok ? r.json() : fallback)).catch(() => fallback);
  let TRIPS, GALLERY, CFG;
  let hasDb = false;
  try {
    const r = await fetch(`${API}/api/content`, noCache);
    if (!r.ok) throw new Error(r.status);
    let taken;
    ({ trips: TRIPS, gallery: GALLERY, settings: CFG, taken } = await r.json());
    hasDb = true;
    if (taken) TRIPS.forEach((t) => { if (t.spots) t.spotsLeft = Math.max(0, t.spots - (taken[t.id] || 0)); });
  } catch (_) {
    [TRIPS, GALLERY, CFG] = await Promise.all([
      load("data/trips.json", []),
      load("data/gallery.json", []),
      load("data/site.json", { whatsapp: "34661163140", instagram: "somad.surftrips" })
    ]);
  }
  const esc = (s) => String(s ?? "").replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" }[c]));
  const FLAGS = { "España": "🇪🇸", "Portugal": "🇵🇹", "Islas Canarias": "🇮🇨", "Francia": "🇫🇷", "Marruecos": "🇲🇦", "Andorra": "🇦🇩", "Italia": "🇮🇹", "Suiza": "🇨🇭", "Indonesia": "🇮🇩" };
  const DESTINATIONS = ["Asturias", "Ericeira", "Lanzarote", "Fuerteventura"];
  const TYPE_ICON = { surf: "🌊", ski: "🏔️", otro: "🧭" };
  /* trip pages are rendered by the Vercel function, so the GitHub Pages copy links to Vercel for them */
  const tripUrl = (t) => `${API ? `${API}/` : ""}viaje.html?v=${encodeURIComponent(t.id)}`;

  /* ───────── Visit tracking. Without consent: anonymous page counts, nothing stored on the device, no visitor hash.
     With consent (bar at the bottom): where this visit came from is kept in sessionStorage for the visit and
     travels with the form, so the CRM knows "came from Instagram, opened the form on Lanzarote". */
  const ls = {
    get(k) { try { return localStorage.getItem(k); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, v); } catch (_) { /* private mode */ } }
  };
  const ss = {
    get(k) { try { return JSON.parse(sessionStorage.getItem(k)); } catch (_) { return null; } },
    set(k, v) { try { sessionStorage.setItem(k, JSON.stringify(v)); } catch (_) { /* private mode */ } }
  };
  let consent = ls.get("somad_consent"); // "yes" | "no" | null (not asked yet)
  const sameSiteReferrer = (() => { try { return new URL(document.referrer).host === location.host; } catch (_) { return false; } })();
  const freshVisit = () => {
    const q = new URLSearchParams(location.search);
    let ref = "";
    try { const r = new URL(document.referrer); if (r.host !== location.host) ref = r.hostname.replace(/^(www|l|lm|m)\./, ""); } catch (_) { /* no referrer */ }
    const kind = (s) => /insta|^ig$/.test(s) ? "instagram" : /whats|^wa$/.test(s) ? "whatsapp" : /google/.test(s) ? "google" : /facebook|^fb$/.test(s) ? "facebook" : /tiktok/.test(s) ? "tiktok" : /mail|newsletter/.test(s) ? "email" : s ? "other" : "";
    return {
      source: kind((q.get("utm_source") || "").toLowerCase()) || kind(ref) || "direct",
      medium: q.get("utm_medium") || "", campaign: q.get("utm_campaign") || "", content: q.get("utm_content") || "",
      referrer: ref, landing: (location.pathname.split("/").pop() || "/") + location.search.slice(0, 120),
      start: Date.now(), pages: sameSiteReferrer ? 2 : 0, trips: [], carry: []
    };
  };
  const visit = (consent === "yes" && ss.get("somad_visit")) || freshVisit();
  visit.pages += 1;
  const saveVisit = () => { if (consent === "yes") ss.set("somad_visit", visit); };
  /* photos are in colour (body.photos-color in the HTML) unless the panel asks for grey-with-colour-on-hover;
     "ab" splits consenting visitors 50/50 between the two */
  if (CFG.photoMode === "ab" && consent === "yes") visit.variant ||= Math.random() < 0.5 ? "hover" : "color";
  else delete visit.variant;
  if (CFG.photoMode === "hover" || visit.variant === "hover") document.body.classList.remove("photos-color");
  const queue = (visit.carry || []).splice(0);
  saveVisit();
  const device = matchMedia("(pointer:coarse)").matches || innerWidth < 760 ? "mobile" : "desktop";
  const pageName = () => document.body.dataset.page || "/";
  const URGENT = new Set(["form_submit", "wa"]);
  let sentView = false;
  const send = (more, events) => {
    const beacon = { page: pageName(), first: visit.pages === 1, more, anon: consent !== "yes", source: visit.source, medium: visit.medium, campaign: visit.campaign, device, variant: visit.variant || "", events };
    try { navigator.sendBeacon(`${API}/api/track`, new Blob([JSON.stringify(beacon)], { type: "text/plain" })); } catch (_) { /* tracking is best effort */ }
  };
  /* one beacon per page view; events after it ride along with the next page (or go at once if they matter) */
  const flush = () => {
    if (!sentView) { sentView = true; send(false, queue.splice(0)); return; }
    if (queue.some((e) => URGENT.has(e[0]))) { send(true, queue.splice(0)); return; }
    if (consent === "yes" && queue.length) { visit.carry = queue.splice(0); saveVisit(); }
  };
  const track = (name, label) => { queue.push(label ? [name, String(label).slice(0, 60)] : [name]); if (sentView && URGENT.has(name)) flush(); };
  addEventListener("pagehide", flush);
  document.addEventListener("visibilitychange", () => { if (document.visibilityState === "hidden") flush(); });
  const ctx = (from) => ({
    source: visit.source, medium: visit.medium, campaign: visit.campaign, content: visit.content, referrer: visit.referrer,
    landing: visit.landing, page: pageName(), from, device, lang: navigator.language || "", variant: visit.variant || "",
    secs: Math.round((Date.now() - visit.start) / 1000), pages: visit.pages, trips: visit.trips
  });
  if (consent === null) {
    document.body.insertAdjacentHTML("beforeend", `<div class="consent sk sk--2" id="consent" role="dialog" aria-label="Privacidad">
      <p>Contamos las visitas para saber qué funciona. ¿Nos dejas recordar de dónde vienes mientras navegas? Nada de cookies ni publicidad.</p>
      <div><button class="btn btn--sun btn--sm" data-consent="yes">Vale</button><button class="btn btn--paper btn--sm" data-consent="no">No, gracias</button></div></div>`);
    document.getElementById("consent").addEventListener("click", (e) => {
      const b = e.target.closest("[data-consent]"); if (!b) return;
      consent = b.dataset.consent; ls.set("somad_consent", consent);
      saveVisit();
      document.getElementById("consent").remove();
    });
  }
  const levelText = (type) => type === "ski" ? "Nunca he esquiado" : type === "otro" ? "Es mi primera vez" : "Nunca he surfeado";

  /* WhatsApp links */
  const waUrl = (msg) => `https://wa.me/${CFG.whatsapp}?text=${encodeURIComponent(msg || "Hola SOMAD!")}`;
  document.querySelectorAll("[data-wa]").forEach((el) => {
    el.setAttribute("href", waUrl(el.dataset.wa));
    el.setAttribute("target", "_blank");
    el.setAttribute("rel", "noopener");
  });

  /* Site copy from settings */
  const set = (id, v, html) => { const el = document.getElementById(id); if (el && v) html ? (el.innerHTML = v) : (el.textContent = v); };
  if (CFG.followers) set("chip-followers", `${CFG.followers} en la comunidad`);
  if (CFG.heroTitle) {
    const words = CFG.heroTitle.trim().split(" ");
    const tail = words.splice(-2).join(" ");
    set("hero-title", `${esc(words.join(" "))} <span class="hl">${esc(tail)}</span>`, true);
  }
  if (CFG.heroSub) set("hero-sub", CFG.heroSub);
  set("year", String(new Date().getFullYear()));
  if (Array.isArray(CFG.polaroidCaptions)) document.querySelectorAll(".polaroids .pol figcaption").forEach((c, i) => { if (CFG.polaroidCaptions[i]) c.textContent = CFG.polaroidCaptions[i]; });

  /* Hero reel: slow loop cut from their Instagram videos; skipped on reduced motion or data saver */
  const hv = document.getElementById("hero-video");
  if (hv && !matchMedia("(prefers-reduced-motion: reduce)").matches && !(navigator.connection && navigator.connection.saveData)) {
    const portrait = matchMedia("(max-aspect-ratio: 4/5)").matches;
    hv.poster = portrait ? "assets/video/poster-9x16.jpg" : "assets/video/poster-16x9.jpg";
    hv.src = portrait ? "assets/video/hero-9x16.mp4" : "assets/video/hero-16x9.mp4";
    const on = () => document.getElementById("hero").classList.add("hero--video");
    hv.addEventListener("playing", on, { once: true });
    hv.play().then(on).catch(() => {});
  }

  /* Mobile nav */
  const burger = document.getElementById("burger");
  const links = document.getElementById("nav-links");
  if (burger && links) {
    burger.addEventListener("click", () => {
      const open = links.classList.toggle("is-open");
      burger.setAttribute("aria-expanded", String(open));
    });
    links.querySelectorAll("a").forEach((a) => a.addEventListener("click", () => { links.classList.remove("is-open"); burger.setAttribute("aria-expanded", "false"); }));
  }

  /* Trips */
  const today = new Date(); today.setHours(0, 0, 0, 0);
  const parse = (d) => (d ? new Date(d + "T00:00:00") : null);
  const isUpcoming = (t) => t.status === "soon" || ((parse(t.end) || parse(t.start) || new Date(0)) >= today);
  const upcoming = TRIPS.filter(isUpcoming);
  const past = TRIPS.filter((t) => !isUpcoming(t));

  const badge = (t) => t.status === "soon"
    ? `<span class="trip__badge trip__badge--soon">Próximamente</span>`
    : isUpcoming(t) ? `<span class="trip__badge">Plazas abiertas</span>` : `<span class="trip__badge trip__badge--past">Ya pasó</span>`;

  const countdown = (t) => {
    const s = parse(t.start);
    if (!s || s < today) return "";
    const days = Math.round((s - today) / 86400000);
    return `<div class="countdown"><div><b>${days}</b><small>días</small></div><div><b>${Math.floor(days / 7)}</b><small>semanas</small></div></div>`;
  };

  /* what the waiting list stores for a trip: dated upcoming trips by name + date, otherwise the destination */
  const listInterest = (t) => t.status !== "soon" && isUpcoming(t) ? `${t.title} · ${t.dateLabel}` : t.status === "soon" && t.title !== "Próximo viaje" ? t.title : t.status === "soon" ? "El próximo, sea donde sea" : t.title;
  const tripAttrs = (t) => {
    const bookable = t.status !== "soon" && isUpcoming(t);
    const soldOut = bookable && t.spots && t.spotsLeft !== undefined && t.spotsLeft <= 0;
    const label = t.cta || (t.status === "soon" ? "Apuntarme a la lista" : soldOut ? "Lista de espera" : bookable ? "Reservar plaza" : "Avísame del próximo");
    const action = bookable && !soldOut ? `data-book="${esc(t.id)}"` : `data-list="${esc(listInterest(t))}" ${isUpcoming(t) ? `data-trip="${esc(t.id)}"` : ""}`;
    return { bookable, soldOut, label, action };
  };

  const skin = ["sk", "sk sk--2", "sk sk--3"];
  const card = (t, i, featured) => {
    const kicker = [t.place, t.country].filter(Boolean).join(" · ");
    const flag = t.flag || FLAGS[t.country] || TYPE_ICON[t.type] || "🌊";
    const { bookable, soldOut, label, action } = tripAttrs(t);
    const price = t.price ? `<span class="trip__price">${esc(t.price)} €${t.deposit ? `<small> · señal ${esc(t.deposit)} €</small>` : ""}</span>` : "";
    const spots = bookable && t.spots ? `<span class="trip__spots">${soldOut ? "Completo" : t.spotsLeft !== undefined ? `${t.spotsLeft} plazas libres` : `${t.spots} plazas`}</span>` : "";
    const url = tripUrl(t);
    return `
      <article class="trip ${skin[i % 3]} ${featured ? "trip--featured" : ""}" data-country="${esc(t.country)}" data-title="${esc(t.title)}">
        <a class="trip__media" href="${url}" data-card="${esc(t.id)}">${badge(t)}<img src="${esc(t.image)}" alt="${esc(t.title)}" loading="lazy"></a>
        <div class="trip__body">
          <span class="trip__kicker">${flag} ${esc(kicker)}</span>
          <h3><a href="${url}" data-card="${esc(t.id)}"><span class="mark">${esc(t.title)}</span></a></h3>
          <span class="trip__date">${esc(t.dateLabel)}</span>
          <p class="trip__blurb">${esc(t.blurb)}</p>
          ${featured ? countdown(t) : ""}
          <div class="trip__tags">${(t.tags || []).map((x) => `<span>${esc(x)}</span>`).join("")}</div>
          <div class="trip__foot"><a class="btn ${isUpcoming(t) ? "btn--sun" : "btn--paper"} btn--sm" ${action}>${esc(label)}</a><a class="link-u trip__more" href="${url}" data-card="${esc(t.id)}">${isUpcoming(t) ? "Ver el viaje" : "Ver fotos"} →</a><span>${price}${price && spots ? "<br>" : ""}${spots}</span></div>
        </div>
      </article>`;
  };

  const up = document.getElementById("trips-upcoming");
  const pa = document.getElementById("trips-past");
  if (up) up.innerHTML = upcoming.length ? upcoming.map((t, i) => card(t, i, i === 0)).join("") : `<p class="empty">Estamos cerrando el próximo destino. Apúntate a la lista y te avisamos.</p>`;
  if (pa) pa.innerHTML = past.map((t, i) => card(t, i, false)).join("");

  /* Announcement strip */
  const stripText = document.getElementById("strip-text");
  if (stripText) {
    if (CFG.announcement) stripText.textContent = CFG.announcement;
    else if (upcoming[0]) stripText.textContent = upcoming[0].status === "soon" ? `Próximo viaje: ${upcoming[0].place} · ${upcoming[0].dateLabel}` : `Próximo viaje: ${upcoming[0].title} · ${upcoming[0].dateLabel}`;
  }

  /* Marquee from destinations */
  const mq = document.getElementById("marquee");
  if (mq) {
    const names = [...new Set(TRIPS.filter((t) => t.status !== "soon").map((t) => `${t.title} ${FLAGS[t.country] || ""}`))];
    const items = [...names, "Surfing y buenos momentos 🌺"];
    const half = items.map((x) => `<span>${esc(x)}<svg class="star"><use href="#star"/></svg></span>`).join("");
    mq.innerHTML = half + half;
  }

  /* Filters */
  document.querySelectorAll("#filters .filter").forEach((btn) => {
    btn.addEventListener("click", () => {
      document.querySelectorAll("#filters .filter").forEach((b) => b.classList.remove("is-active"));
      btn.classList.add("is-active");
      const f = btn.dataset.filter;
      pa.querySelectorAll(".trip").forEach((c) => { c.style.display = f === "all" || c.dataset.country === f ? "" : "none"; });
    });
  });

  /* Gallery: one horizontal strip per place, each photo links to its Instagram post */
  const PLACE_FLAG = { Asturias: "🇪🇸", Ericeira: "🇵🇹", Lanzarote: "🇮🇨", Fuerteventura: "🇮🇨" };
  const igProfile = `https://www.instagram.com/${esc(CFG.instagram)}/`;
  const stripRow = (title, items, flag) => `<div class="strip-row ${items.length >= 4 ? "strip-row--more" : ""}">
        <div class="strip-row__head"><h3 class="strip-row__title"><span class="flag">${flag || "🌊"}</span><span class="mark">${esc(title)}</span> <span class="strip-row__count">${items.length} fotos</span></h3>
          <div class="strip-row__nav"><button aria-label="Anterior" data-dir="-1">←</button><button aria-label="Siguiente" data-dir="1">→</button></div></div>
        <div class="pstrip">${items.map((p) => `
          <figure class="pol" data-href="${esc(p.href || igProfile)}"><img src="${esc(p.src)}" alt="${esc(p.alt || p.caption || title)}" loading="lazy"><figcaption>${esc(p.caption || p.place || title)}</figcaption><svg class="ig" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><rect x="3" y="3" width="18" height="18" rx="5"/><circle cx="12" cy="12" r="4"/></svg></figure>`).join("")}${items.length >= 4 ? `<figure class="pol" data-href="${igProfile}">Ver más<br>en Instagram →</figure>` : ""}</div>
      </div>`;
  const bindStrips = (root) => root.addEventListener("click", (e) => {
    const nav = e.target.closest("[data-dir]");
    if (nav) { const strip = nav.closest(".strip-row").querySelector(".pstrip"); strip.scrollBy({ left: Number(nav.dataset.dir) * strip.clientWidth * 0.8, behavior: "smooth" }); return; }
    const card = e.target.closest(".pol[data-href]");
    if (card) { track("ig", "foto"); window.open(card.dataset.href, "_blank", "noopener"); }
  });
  const g = document.getElementById("gallery");
  if (g) {
    const ORDER = ["Asturias", "Ericeira", "Lanzarote", "Fuerteventura"];
    const groups = new Map();
    GALLERY.forEach((p) => { const k = p.place || "Más"; if (!groups.has(k)) groups.set(k, []); groups.get(k).push(p); });
    const keys = [...groups.keys()].sort((a, b) => (ORDER.indexOf(a) + 1 || 99) - (ORDER.indexOf(b) + 1 || 99));
    g.innerHTML = keys.map((k) => stripRow(k, groups.get(k), PLACE_FLAG[k])).join("");
    bindStrips(g);
  }

  /* ───────── Trip page: viaje.html?v=<id>, everything from the panel */
  const tp = document.getElementById("tp");
  if (tp) {
    const t = TRIPS.find((x) => x.id === new URLSearchParams(location.search).get("v"));
    if (!t) {
      tp.innerHTML = `<section class="section"><div class="container tp__missing"><h1>Este viaje no está</h1><p>Puede que haya cambiado de nombre. Aquí tienes todos.</p><a class="btn btn--sun" href="./#viajes">Ver los viajes</a></div></section>`;
    } else {
      document.body.dataset.page = `viaje/${t.id}`;
      document.title = `${t.title}${t.dateLabel ? ` · ${t.dateLabel}` : ""} · SOMAD`;
      if (!visit.trips.includes(t.title)) { visit.trips.push(t.title); saveVisit(); }
      const { bookable, soldOut, label, action } = tripAttrs(t);
      const up = isUpcoming(t);
      const lines = (v) => String(v || "").split("\n").map((x) => x.trim()).filter(Boolean);
      const text = String(t.details || t.blurb || "").split(/\n\s*\n/).map((p) => `<p>${esc(p.trim()).replace(/\n/g, "<br>")}</p>`).join("");
      const incl = lines(t.includes);
      const plan = lines(t.itinerary).map((l) => { const m = l.match(/^(.{1,40}?)\s*[:—–]\s+(.+)$/); return m ? `<li><b>${esc(m[1])}</b><span>${esc(m[2])}</span></li>` : `<li><span>${esc(l)}</span></li>`; });
      const own = GALLERY.filter((p) => p.trip === t.id);
      const pics = own.length ? own : GALLERY.filter((p) => (p.place || "").toLowerCase() === t.title.toLowerCase());
      const others = [...TRIPS.filter((x) => x.id !== t.id && isUpcoming(x)), ...TRIPS.filter((x) => x.id !== t.id && !isUpcoming(x) && x.title !== t.title)].slice(0, 3);
      const wa = waUrl(`Hola SOMAD! Tengo una pregunta sobre ${t.title}${t.dateLabel ? ` (${t.dateLabel})` : ""} 🌊`);
      const spots = bookable && t.spots ? (soldOut ? "Completo: entra en la lista de espera" : t.spotsLeft !== undefined ? `Quedan ${t.spotsLeft} de ${t.spots} plazas` : `${t.spots} plazas`) : "";
      tp.innerHTML = `
        <section class="tp__hero">
          <img src="${esc(t.image)}" alt="${esc(t.title)}">
          <div class="container tp__head">
            <a class="tp__back" href="./#viajes">← Todos los viajes</a>
            ${badge(t)}
            <span class="trip__kicker">${t.flag || FLAGS[t.country] || TYPE_ICON[t.type] || "🌊"} ${esc([t.place, t.country].filter(Boolean).join(" · "))}</span>
            <h1><span class="mark">${esc(t.title)}</span></h1>
            <p class="tp__date">${esc(t.dateLabel)}</p>
          </div>
        </section>
        <section class="section tp__body">
          <div class="container tp__grid">
            <div class="tp__main">
              <div class="tp__text">${text}</div>
              ${(t.tags || []).length ? `<div class="trip__tags">${t.tags.map((x) => `<span>${esc(x)}</span>`).join("")}</div>` : ""}
              ${incl.length ? `<h2 class="tp__h">Qué incluye</h2><ul class="tp__incl">${incl.map((x) => `<li><svg class="star"><use href="#star"/></svg>${esc(x)}</li>`).join("")}</ul>` : ""}
              ${plan.length ? `<h2 class="tp__h">El plan</h2><ol class="tp__plan">${plan.join("")}</ol>` : ""}
            </div>
            <aside class="tp__box sk sk--2">
              ${t.price ? `<div class="tp__price"><b>${esc(t.price)} €</b><span>por persona${t.deposit ? ` · señal ${esc(t.deposit)} €` : ""}</span></div>` : `<div class="tp__price"><b>${up ? "Precio pronto" : "Ya pasó"}</b><span>${up ? "Te lo mandamos al apuntarte" : "Apúntate y te avisamos del siguiente"}</span></div>`}
              ${spots ? `<p class="tp__spots">${spots}</p>` : ""}
              ${up ? countdown(t) : ""}
              <a class="btn btn--sun btn--lg" ${action}>${esc(label)}</a>
              <a class="btn btn--paper" href="${esc(wa)}" target="_blank" rel="noopener" data-wa>Pregúntanos por WhatsApp</a>
              <p class="tp__note">${bookable && !soldOut ? "Reservas con una señal; el resto, antes del viaje." : "Sin compromiso: te escribimos con fechas y precio."}</p>
            </aside>
          </div>
        </section>
        ${pics.length ? `<section class="section section--paper2"><div class="container"><div class="strips" id="tp-photos">${stripRow(own.length ? `Fotos de ${t.title}` : `SOMAD en ${t.title}`, pics, PLACE_FLAG[t.title])}</div></div></section>` : ""}
        ${others.length ? `<section class="section"><div class="container"><div class="section__head"><h2>Otros viajes</h2><a class="link-u" href="./#viajes">Ver todos</a></div><div class="trips">${others.map((x, i) => card(x, i, false)).join("")}</div></div></section>` : ""}`;
      const photos = document.getElementById("tp-photos");
      if (photos) bindStrips(photos);
    }
  }

  /* ───────── Calendar: one month at a time */
  const cal = document.getElementById("calendar");
  if (cal) {
    const MONTHS = ["enero", "febrero", "marzo", "abril", "mayo", "junio", "julio", "agosto", "septiembre", "octubre", "noviembre", "diciembre"];
    const DOW = ["L", "M", "X", "J", "V", "S", "D"];
    const dated = TRIPS.filter((t) => t.status !== "soon" && t.start);
    const key = (d) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
    const dayMap = {};
    dated.forEach((t) => {
      const a = parse(t.start), b = parse(t.end) || a;
      for (let d = new Date(a); d <= b; d.setDate(d.getDate() + 1)) {
        const k = key(d); if (!dayMap[k]) dayMap[k] = { t, first: +d === +a, last: +d === +b };
      }
    });
    const firstTrip = dated.map((t) => parse(t.start)).sort((a, b) => a - b)[0];
    const minMonth = new Date(Math.min(firstTrip || today, today)); minMonth.setDate(1);
    const maxMonth = new Date(today.getFullYear(), today.getMonth() + 18, 1);
    let cur = new Date(today.getFullYear(), today.getMonth(), 1);
    // if nothing upcoming is dated, still open on today
    const tripAction = (t) => tripAttrs(t).action;
    const render = () => {
      const y = cur.getFullYear(), mi = cur.getMonth();
      document.getElementById("cal-month").textContent = MONTHS[mi];
      document.getElementById("cal-year").textContent = y;
      const first = (cur.getDay() + 6) % 7, days = new Date(y, mi + 1, 0).getDate();
      const prevDays = new Date(y, mi, 0).getDate();
      const cells = DOW.map((d) => `<span class="dow">${d}</span>`);
      for (let i = first - 1; i >= 0; i--) cells.push(`<span class="day out">${prevDays - i}</span>`);
      const here = new Map();
      for (let d = 1; d <= days; d++) {
        const date = new Date(y, mi, d), hit = dayMap[key(date)];
        const done = hit && !isUpcoming(hit.t);
        const cls = ["day", hit ? "trip" : "", hit && hit.first ? "first" : "", hit && hit.last ? "last" : "", done ? "done" : "", +date === +today ? "today" : "", date < today ? "past" : ""].filter(Boolean).join(" ");
        cells.push(`<span class="${cls}" ${hit ? tripAction(hit.t) : ""} ${hit ? `title="${esc(hit.t.title)}"` : ""}>${d}</span>`);
        if (hit) here.set(hit.t.id, hit.t);
      }
      const rest = (7 - ((first + days) % 7)) % 7;
      for (let i = 1; i <= rest; i++) cells.push(`<span class="day out">${i}</span>`);
      document.getElementById("cal-grid").innerHTML = cells.join("");
      const list = [...here.values()];
      document.getElementById("cal-list").innerHTML = list.length ? list.map((t) => {
        const done = !isUpcoming(t);
        const full = t.spots && t.spotsLeft !== undefined && t.spotsLeft <= 0;
        const label = done ? "Avísame del próximo" : full ? "Lista de espera" : "Reservar plaza";
        return `<div class="calone__trip ${done ? "calone__trip--done" : ""}" ${tripAction(t)}><div><b>${esc(t.title)}</b><small>${esc(t.dateLabel)}${t.place ? ` · ${esc(t.place)}` : ""}${t.price && !done ? ` · ${esc(t.price)} €` : ""}</small></div><span class="btn ${done ? "btn--paper" : "btn--sun"} btn--sm">${label}</span></div>`;
      }).join("") : `<p class="calone__empty">${mi === today.getMonth() && y === today.getFullYear() ? "Este mes no hay viaje. Apúntate a la lista y te avisamos del próximo." : "Sin viajes este mes."}</p>`;
      document.getElementById("cal-prev").disabled = cur <= minMonth;
      document.getElementById("cal-next").disabled = cur >= maxMonth;
      document.getElementById("cal-today").hidden = mi === today.getMonth() && y === today.getFullYear();
    };
    const go = (n) => { cur = new Date(cur.getFullYear(), cur.getMonth() + n, 1); render(); };
    document.getElementById("cal-prev").addEventListener("click", () => go(-1));
    document.getElementById("cal-next").addEventListener("click", () => go(1));
    document.getElementById("cal-today").addEventListener("click", () => { cur = new Date(today.getFullYear(), today.getMonth(), 1); render(); });
    cal.addEventListener("keydown", (e) => { if (e.key === "ArrowLeft") go(-1); if (e.key === "ArrowRight") go(1); });
    let sx = null;
    cal.addEventListener("touchstart", (e) => (sx = e.touches[0].clientX), { passive: true });
    cal.addEventListener("touchend", (e) => { if (sx === null) return; const dx = e.changedTouches[0].clientX - sx; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); sx = null; });
    render();
  }

  /* ───────── Waiting list (CRM) */
  const dlg = document.getElementById("list-dlg");
  const form = document.getElementById("list-form");
  const okBox = document.getElementById("list-ok");
  const errBox = document.getElementById("list-err");
  const interestSel = document.getElementById("list-interest");
  const ANY = "El próximo, sea donde sea";
  if (interestSel) {
    const opts = [];
    upcoming.filter((t) => t.status !== "soon").forEach((t) => opts.push(listInterest(t)));
    opts.push(ANY);
    DESTINATIONS.forEach((d) => opts.push(d));
    interestSel.innerHTML = [...new Set(opts)].map((o) => `<option>${esc(o)}</option>`).join("");
    interestSel.value = ANY;
  }
  const ensureOption = (v) => { if (v && interestSel && ![...interestSel.options].some((o) => o.value === v)) interestSel.insertAdjacentHTML("afterbegin", `<option>${esc(v)}</option>`); };

  let mode = "list", bookTrip = null, listTrip = null, openedFrom = "";
  const el = (id) => document.getElementById(id);
  const setMode = (m, trip) => {
    mode = m; bookTrip = m === "book" ? trip : null; listTrip = m === "list" ? trip || null : null;
    const booking = m === "book";
    const named = listTrip && listTrip.title !== "Próximo viaje";
    el("list-kicker").textContent = booking ? "Reserva" : "Lista de espera";
    el("list-title").textContent = booking ? `Tu plaza en ${trip.title}` : named ? `Apúntate a ${listTrip.title}` : "Apúntate al próximo SOMAD";
    el("list-intro").textContent = booking ? "Rellena esto y te confirmamos la plaza. La reserva se cierra con la señal." : "Un minuto. Te escribimos cuando salga el viaje, con fechas y precio. Sin compromiso.";
    el("book-box").hidden = !booking;
    el("interest-field").hidden = booking;
    el("list-submit").textContent = booking ? "Solicitar plaza" : "Apuntarme";
    form.trip_id.value = trip ? trip.id : "";
    form.level.options[0].textContent = levelText((trip || {}).type);
    if (booking) {
      el("book-trip").textContent = trip.title;
      el("book-date").textContent = [trip.place, trip.dateLabel].filter(Boolean).join(" · ");
      el("book-price").innerHTML = trip.price ? `${esc(trip.price)} € / persona${trip.deposit ? `<small>señal ${esc(trip.deposit)} €</small>` : ""}` : `<small>precio por confirmar</small>`;
    }
  };
  const show = () => {
    form.hidden = false; okBox.hidden = true; errBox.hidden = true;
    dlg.showModal(); lock(); dlg.scrollTop = 0;
    setTimeout(() => form.name.focus(), 50);
  };
  const openList = (interest, tripId) => {
    if (!dlg) return;
    setMode("list", TRIPS.find((t) => t.id === tripId));
    ensureOption(interest);
    if (interestSel) interestSel.value = interest || ANY;
    track("form_open", "list");
    show();
  };
  const openBook = (tripId) => {
    const trip = TRIPS.find((t) => t.id === tripId);
    if (!trip) return openList();
    setMode("book", trip);
    track("form_open", "book");
    show();
  };
  if (dlg) { dlg.addEventListener("close", () => document.body.classList.remove("dlg-open")); }
  const lock = () => document.body.classList.add("dlg-open");
  /* "where the form was opened": section + trip card + button, e.g. "viajes · Lanzarote · Avísame del próximo" */
  const whereFrom = (btn) => {
    const sec = btn.closest("section[id], header, footer, .strip, .tp__box, .wa-float");
    const place = !sec ? "" : sec.classList.contains("tp__box") ? "página del viaje" : sec.id === "strip" ? "barra de arriba" : sec.id || sec.tagName.toLowerCase();
    const tripCard = btn.closest("[data-title]");
    return [place, tripCard && tripCard.dataset.title, btn.textContent.trim().slice(0, 40)].filter(Boolean).join(" · ");
  };
  document.addEventListener("click", (e) => {
    const b = e.target.closest("[data-book]");
    if (b) { e.preventDefault(); openedFrom = whereFrom(b); track("cta", openedFrom); openBook(b.dataset.book); return; }
    const t = e.target.closest("[data-list]");
    if (t) { e.preventDefault(); openedFrom = whereFrom(t); track("cta", openedFrom); openList(t.dataset.list, t.dataset.trip); return; }
    if (e.target.closest("[data-close]")) { dlg.close(); return; }
    if (e.target.closest("[data-wa]")) { track("wa", pageName()); return; }
    if (e.target.closest('a[href*="instagram.com"]')) { track("ig", pageName()); return; }
    const c = e.target.closest("[data-card]");
    if (c) track("trip_card", c.dataset.card);
  });
  if (dlg) dlg.addEventListener("click", (e) => { if (e.target === dlg) dlg.close(); });

  const composeWa = (d) => `Hola SOMAD! ${mode === "book" ? `Quiero reservar plaza en ${bookTrip.title} (${bookTrip.dateLabel}) 🏄` : "Quiero apuntarme a la lista de espera 🌊"}\nNombre: ${d.name}\nNivel: ${d.level}${mode === "book" ? "" : `\nViaje: ${d.interest}`}\nSomos: ${d.people}${d.email ? `\nEmail: ${d.email}` : ""}${d.message ? `\nNota: ${d.message}` : ""}`;
  const showOk = () => {
    form.hidden = true; okBox.hidden = false;
    const booking = mode === "book";
    el("ok-title").textContent = booking ? "¡Plaza solicitada!" : "¡Estás dentro!";
    el("ok-text").textContent = booking
      ? (bookTrip.paymentLink ? `Te la guardamos ${bookTrip.deposit ? `al recibir la señal de ${bookTrip.deposit} €` : "al recibir la señal"}. Puedes pagarla ahora o esperar a que te escribamos.` : "Te escribimos en breve para confirmarla y mandarte cómo pagar la señal.")
      : "Te escribimos en cuanto salga el próximo viaje. Mientras tanto, síguenos para ver lo que se cuece.";
    const pay = el("ok-pay");
    pay.hidden = !(booking && bookTrip.paymentLink);
    if (!pay.hidden) pay.href = bookTrip.paymentLink;
  };

  if (form) form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errBox.hidden = true;
    const f = new FormData(form);
    const d = {
      name: (f.get("name") || "").trim(),
      email: (f.get("email") || "").trim(),
      phone: (f.get("phone") || "").trim(),
      level: f.get("level"),
      interest: f.get("interest"),
      people: Number(f.get("people")) || 1,
      message: (f.get("message") || "").trim(),
      consent: form.consent.checked,
      source: "web",
      ctx: ctx(openedFrom)
    };
    if (f.get("website")) { showOk(); return; } // honeypot
    if (d.name.length < 2) return showErr("Dinos tu nombre.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(d.email)) return showErr("Ese email no parece correcto.");
    if (!d.consent) return showErr("Necesitamos tu permiso para guardar los datos.");
    if (!hasDb) {
      window.open(waUrl(composeWa(d)), "_blank", "noopener");
      showOk();
      return;
    }
    let table = "leads", payload = { ...d, trip_id: listTrip ? listTrip.id : null };
    if (mode === "book") {
      table = "bookings";
      const { interest, source, ...rest } = d;
      payload = { ...rest, trip_id: bookTrip.id, trip_title: bookTrip.title, trip_date: bookTrip.dateLabel || null };
    }
    const btn = document.getElementById("list-submit");
    btn.disabled = true; btn.textContent = "Enviando…";
    try {
      const r = await fetch(`${API}/api/${table}`, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(payload) });
      if (!r.ok) { const j = await r.json().catch(() => ({})); throw new Error(j.error || `HTTP ${r.status}`); }
      track("form_submit", mode);
      flush();
      const keepMode = mode, keepTrip = bookTrip, keepList = listTrip;
      form.reset(); if (interestSel) interestSel.value = ANY;
      mode = keepMode; bookTrip = keepTrip; listTrip = keepList;
      showOk();
    } catch (err) {
      console.error(err);
      showErr(/Email|nombre|consentimiento/.test(err.message) ? err.message : "No hemos podido guardarlo. Prueba otra vez o escríbenos por WhatsApp.");
    }
    btn.disabled = false; btn.textContent = mode === "book" ? "Solicitar plaza" : "Apuntarme";
  });
  function showErr(m) { errBox.textContent = m; errBox.hidden = false; }

  /* Reveal on scroll */
  document.querySelectorAll(".trip,.dest__card,.step,.value,.faq details,.perk,.strip-row").forEach((el) => el.classList.add("reveal"));
  const io = new IntersectionObserver((entries) => {
    entries.forEach((e) => { if (e.isIntersecting) { e.target.classList.add("is-in"); io.unobserve(e.target); } });
  }, { threshold: 0.1 });
  document.querySelectorAll(".reveal").forEach((el) => io.observe(el));
})();
