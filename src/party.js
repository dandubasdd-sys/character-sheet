/* party.js: only in the party version. The player's side of a live game: joining, the bar that says how it is going, and this character's live numbers for the DM.
   It only reads the sheet. Nothing that arrives here changes a character. */
"use strict";
const Party = {
  id: null, link: null, line: null, dm: false, sent: "", t: 0, last: 0, over: null, html0: "", held: false, bye: null, kept: 0, HOURS12: 432e5, AWAY: 18e5,
  // ---------- this character's place in a campaign ----------
  async start() {
    const id = S.id; if (!Live.on() || !Live.relay || !id) return this.stop(); if (this.id === id && this.line) { this.sent = ""; this.soon(); return this.bar(); }
    this.stop(); this.id = id; let l = null; try { l = await Union.get("link", id); } catch (e) { return; } if (this.id !== id || !Live.on()) return; this.link = l || null; if (l) this.connect(); this.bar();
  },
  stop() { if (this.line) this.line.end(); clearTimeout(this.t); Object.assign(this, { id: null, link: null, line: null, dm: false, sent: "", t: 0, over: null }); this.bar(); },
  connect() {
    if (this.line) this.line.end(); const l = this.link; this.over = null; this.dm = false;
    this.line = new Line({ url: Live.relay + "/r/" + l.room, hello: () => ({ k: "hello", v: Live.V, role: "p", id: l.seat, key: l.key }), heard: (m) => this.heard(m), told: (s, code, why) => this.told(s, code, why) });
  },
  told(s, code, why) {
    this.dm = false; this.sent = ""; if (s === "up") this.over = null; // after every new connection, "here" follows and the numbers go again: a change may have been sent into a dead one
    if (s === "over") { this.over = [code, why]; if (code === 1000 || (code === 4005 && why !== "not in this party")) this.forget(this.id); if (code === 1000 && this.bye) this.bye(true); } this.bar(); // "not in this party" may only mean that the relay has forgotten the campaign, so the link stays until the player says otherwise
  },
  heard(m) {
    if (m.k === "here" && Array.isArray(m.b)) { const is = m.b.includes("dm"); if (is && !this.dm) { this.dm = true; this.sent = ""; this.soon(); } this.dm = is; this.tick(); }
    else if (m.k === "now" && m.from === "dm" && m.b && m.b.view) { const w = Live.view(m.b.view), l = this.link; if (!w || !l) return; l.name = w.name || l.name; l.on = w.on; l.t = Date.now(); this.keep(); this.sent = ""; this.soon(); } // the DM's screen says this when it has just connected, so it may have missed the last numbers
    this.bar();
  },
  forget(id) { if (this.id === id) this.link = null; if (Live.get("linked", false) || Live.on()) return Union.del("link", id).catch(() => {}); },
  keep() { this.kept = Date.now(); return Union.put("link", this.id, this.link).catch(() => {}); },
  // link.t is when the DM's screen was last there. It may be away for a while without ending the session. But if it has been gone for half an hour, the session was ended while nobody here could hear it
  tick() { const l = this.link, t = Date.now(); if (!l || !this.line) return; if (this.dm) { l.t = t; if (t - this.kept > 6e4) this.keep(); } else if (l.on && this.line.up && t - (l.t || 0) > this.AWAY) { l.on = false; this.keep(); } this.bar(); },
  session() { const l = this.link; return !!l && !!l.on && Date.now() - (l.t || 0) < this.HOURS12; },
  busy() { return this.session() && !this.over; },

  // ---------- the live numbers ----------
  card() {
    const p = (n) => plain(txt(n)).trim(), m = Math.round(hpMax()) || 0, a = acNow(), iv = mods("init", ""), row = (n, f) => Array.from({ length: n }, (_, i) => f(i + 1)).filter(Boolean), marks = (k) => row(3, (i) => on("Death Save " + k + i)).length, s = (v) => String(v === undefined || v === null ? "" : v);
    const cur = val("HP Current") === "" ? m : Math.round(num("HP Current")), D = S.x.dmg || {}, names = (k) => DMG.filter((t) => D[t[0]] === k).map((t) => t[1].toLowerCase()).join(", "), fx = active().filter((f) => (f.res || []).length).map((f) => (f.res.includes("all") ? "all damage" : f.res.join(", ")) + " (" + f.n + ")");
    const c = {
      name: p("PC Name") || "Unnamed character", cls: p("Class and Levels"), lv: Math.round(num("Character Level")), hp: { c: cur, m, t: Math.round(num("HP Temp")) }, ac: a.n === undefined ? "" : s(a.n), spd: s(speedNow().v),
      cond: S.x.cond.slice(), exh: S.x.exh || 0, conc: s(S.x.conc), fx: fxOn().filter((f) => f.n !== S.x.conc).map((f) => f.n + (f.lab ? ", " + f.lab : "")), pp: s(passive("Perc")), dc: [...new Set([1, 2].map((i) => p("Spell save DC " + i)).filter(Boolean))],
      slots: slots().filter((x) => x.max).map((x) => [x.l, x.max, x.used]), lim: row(16, (i) => { const n = p("Limited Feature " + i); return n && [n, Math.round(num("Limited Feature Max Usages " + i)), Math.round(num("Limited Feature Used " + i)), p("Limited Feature Recovery " + i)]; }), hd: row(3, (i) => num("HD" + i + " Level") && ["d" + s(val("HD" + i + " Die")), Math.round(num("HD" + i + " Level")), Math.round(num("HD" + i + " Used"))]),
      ds: [marks("Success"), marks("Fail")], insp: on("Inspiration"), init: p("Initiative bonus"), initm: [iv.net > 0 ? "advantage" : iv.net < 0 ? "disadvantage" : ""].concat(iv.add.map(([n, v]) => dstr(String(v)) + " " + n)).filter(Boolean).join(", "), pb: p("Proficiency Bonus"),
      res: [].concat(names("i") ? "Immune: " + names("i") : [], names("v") ? "Vulnerable: " + names("v") : [], row(6, (i) => p("Resistance Damage Type " + i) && "Resists: " + p("Resistance Damage Type " + i)), fx.map((x) => "Resists: " + x)),
      sv: Object.fromEntries(abMods().map(([k]) => [k, p(k + " ST Mod")])), sk: Object.fromEntries(SK.map(([k]) => [k, p(skillField(k))])), miss: this.missing().map((x) => x[0])
    };
    return Live.card(c);
  },
  // what the DM needs and this sheet doesn't have
  missing() { return [["hp", "maximum hit points", !(hpMax() > 0)], ["ac", "Armor Class", txt("AC") === ""], ["init", "initiative bonus", txt("Initiative bonus") === ""], ["cls", "class", !plain(txt("Class and Levels")).trim()], ["lv", "level", !(num("Character Level") > 0)]].filter((x) => x[2]); },
  // at most once a second, only when something is different, and only while the DM is there
  soon() { if (!this.line || !this.dm || this.t) return; this.t = setTimeout(() => { this.t = 0; this.push(); }, Math.max(60, 1000 - (Date.now() - this.last))); },
  push() { if (!S.ready || S.id !== this.id || !this.dm || !this.line) return; let c; try { c = this.card(); } catch (e) { console.error(e); return; } const j = JSON.stringify(c); if (!c || j === this.sent) return; if (this.line.send({ k: "now", b: { card: c } })) { this.sent = j; this.last = Date.now(); } },
  // two windows with this character and no session: the one being looked at takes the place, so the DM finds it when a session starts
  back() { if (!document.hidden && this.over && this.over[0] === 4001 && !this.session() && this.line) { this.over = null; this.line.go(); } },
  still() { if (this.line && this.dm && !document.hidden && Date.now() - this.last > 25000 && this.line.send({ k: "now", b: { here: 1 } })) this.last = Date.now(); },

  // ---------- the bar ----------
  bar() {
    const e = $("#sess"); if (!e) return; const w = this.busy(); if (w !== this.held) { this.held = w; Pwa.show(); if (Pwa.wait) Pwa.draw(); } const l = this.link, o = this.over, // an update waits from the moment a session starts until it ends
      b = (k, t, c) => '<button type="button" class="' + (c || "") + '" data-pt="' + k + '">' + t + "</button>", say = (t, s, btns, bad) => '<div class="' + (bad ? "bad" : "") + '"><span><b>' + t + "</b>" + (s ? "<small>" + s + "</small>" : "") + "</span>" + (btns || "") + "</div>"; let h = "";
    if (S.ready && S.id === this.id && Live.on()) {
      if (o && o[0] === 4005 && l) h = say("Your DM's game doesn't know this device", "They may still be setting it up, or have removed this device. Your character is still yours.", b("here", "Try again", "main") + b("ok", "Forget it"), 1); else if (o && o[0] === 4005) h = say(o[1] === "another device has this seat" ? "This character now plays from another device" : o[1] === "campaign deleted" ? "Your DM deleted this campaign" : "Your DM removed this device from the campaign", "Your character is still here, and still yours.", b("join", "Join again") + b("ok", "OK"), 1);
      else if (this.session()) {
        const nm = esc(l.name || "Your game"), miss = this.missing();
        if (o && o[0] === 4001) h = say("This character is open somewhere else", "Your DM sees that one.", b("here", "Use it here", "main"), 1); else if (o && o[0] === 4002) h = say("Update the app to join in", "Your DM is on a newer version.", b("update", "Update and join", "main"), 1);
        else if (this.line && this.line.up && this.dm) h = say(nm, "Connected. Your DM sees your numbers.", b("info", "Details", "sm")); else if (this.line && this.line.up) h = say(nm, "Your DM's screen is away. Keep playing; it catches up by itself.", b("info", "Details", "sm")); else h = say(nm, "Reconnecting… Keep playing; your DM gets your numbers as soon as you are back.", b("info", "Details", "sm"), 1);
        if (!o && miss.length) h += say("Your sheet has no " + miss.map((x) => x[1]).join(", ").replace(/, ([^,]*)$/, " or $1"), "Your DM can't see what isn't filled in.", b("fill", miss[0][0] === "hp" ? "Set maximum" : "Fill it in", "main"), 1);
      }
    }
    if (h !== this.html0) { e.innerHTML = this.html0 = h; e.hidden = !h; }
  },
  fill() { const m = this.missing(); if (!m.length) return; if (m[0][0] === "hp") return ACT.hpmax(); if (!S.edit) UI.edit(true); UI.go("build"); scrollTo(0, 0); toast({ ac: "Fill in your armor, or your scores if they are empty.", init: "Fill in your scores, or the initiative bonus.", cls: "Fill in your class and level.", lv: "Fill in your level." }[m[0][0]]); },

  // ---------- joining ----------
  WHAT: '<p>While you are connected, your DM sees your name, class, level, hit points, Armor Class, speed, initiative, proficiency bonus, conditions, effects, saves, skills, passive Perception, spell save DC, spell slots, limited features, hit dice, death saves, inspiration and resistances, and what kind of device this is.</p><p class="hint">Not your notes, inventory, gold or the sheet itself. Nothing is stored on the way. Your DM\'s computer keeps the last numbers it was sent.</p>',
  menu() { if (!S.ready) return toast("Open a character first."); if (Ph.live) Ph.shut(); return this.link ? this.info() : this.join(); },
  async info() {
    const l = this.link; if (!l) return this.join(); const r = await Dlg.ask("Your game", '<p class="msg"><b>' + esc(l.name || "Your DM's campaign") + "</b><br>" + (this.session() ? (this.line && this.line.up && this.dm ? "A session is on, and you are connected." : "A session is on. Connecting…") : "No session is on. When your DM starts one, you are connected by yourself.") + "</p>" + this.WHAT, ["Leave this campaign", "Close"], { html: 1, cls: "narrow", ready: (d) => $("footer .main", d).classList.remove("main") });
    if (r.b !== 0) return; const s = await Dlg.ask("Leave this campaign?", "Your DM stops seeing your numbers. To come back you need a new code. Your character stays as it is.", ["Leave", "Stay"], { cls: "narrow" }); if (s.b !== 0 || this.link !== l) return;
    const id = this.id, told = !!this.line && this.line.send({ k: "leave" }) && (await new Promise((ok) => { this.bye = ok; setTimeout(() => ok(false), 3000); })); this.bye = null; await this.forget(id); if (this.id === id) { if (this.line) this.line.end(); this.line = null; this.over = null; this.dm = false; this.bar(); } toast(told ? "You have left the campaign." : "You have left. Your DM keeps your last numbers until they remove you, because there is no connection right now.");
  },
  join() {
    const id = S.id, name = (plain(txt("PC Name")).trim() || "Unnamed character").slice(0, 40); let door = null, key = "", code = "", st = "ask", bad = "";
    if (!Live.relay) return Dlg.note("Join a game", "Live games don't work at this address."); if (!window.isSecureContext || !crypto.subtle) return Dlg.note("Join a game", "Live games need a secure address, one that starts with https.");
    const shut = () => { if (door) door.end(); door = null; Dlg.shut(d); }, d = Dlg.open('<h2>Join a game</h2><div class="body" id="jbody"></div>', "narrow", shut);
    const draw = () => {
      $("#jbody", d).innerHTML = st === "wait" ? '<p class="jw" role="status"><b>Waiting for your DM</b><br>They see ' + esc(name) + " knocking, and let you in.</p>" + '<footer class="jf"><button type="button" data-j="x">Cancel</button></footer>' : '<form class="jform">' + this.WHAT + '<label class="fl"><span>The code on your DM\'s screen</span><input id="jcode" class="jcode" autocomplete="off" autocapitalize="characters" autocorrect="off" spellcheck="false" maxlength="9" value="' + esc(code) + '"></label><p class="warn" role="alert">' + esc(bad) + '</p><footer class="jf"><button type="submit" class="main">Join</button><button type="button" data-j="x">Cancel</button></footer></form>'; const f = $("#jcode", d); if (f) f.focus();
    }, back = (why) => { if (door) door.end(); door = null; st = "ask"; bad = why; draw(); };
    d.addEventListener("click", (e) => { if (e.target.closest("[data-j=x]")) shut(); });
    d.addEventListener("submit", async (e) => {
      e.preventDefault(); e.stopPropagation(); code = $("#jcode", d).value; const c = Live.code(code); if (!c) { bad = "The code has six letters and numbers."; return draw(); } st = "wait"; bad = ""; draw(); key = Live.key(); const hash = await Live.sha(key), dev = Live.device().slice(0, 40); if (!d.isConnected) return;
      door = new Line({ url: Live.relay + "/c/" + c, hello: () => ({ k: "hello", v: Live.V, role: "p", key: hash, name, dev }),
        heard: async (m) => { if (m.k !== "come" || !/^[A-Za-z0-9_-]{22}$/.test(m.room) || !/^[A-Za-z0-9_-]{1,40}$/.test(m.id)) return; const l = { room: m.room, seat: m.id, key, name: "", on: true, t: Date.now() }; door.end(); door = null; try { await Union.put("link", id, l); Live.set("linked", true); } catch (x) { return back("This browser is not keeping data, so it can't stay in a game. Use the installed app, or a normal window."); } shut(); if (S.id === id) { this.id = id; this.link = l; this.connect(); this.bar(); toast("You're in. From now on this happens by itself."); } },
        told: (s, n) => { if (s === "off" && st === "wait") { const w = $(".jw b", d); if (w) w.textContent = "Connecting…"; } else if (s === "up") { if (st === "wait") draw(); } else if (s === "over" && n !== 1000) back({ 4001: "You are already knocking from another window.", 4002: "Update the app first, then join.", 4004: "That code doesn't work. Check it, and ask your DM to keep the join panel open.", 4007: "Your DM said no to this one. Ask them, and try again." }[n] || "That didn't work. Try again."); } });
    }); draw(); return d;
  },
  act(k) {
    if (k === "menu") return this.menu(); if (k === "info") return this.info(); if (k === "join") { this.over = null; this.bar(); return this.join(); } if (k === "ok") { if (this.link) this.forget(this.id); this.over = null; return this.bar(); } if (k === "fill") return this.fill(); if (k === "run") return (S.ready ? Save.now() : Promise.resolve()).then(() => Live.go("dm"));
    if (k === "here" && this.line) { this.over = null; this.line.go(); return this.bar(); } if (k === "update") return Pwa.wait ? Pwa.go() : Pwa.check();
  },
  // the way in: in the menus, in Settings and on the start page. None of it is there while the live part is hidden
  ways(c) { return '<div class="btns ' + (c || "") + '"><button type="button" data-pt="menu">' + (this.link ? "Your game" : "Join a game") + '</button><button type="button" data-pt="run">Run a game</button></div>'; },
  look() {
    let n = $("#navgame"); if (Live.on() && !n) { n = document.createElement("button"); n.type = "button"; n.id = "navgame"; n.className = "act"; n.dataset.pt = "menu"; n.textContent = "Game"; $("#hist").before(n); } else if (!Live.on() && n) n.remove();
    let s = $("#startgame"); if (Live.on() && !s) { s = document.createElement("div"); s.id = "startgame"; s.innerHTML = '<h2>Live games</h2><p>Run a game for your party from this device. To join one, open your character first.</p><div class="btns"><button type="button" data-pt="run">Run a game</button></div>'; $("#backc").after(s); } else if (!Live.on() && s) s.remove(); if (S.ready) UI.draw();
  }
};
{ const f = UI.opened; UI.opened = function () { f.call(UI); Party.start(); }; }
{ const f = UI.changed; UI.changed = function (...a) { f.apply(UI, a); Party.soon(); Party.bar(); }; }
{ const f = UI.draw; UI.draw = function () { f.call(UI); Party.soon(); }; } // conditions and effects are drawn without a change on the sheet
{ const f = Facts.now; Facts.now = async function () { const r = await f.call(Facts); if (r) Party.soon(); return r; }; }
{ const f = Store.del; Store.del = function (st, k) { if (st === "chars" && (Live.on() || Live.get("linked", false))) { Party.forget(k); if (Party.id === k) { if (Party.line) Party.line.send({ k: "leave" }); Party.stop(); } } return f.call(Store, st, k); }; }
{ const f = moreSheet; moreSheet = () => (Live.on() ? f().replace("<h3>This app</h3>", () => "<h3>Live games</h3>" + Party.ways("pgo") + "<h3>This app</h3>") : f()); }
{ const f = Views.settings; Views.settings = () => (Live.on() ? '<section class="card pgm"><h3>Live games</h3><p>Share this character\'s numbers with your DM during a session, or run a game yourself.</p>' + Party.ways() + "</section>" : "") + f(); }
Pwa.hold = () => Party.busy();
document.addEventListener("click", (e) => { const b = e.target.closest("[data-pt]"); if (b) Promise.resolve(Party.act(b.dataset.pt)).catch(oops); });
document.addEventListener("visibilitychange", () => { Party.still(); Party.back(); }); addEventListener("focus", () => Party.back()); setInterval(() => { Party.still(); Party.tick(); }, 5000);
document.addEventListener("DOMContentLoaded", () => {
  const e = document.createElement("div"); e.id = "sess"; e.setAttribute("role", "status"); e.hidden = true; $("#vit").after(e); Party.look();
  if (Live.test) { const t = document.createElement("div"); t.className = "tcopy"; t.textContent = "Test copy"; document.body.append(t); }
  if (Live.lost) toast("The DM's side could not be opened. Check your internet, and that the app is up to date.");
});
