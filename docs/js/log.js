/* log.js: loads first. Keeps a short record of what the app did, on this device only, for a problem report. If the rest of the app cannot start, it says so.
   Written in old syntax on purpose, so that a browser too old for the app can still run this file. */
var Log = {
  up: false, now: [], was: [], kept: true, fault: null, t: 0, MAX: 250,
  add: function (kind, text) {
    text = String(text === undefined || text === null ? "" : text).replace(/\s+/g, " ").slice(0, kind === "error" ? 700 : 200); var l = this.now, z = l[l.length - 1], me = this;
    if (z && z[1] === kind && z[2] === text) { z[0] = Date.now(); z[3] = (z[3] || 1) + 1; } else { l.push([Date.now(), kind, text]); if (l.length > this.MAX) l.splice(0, l.length - this.MAX); }
    if (!this.t) this.t = setTimeout(function () { me.keep(); }, 1500);
  },
  keep: function () { clearTimeout(this.t); this.t = 0; try { localStorage.setItem("st-log", JSON.stringify(this.now)); } catch (e) { this.kept = false; } },
  // an error in one line, without the address of the site
  say: function (e) {
    if (!e || typeof e !== "object") return String(e); var m = (e.name ? e.name + ": " : "") + (e.message || e.code || ""), s = String(e.stack || "").split("\n").filter(function (x) { return /:\d+/.test(x) && x.indexOf(e.message) < 0; }).slice(0, 4).map(function (x) { return x.replace(/https?:\/\/[^\/\s]+(\/[^\s:]*\/)?|blob:\S*?\/(?=[^\/]*:\d)/g, "").trim(); }).join(" < ");
    if (!e.message && !e.code) try { m = JSON.stringify(e).slice(0, 300); } catch (x) {} return m + (s ? " [" + s + "]" : "");
  },
  // did the last visit end while the app was on screen, without being closed? That is what a crash looks like
  crashed: function () { for (var i = this.was.length - 1; i >= 0; i--) if (this.was[i][1] === "app") return !/^(closed|out of sight)/.test(this.was[i][2]); return false; },
  start: function () {
    var me = this; try { this.was = JSON.parse(localStorage.getItem("st-log") || "[]") || []; } catch (e) { this.kept = false; } if (!(this.was instanceof Array)) this.was = [];
    ["error", "warn"].forEach(function (k) { var f = console[k]; console[k] = function () { try { me.add(k === "error" ? "error" : "warning", Array.prototype.map.call(arguments, me.say).join(" ")); } catch (e) {} return f.apply(console, arguments); }; });
    window.addEventListener("error", function (e) {
      var t = e.target; if (t && t !== window && (t.src || t.href)) { me.add("error", "Could not load " + String(t.src || t.href).replace(/^.*\//, "").slice(0, 80)); return; } if (/ResizeObserver loop/.test(e.message)) return;
      me.add("error", "Uncaught " + (e.error ? me.say(e.error) : e.message + " " + String(e.filename || "").replace(/^.*\//, "") + ":" + e.lineno)); if (me.fault && e.error) me.fault(e.error);
    }, true);
    window.addEventListener("unhandledrejection", function (e) { me.add("error", "Unhandled " + me.say(e.reason)); if (me.fault) me.fault(e.reason); });
    document.addEventListener("visibilitychange", function () { me.add("app", document.hidden ? "out of sight" : "on screen"); me.keep(); });
    ["online", "offline"].forEach(function (k) { window.addEventListener(k, function () { me.add("network", k); }); });
    window.addEventListener("pagehide", function () { me.add("app", "closed"); me.keep(); }); window.addEventListener("pageshow", function (e) { if (e.persisted) me.add("app", "on screen"); });
    window.addEventListener("load", function () { setTimeout(function () { if (!me.up) me.stuck(); }, 2500); }); this.add("app", "started");
  },
  stuck: function () {
    var h = document.getElementById("start"), d = document.createElement("div"), t = document.createElement("textarea"), p; if (!h) return; d.setAttribute("role", "alert"); d.style.cssText = "background:#fff;color:#1b1718;padding:18px;font-size:17px;line-height:1.4";
    p = document.createElement("p"); p.textContent = "The app could not start. Part of it did not download, or this browser is too old for it. Reload the page first. If that does not help, use a current version of Chrome, Safari, Edge or Firefox."; d.appendChild(p);
    p = document.createElement("p"); p.textContent = "To report it, copy this text and send it to the person who gave you the app:"; d.appendChild(p);
    t.readOnly = true; t.rows = 8; t.style.cssText = "width:100%;box-sizing:border-box;font-size:14px"; t.value = "Character Sheet did not start\n" + new Date().toString() + "\n" + navigator.userAgent + "\n" + this.now.map(function (x) { return x[1] + ": " + x[2]; }).join("\n"); t.onclick = function () { t.select(); }; d.appendChild(t); h.insertBefore(d, h.firstChild);
  }
};
Log.start();
