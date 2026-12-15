// visit-log.js: 방문 기록을 구글 설문지(시트)로 보냅니다. 화면에는 아무것도 바꾸지 않습니다.
// 끄는 법: 주소 끝에 ?nolog=1 을 붙여 한 번 열면 그 브라우저는 기록하지 않습니다. 다시 켜려면 ?nolog=0
(function () {
  "use strict";
  try {
    var ENDPOINT = "https://docs.google.com/forms/d/e/1FAIpQLSfk8bsGVfV40tjRjd_BObqIiqHKUFpifMH4-NCf9THcCpl3UQ/formResponse";
    var F = { event: "entry.1449657489", visitor: "entry.488837133", session: "entry.1106104023", page: "entry.1290464815", referrer: "entry.1535714186", device: "entry.1715512455", value: "entry.1059563509", extra: "entry.239302433" };
    var MAX_EVENTS = 80;
    if (window.top !== window.self) return;
    if (/^(localhost|127\.|\[::1\])/.test(location.hostname) || location.protocol === "file:") return;
    var qs = new URLSearchParams(location.search);
    var ls = safeStore(window.localStorage), ss = safeStore(window.sessionStorage);
    if (qs.get("nolog") === "1") ls.set("hp_nolog", "1");
    if (qs.get("nolog") === "0") ls.del("hp_nolog");
    if (ls.get("hp_nolog") === "1") return;

    function safeStore(s) {
      return {
        get: function (k) { try { return s.getItem(k); } catch (e) { return null; } },
        set: function (k, v) { try { s.setItem(k, v); } catch (e) {} },
        del: function (k) { try { s.removeItem(k); } catch (e) {} }
      };
    }
    function rid() { return Math.random().toString(36).slice(2, 10) + Date.now().toString(36).slice(-4); }

    var visitor = ls.get("hp_vid"); var firstVisit = !visitor;
    if (!visitor) { visitor = rid(); ls.set("hp_vid", visitor); ls.set("hp_first", new Date().toISOString()); }
    var session = ss.get("hp_sid"); var newSession = !session;
    if (!session) { session = rid(); ss.set("hp_sid", session); ls.set("hp_visits", String((parseInt(ls.get("hp_visits") || "0", 10) || 0) + 1)); }
    var visits = parseInt(ls.get("hp_visits") || "1", 10) || 1;
    var sent = parseInt(ss.get("hp_n") || "0", 10) || 0;
    var geo = null; try { geo = JSON.parse(ss.get("hp_geo") || "null"); } catch (e) {}

    var nav = navigator, scr = window.screen || {};
    var conn = nav.connection || {};
    var device = {
      ua: nav.userAgent, lang: nav.language, langs: (nav.languages || []).slice(0, 4).join(","),
      tz: (function () { try { return Intl.DateTimeFormat().resolvedOptions().timeZone; } catch (e) { return ""; } })(),
      screen: (scr.width || 0) + "x" + (scr.height || 0), viewport: window.innerWidth + "x" + window.innerHeight,
      dpr: window.devicePixelRatio || 1, touch: nav.maxTouchPoints || 0, platform: nav.platform || "",
      mem: nav.deviceMemory || "", cores: nav.hardwareConcurrency || "", net: conn.effectiveType || "",
      dark: !!(window.matchMedia && matchMedia("(prefers-color-scheme: dark)").matches),
      reduceMotion: !!(window.matchMedia && matchMedia("(prefers-reduced-motion: reduce)").matches),
      bot: !!nav.webdriver || /bot|crawl|spider|headless|lighthouse|preview/i.test(nav.userAgent)
    };
    var utm = {}; ["utm_source", "utm_medium", "utm_campaign", "ref", "from"].forEach(function (k) { if (qs.get(k)) utm[k] = qs.get(k); });

    function send(event, value, extra, beacon) {
      if (sent >= MAX_EVENTS && event !== "leave") return;
      sent += 1; ss.set("hp_n", String(sent));
      var x = Object.assign({ n: sent, t: new Date().toISOString(), visits: visits, first: firstVisit, title: document.title }, extra || {});
      if (geo) x.geo = geo;
      var p = new URLSearchParams();
      p.set(F.event, event); p.set(F.visitor, visitor); p.set(F.session, session);
      p.set(F.page, location.pathname + location.hash); p.set(F.referrer, document.referrer || "(직접)");
      p.set(F.device, JSON.stringify(device)); p.set(F.value, String(value == null ? "" : value)); p.set(F.extra, JSON.stringify(x));
      try {
        if (beacon && nav.sendBeacon && nav.sendBeacon(ENDPOINT, p)) return;
        fetch(ENDPOINT, { method: "POST", mode: "no-cors", body: p, keepalive: true, credentials: "omit" }).catch(function () {});
      } catch (e) {}
    }

    // 1) 페이지 열람
    var perf = {}; try { var nt = performance.getEntriesByType("navigation")[0]; if (nt) perf = { type: nt.type, loadMs: Math.round(nt.loadEventEnd || nt.domContentLoadedEventEnd || 0), ttfbMs: Math.round(nt.responseStart || 0) }; } catch (e) {}
    send("pageview", newSession ? "new-session" : "same-session", { utm: utm, query: location.search, perf: perf, histLen: history.length });

    // 2) 대략의 접속 지역과 통신사/기관 이름 (IP 주소 자체는 저장하지 않습니다)
    if (!geo) {
      fetch("https://ipapi.co/json/", { credentials: "omit" }).then(function (r) { return r.ok ? r.json() : null; }).then(function (j) {
        if (!j || j.error) return;
        geo = { country: j.country_name || "", region: j.region || "", city: j.city || "", org: j.org || "", asn: j.asn || "" };
        ss.set("hp_geo", JSON.stringify(geo)); send("geo", geo.org + " / " + geo.city, {});
      }).catch(function () {});
    }

    // 3) 구역별로 본 시간
    var dwell = {}, seen = [], current = {}, started = Date.now(), active = 0, lastTick = Date.now(), maxScroll = 0;
    function tick() { var now = Date.now(); if (!document.hidden) { var d = now - lastTick; if (d < 5000) { active += d; Object.keys(current).forEach(function (id) { dwell[id] = (dwell[id] || 0) + d; }); } } lastTick = now; }
    setInterval(tick, 1000);
    if ("IntersectionObserver" in window) {
      var io = new IntersectionObserver(function (es) {
        es.forEach(function (e) {
          var id = e.target.id; if (!id) return;
          if (e.isIntersecting && e.intersectionRatio >= 0.25) { current[id] = 1; if (seen.indexOf(id) < 0) { seen.push(id); send("section", id, { order: seen.length, atSec: Math.round((Date.now() - started) / 1000) }); } }
          else delete current[id];
        });
      }, { threshold: [0, 0.25, 0.6] });
      var watch = function () { document.querySelectorAll("section[id], main > [id], [data-v139-chapter]").forEach(function (el) { if (!el.__hp && !el.hidden) { el.__hp = 1; io.observe(el); } }); };
      watch(); setTimeout(watch, 3000); setTimeout(watch, 9000);
    }

    // 4) 스크롤 깊이
    var marks = [25, 50, 75, 90, 100], hit = {};
    window.addEventListener("scroll", function () {
      var h = Math.max(document.documentElement.scrollHeight - window.innerHeight, 1);
      var pct = Math.min(100, Math.round((window.scrollY / h) * 100)); if (pct > maxScroll) maxScroll = pct;
      marks.forEach(function (m) { if (pct >= m && !hit[m]) { hit[m] = 1; send("scroll", m, { atSec: Math.round((Date.now() - started) / 1000) }); } });
    }, { passive: true });

    // 5) 클릭 (링크, 버튼)
    document.addEventListener("click", function (ev) {
      var el = ev.target && ev.target.closest ? ev.target.closest("a,button,[role=button],[data-page-link],summary") : null; if (!el) return;
      var label = (el.id || el.getAttribute("data-page-link") || el.getAttribute("aria-label") || (el.textContent || "").trim()).slice(0, 80);
      var href = el.getAttribute && el.getAttribute("href") || "";
      var sec = el.closest("section[id]");
      send("click", label || el.tagName, { href: href, outbound: /^https?:/.test(href) && href.indexOf(location.host) < 0, tag: el.tagName, section: sec ? sec.id : "", x: Math.round(ev.clientX), y: Math.round(ev.clientY) });
    }, true);

    // 6) 주소(해시, 페이지) 이동
    var lastPath = location.pathname + location.hash;
    function route(why) { var p = location.pathname + location.hash; if (p !== lastPath) { send("route", p, { from: lastPath, why: why }); lastPath = p; } }
    window.addEventListener("hashchange", function () { route("hash"); }); window.addEventListener("popstate", function () { route("pop"); });

    // 7) 복사, 인쇄, 오류, 창 크기
    document.addEventListener("copy", function () { send("copy", String(window.getSelection ? window.getSelection() : "").slice(0, 120), {}); });
    window.addEventListener("beforeprint", function () { send("print", "", {}); });
    var errN = 0; window.addEventListener("error", function (e) { if (errN++ < 3) send("error", (e.message || "").slice(0, 160), { src: (e.filename || "").slice(-80), line: e.lineno || 0 }); });
    var rz; window.addEventListener("resize", function () { clearTimeout(rz); rz = setTimeout(function () { send("resize", window.innerWidth + "x" + window.innerHeight, {}); }, 1500); });

    // 8) 떠날 때 요약 (머문 시간, 최대 스크롤, 구역별 시간)
    var leftAt = 0;
    function leave(why) {
      tick(); var now = Date.now(); if (now - leftAt < 3000) return; leftAt = now;
      var d = {}; Object.keys(dwell).forEach(function (k) { var s = Math.round(dwell[k] / 1000); if (s > 0) d[k] = s; });
      send("leave", Math.round(active / 1000), { why: why, totalSec: Math.round((now - started) / 1000), activeSec: Math.round(active / 1000), maxScroll: maxScroll, sections: seen, dwellSec: d }, true);
    }
    document.addEventListener("visibilitychange", function () { if (document.hidden) leave("hidden"); else send("return", Math.round((Date.now() - started) / 1000), {}); });
    window.addEventListener("pagehide", function () { leave("pagehide"); });
    // 오래 머무는 경우 1분, 3분, 10분에 생존 신호
    [60, 180, 600].forEach(function (s) { setTimeout(function () { if (!document.hidden) send("alive", s, { maxScroll: maxScroll, sections: seen.length }); }, s * 1000); });
  } catch (e) {}
})();
