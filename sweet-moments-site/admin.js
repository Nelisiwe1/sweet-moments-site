/* Sweet Moments admin dashboard. Talks to Supabase directly (no server code). */
(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const BE = window.SWEET_MOMENTS_BACKEND || {};
  const BASE = (BE.supabaseUrl || "").replace(/\/+$/, "");
  const KEY = BE.supabaseKey || "";
  const configured = !!(BASE && KEY);

  const STATUSES = [
    ["new", "New"], ["confirmed", "Confirmed"], ["paid", "Paid"], ["ready", "Ready"], ["completed", "Completed"], ["cancelled", "Cancelled"]
  ];
  const STATUS_LABEL = Object.fromEntries(STATUSES);
  const ACTIVE = ["new", "confirmed", "paid", "ready"];

  /* ---------- Small storage helpers (never required to work) ---------- */
  const store = {
    get(k) { try { return JSON.parse(localStorage.getItem(k)); } catch (_) { return null; } },
    set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (_) {} },
    del(k) { try { localStorage.removeItem(k); } catch (_) {} }
  };
  const SKEY = "sm-admin-session", SEEN = "sm-admin-seen";

  /* ---------- Auth ---------- */
  let session = store.get(SKEY);
  async function authCall(path, body, token) {
    const headers = { "Content-Type": "application/json", apikey: KEY };
    if (token) headers.Authorization = "Bearer " + token;
    const r = await fetch(BASE + "/auth/v1/" + path, { method: "POST", headers, body: body ? JSON.stringify(body) : undefined });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) { const e = new Error(data.msg || data.error_description || data.message || "HTTP " + r.status); e.status = r.status; e.code = data.error_code; throw e; }
    return data;
  }
  function keep(data) {
    session = { access_token: data.access_token, refresh_token: data.refresh_token, expires_at: data.expires_at || Math.floor(Date.now() / 1000) + (data.expires_in || 3600), email: (data.user && data.user.email) || (session && session.email) };
    store.set(SKEY, session);
  }
  let refreshing = null;
  function refresh() {
    if (!refreshing) refreshing = authCall("token?grant_type=refresh_token", { refresh_token: session.refresh_token })
      .then(keep).finally(() => { refreshing = null; });
    return refreshing;
  }
  async function token() {
    if (!session) throw Object.assign(new Error("signed out"), { status: 401 });
    if (session.expires_at - 60 < Date.now() / 1000) await refresh();
    return session.access_token;
  }

  /* ---------- Data API ---------- */
  async function api(path, opts = {}, retried) {
    const t = await token();
    const r = await fetch(BASE + "/rest/v1/" + path, {
      method: opts.method || "GET",
      headers: Object.assign({ apikey: KEY, Authorization: "Bearer " + t, "Content-Type": "application/json" }, opts.headers || {}),
      body: opts.body ? JSON.stringify(opts.body) : undefined
    });
    if (r.status === 401 && !retried) { await refresh().catch(() => {}); return api(path, opts, true); }
    if (r.status === 204) return null;
    const data = await r.json().catch(() => null);
    if (!r.ok) { const e = new Error((data && data.message) || "HTTP " + r.status); e.status = r.status; throw e; }
    return data;
  }

  /* ---------- Formatting ---------- */
  const fmtDate = (d) => d ? new Date(d.length === 10 ? d + "T00:00" : d).toLocaleDateString("en-ZA", { weekday: "short", day: "numeric", month: "short" }) : "—";
  const fmtWhen = (d) => {
    const dt = new Date(d), mins = Math.round((Date.now() - dt) / 6e4);
    if (mins < 1) return "just now";
    if (mins < 60) return mins + " min ago";
    if (mins < 1440) return Math.round(mins / 60) + " h ago";
    return dt.toLocaleDateString("en-ZA", { day: "numeric", month: "short" }) + ", " + dt.toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" });
  };
  const money = (n) => "R" + Number(n).toLocaleString("en-ZA", { minimumFractionDigits: Number(n) % 1 ? 2 : 0, maximumFractionDigits: 2 });
  const today = () => { const d = new Date(); d.setHours(0, 0, 0, 0); return d; };
  const daysUntil = (d) => d ? Math.round((new Date(d + "T00:00") - today()) / 864e5) : null;
  const waNumber = (p) => { let d = String(p || "").replace(/\D/g, ""); if (d.length === 10 && d[0] === "0") d = "27" + d.slice(1); return d.length >= 9 ? d : ""; };
  const first = (n) => String(n || "").trim().split(/\s+/)[0] || "there";

  /* ---------- Screens ---------- */
  function showLogin(msg) {
    $("app").hidden = true; $("login-screen").hidden = false;
    $("setup-note").hidden = configured; $("login-form").hidden = !configured;
    if (msg) { $("l-err").textContent = msg; $("l-err").hidden = false; }
    document.title = "Sweet Moments Admin";
  }
  $("login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    $("l-err").hidden = true;
    const email = $("l-email").value.trim(), password = $("l-pass").value;
    if (!email || !password) { $("l-err").textContent = "Enter your email and password."; $("l-err").hidden = false; return; }
    $("l-submit").disabled = true; $("l-submit").textContent = "Signing in…";
    try {
      keep(await authCall("token?grant_type=password", { email, password }));
      $("l-pass").value = "";
      await start();
    } catch (x) {
      const m = x.code === "invalid_credentials" || x.status === 400 ? "That email and password don't match. Check them and try again."
        : x.code === "email_not_confirmed" ? "This email hasn't been confirmed yet. In Supabase, open Authentication → Users and confirm it."
        : "Couldn't reach the server. Check your connection and try again.";
      $("l-err").textContent = m; $("l-err").hidden = false;
    } finally { $("l-submit").disabled = false; $("l-submit").textContent = "Sign in"; }
  });
  $("signout").addEventListener("click", async () => {
    const t = session && session.access_token;
    session = null; store.del(SKEY); clearInterval(timer);
    if (t) authCall("logout?scope=local", null, t).catch(() => {});
    showLogin();
  });

  /* ---------- State ---------- */
  let orders = [], waitlist = [], timer = null;
  let seen = store.get(SEEN) || null; // ISO time of the newest order you had seen
  const filt = { q: "", kind: "", status: "active", sort: "new" };
  let openId = null;

  async function start() {
    try {
      const isAdmin = await api("rpc/is_admin", { method: "POST", body: {} });
      if (!isAdmin) { session = null; store.del(SKEY); return showLogin("You're signed in, but this account isn't on the admin list. Add your email to the admins table in Supabase (see the setup guide)."); }
    } catch (x) {
      if (x.status === 401 || x.status === 400) { session = null; store.del(SKEY); return showLogin("Your session expired. Please sign in again."); }
      return showLogin("Couldn't reach the server. Check your connection and try again.");
    }
    $("login-screen").hidden = true; $("app").hidden = false;
    await load();
    clearInterval(timer);
    timer = setInterval(() => { if (!document.hidden) load(true); }, 60000);
  }
  document.addEventListener("visibilitychange", () => { if (!document.hidden && session && !$("app").hidden) load(true); });

  async function load(quiet) {
    const btn = $("refresh"); btn.classList.add("spin");
    try {
      const [o, w] = await Promise.all([
        api("orders?select=*&order=created_at.desc&limit=1000"),
        api("waitlist?select=*&order=created_at.desc&limit=5000")
      ]);
      orders = o || []; waitlist = w || [];
      $("banner").hidden = true;
      $("updated").textContent = "Updated " + new Date().toLocaleTimeString("en-ZA", { hour: "2-digit", minute: "2-digit" });
      if (seen === null && orders[0]) { seen = orders[0].created_at; store.set(SEEN, seen); }
      render();
    } catch (x) {
      if (x.status === 401) { session = null; store.del(SKEY); return showLogin("Your session expired. Please sign in again."); }
      if (!quiet || $("banner").hidden) { $("banner").textContent = "Couldn't load the latest orders. Showing what was loaded last. It will retry automatically."; $("banner").hidden = false; }
    } finally { btn.classList.remove("spin"); }
  }
  $("refresh").addEventListener("click", () => load());

  /* ---------- Render: orders ---------- */
  function counts() {
    const c = { all: orders.length, active: 0 };
    STATUSES.forEach(([s]) => (c[s] = 0));
    orders.forEach((o) => { c[o.status]++; if (ACTIVE.includes(o.status)) c.active++; });
    return c;
  }
  function render() {
    const c = counts();
    const week = orders.filter((o) => ACTIVE.includes(o.status) && o.status !== "new" && o.date_needed && daysUntil(o.date_needed) >= 0 && daysUntil(o.date_needed) <= 7).length;
    const openEnq = orders.filter((o) => o.kind === "enquiry" && ACTIVE.includes(o.status)).length;
    $("stats").innerHTML =
      '<button class="stat' + (c.new ? " hot" : "") + '" type="button" data-go="new"><b>' + c.new + "</b><span>New, waiting for your reply</span></button>" +
      '<button class="stat" type="button" data-go="week"><b>' + week + "</b><span>Due in the next 7 days</span></button>" +
      '<button class="stat" type="button" data-go="active"><b>' + (c.confirmed + c.paid + c.ready) + "</b><span>Confirmed and in progress</span></button>" +
      '<button class="stat" type="button" data-go="enq"><b>' + openEnq + "</b><span>Open enquiries</span></button>";
    $("count-new").textContent = c.new; $("count-new").hidden = !c.new;
    document.title = (c.new ? "(" + c.new + ") " : "") + "Sweet Moments Admin";

    $("f-status").innerHTML = [["active", "Active"]].concat(STATUSES, [["all", "All"]]).map(([s, l]) =>
      '<button class="chip" type="button" data-s="' + s + '" aria-pressed="' + (filt.status === s) + '">' + esc(l) + " <small>" + (c[s] ?? 0) + "</small></button>").join("");

    const q = filt.q.toLowerCase();
    let list = orders.filter((o) =>
      (filt.status === "all" || (filt.status === "active" ? ACTIVE.includes(o.status) : o.status === filt.status)) &&
      (!filt.kind || o.kind === filt.kind) &&
      (!q || [o.reference, o.name, o.phone, o.email, o.notes].join(" ").toLowerCase().includes(q)));
    if (filt.sort === "due") list = list.slice().sort((a, b) => (a.date_needed || "9999") < (b.date_needed || "9999") ? -1 : (a.date_needed || "9999") > (b.date_needed || "9999") ? 1 : 0);

    if (!orders.length) {
      $("o-list").innerHTML = '<div class="o-empty"><b>No orders yet</b><p>Pre-orders and enquiries from your website will appear here as they come in.</p></div>';
      return;
    }
    if (!list.length) {
      $("o-list").innerHTML = '<div class="o-empty"><b>Nothing matches</b><p>Try a different search or status filter.</p></div>';
      return;
    }
    $("o-list").innerHTML = list.map((o) => {
      const dd = daysUntil(o.date_needed);
      const dueCls = o.date_needed && ACTIVE.includes(o.status) ? (dd < 0 ? " late" : dd <= 2 ? " soon" : "") : "";
      const dueTxt = o.date_needed ? (dd === 0 ? "Today" : dd === 1 ? "Tomorrow" : fmtDate(o.date_needed)) : "No date";
      const itemsTxt = (o.items || []).length ? (o.items || []).map((i) => (i.qty > 1 ? i.qty + "× " : "") + i.name).join(", ") : (o.notes || "");
      const unseen = seen && o.created_at > seen ? " unseen" : "";
      return '<button class="o-row' + unseen + '" type="button" data-id="' + esc(o.id) + '">' +
        '<span class="o-ref">' + esc(o.reference) + "<small>" + esc(fmtWhen(o.created_at)) + "</small></span>" +
        '<span class="o-who"><b>' + esc(o.name) + "</b><small>" + esc(itemsTxt) + "</small></span>" +
        '<span class="o-kind">' + (o.kind === "preorder" ? "Pre-order" : "Enquiry") + "</span>" +
        '<span class="o-due' + dueCls + '">' + (o.date_needed ? "Needed " : "") + esc(dueTxt) + "</span>" +
        '<span class="pill ' + esc(o.status) + '">' + esc(STATUS_LABEL[o.status] || o.status) + "</span></button>";
    }).join("");
  }
  $("stats").addEventListener("click", (e) => {
    const b = e.target.closest("[data-go]"); if (!b) return;
    const g = b.dataset.go;
    filt.kind = g === "enq" ? "enquiry" : ""; $("f-kind").value = filt.kind;
    filt.status = g === "new" ? "new" : "active";
    filt.sort = g === "week" ? "due" : "new"; $("f-sort").value = filt.sort;
    render();
  });
  $("f-status").addEventListener("click", (e) => { const b = e.target.closest("[data-s]"); if (!b) return; filt.status = b.dataset.s; render(); });
  $("f-search").addEventListener("input", (e) => { filt.q = e.target.value.trim(); render(); });
  $("f-kind").addEventListener("change", (e) => { filt.kind = e.target.value; render(); });
  $("f-sort").addEventListener("change", (e) => { filt.sort = e.target.value; render(); });
  $("o-list").addEventListener("click", (e) => { const b = e.target.closest("[data-id]"); if (b) openOrder(b.dataset.id); });

  /* ---------- Order detail ---------- */
  function replyText(o) {
    const kind = o.kind === "preorder" ? "pre-order" : "question";
    const total = o.quoted_total != null ? " The total is " + money(o.quoted_total) + "." : "";
    const when = o.date_needed ? " for " + fmtDate(o.date_needed) : "";
    switch (o.status) {
      case "confirmed": return "Hi " + first(o.name) + ", your Sweet Moments order " + o.reference + " is confirmed" + when + "!" + total + " I'll send payment details shortly. Thank you!";
      case "paid": return "Hi " + first(o.name) + ", thank you! We've received your payment for order " + o.reference + ". We'll be in touch when it's ready.";
      case "ready": return "Hi " + first(o.name) + ", your Sweet Moments order " + o.reference + " is ready" + (o.fulfilment === "Delivery" ? " and on its way!" : " for collection!");
      case "cancelled": return "Hi " + first(o.name) + ", about your Sweet Moments " + kind + " " + o.reference + ": ";
      default: return "Hi " + first(o.name) + ", thank you for your Sweet Moments " + kind + " (" + o.reference + ")! ";
    }
  }
  function openOrder(id) {
    const o = orders.find((x) => x.id === id); if (!o) return;
    openId = id;
    $("od-ref").textContent = o.reference;
    $("od-meta").textContent = (o.kind === "preorder" ? "Pre-order" : "Enquiry") + " · received " + new Date(o.created_at).toLocaleString("en-ZA", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
    const wa = waNumber(o.phone);
    const items = (o.items || []);
    $("od-body").innerHTML =
      '<form class="od-manage" id="od-form">' +
        '<div class="row2">' +
          '<div class="field"><label for="od-status">Status</label><select id="od-status">' + STATUSES.map(([s, l]) => '<option value="' + s + '"' + (o.status === s ? " selected" : "") + ">" + l + "</option>").join("") + "</select></div>" +
          '<div class="field"><label for="od-total">Quoted total</label><div class="money"><span>R</span><input id="od-total" type="number" min="0" step="0.01" inputmode="decimal" value="' + (o.quoted_total ?? "") + '"></div></div>' +
        "</div>" +
        '<div class="field"><label for="od-anotes">Private notes <span class="hint">(only you see these)</span></label><textarea id="od-anotes" rows="3" placeholder="e.g. Deposit received 10 Nov, pink and gold theme">' + esc(o.admin_notes || "") + "</textarea></div>" +
        '<div class="od-buttons"><button class="btn btn-primary btn-sm" type="submit" id="od-save">Save changes</button><span class="saved" id="od-saved" hidden>Saved</span><span class="err" id="od-err" role="alert" hidden></span></div>' +
      "</form>" +
      '<div class="od-sec"><h4>Reply</h4><div class="od-buttons">' +
        (wa ? '<a class="btn btn-wa btn-sm" id="od-wa" target="_blank" rel="noopener" href="https://wa.me/' + wa + "?text=" + encodeURIComponent(replyText(o)) + '"><svg aria-hidden="true"><use href="#i-wa"/></svg>WhatsApp ' + esc(first(o.name)) + "</a>" : "") +
        (o.email ? '<a class="btn btn-ghost btn-sm" href="mailto:' + esc(o.email) + "?subject=" + encodeURIComponent("Your Sweet Moments order " + o.reference) + "&body=" + encodeURIComponent(replyText(o)) + '">Email</a>' : "") +
        '<button class="btn btn-ghost btn-sm" type="button" id="od-copy">Copy order details</button>' +
      "</div></div>" +
      '<div class="od-sec"><h4>Customer</h4><dl class="od-card kv">' +
        "<dt>Name</dt><dd>" + esc(o.name) + "</dd>" +
        (o.phone ? "<dt>Phone</dt><dd>" + esc(o.phone) + "</dd>" : "") +
        (o.email ? "<dt>Email</dt><dd>" + esc(o.email) + "</dd>" : "") +
      "</dl></div>" +
      '<div class="od-sec"><h4>' + (o.kind === "preorder" ? "Pre-order" : "Request") + '</h4><div class="od-card">' +
        '<dl class="kv"><dt>Needed</dt><dd>' + (o.date_needed ? esc(fmtDate(o.date_needed)) : "Not given") + "</dd>" +
        "<dt>How</dt><dd>" + esc(o.fulfilment || "—") + (o.address ? "<br>" + esc(o.address) : "") + "</dd></dl>" +
        (items.length ? '<ul class="od-items">' + items.map((i) => '<li><span class="q">' + esc(i.qty || 1) + "</span><div><b>" + esc(i.name) + "</b>" + (i.detail ? "<small>" + esc(i.detail) + "</small>" : "") + "</div></li>").join("") + "</ul>" : "") +
        (o.notes ? '<div><b style="font-size:.85rem">Customer notes</b><p class="od-notes">' + esc(o.notes) + "</p></div>" : "") +
      "</div></div>" +
      '<div class="od-buttons"><button class="btn btn-danger btn-sm" type="button" id="od-del">Delete order</button><span class="small" id="od-del-hint" hidden>Tap again to delete for good.</span></div>';

    $("od-form").addEventListener("submit", (e) => { e.preventDefault(); saveOrder(o); });
    ["od-status", "od-total", "od-anotes"].forEach((i) => $(i).addEventListener("input", () => { $("od-saved").hidden = true; }));
    $("od-copy").addEventListener("click", () => copy(orderSummary(o), "Order details copied"));
    let armed = false;
    $("od-del").addEventListener("click", async () => {
      if (!armed) { armed = true; $("od-del").classList.add("armed"); $("od-del").textContent = "Yes, delete " + o.reference; $("od-del-hint").hidden = false; return; }
      try { await api("orders?id=eq." + encodeURIComponent(o.id), { method: "DELETE" }); orders = orders.filter((x) => x.id !== o.id); closeOrder(); render(); toast("Order " + o.reference + " deleted"); }
      catch (_) { toast("Couldn't delete. Try again."); }
    });
    setDrawer(true);
  }
  async function saveOrder(o) {
    const totalRaw = $("od-total").value.trim();
    const total = totalRaw === "" ? null : Number(totalRaw);
    if (total !== null && (isNaN(total) || total < 0)) { $("od-err").textContent = "Enter the total as a number, e.g. 450"; $("od-err").hidden = false; return; }
    $("od-err").hidden = true; $("od-save").disabled = true;
    try {
      const rows = await api("orders?id=eq." + encodeURIComponent(o.id), {
        method: "PATCH", headers: { Prefer: "return=representation" },
        body: { status: $("od-status").value, quoted_total: total, admin_notes: $("od-anotes").value.trim() || null }
      });
      const upd = rows && rows[0];
      if (!upd) throw new Error("not saved");
      Object.assign(o, upd);
      render();
      $("od-saved").hidden = false;
      const wa = $("od-wa"); if (wa) wa.href = "https://wa.me/" + waNumber(o.phone) + "?text=" + encodeURIComponent(replyText(o));
    } catch (_) { $("od-err").textContent = "Couldn't save. Check your connection and try again."; $("od-err").hidden = false; }
    finally { $("od-save").disabled = false; }
  }
  function orderSummary(o) {
    return [o.reference + " · " + (o.kind === "preorder" ? "Pre-order" : "Enquiry") + " · " + (STATUS_LABEL[o.status] || o.status),
      o.name + (o.phone ? " · " + o.phone : "") + (o.email ? " · " + o.email : ""),
      "Needed: " + (o.date_needed ? fmtDate(o.date_needed) : "not given") + " · " + (o.fulfilment || "") + (o.address ? " to " + o.address : ""),
      ...(o.items || []).map((i) => "- " + (i.qty || 1) + " × " + i.name + (i.detail ? " (" + i.detail + ")" : "")),
      o.notes ? "Notes: " + o.notes : "", o.quoted_total != null ? "Quoted: " + money(o.quoted_total) : ""].filter(Boolean).join("\n");
  }

  /* ---------- Drawer, toast, copy ---------- */
  function setDrawer(on) {
    $("od").classList.toggle("on", on); $("scrim").classList.toggle("on", on); $("od").setAttribute("aria-hidden", !on);
    document.body.classList.toggle("lock", on);
    if (on) $("od-close").focus();
  }
  function closeOrder() { openId = null; setDrawer(false); markSeen(); }
  function markSeen() { if (orders[0] && (!seen || orders[0].created_at > seen)) { seen = orders[0].created_at; store.set(SEEN, seen); render(); } }
  $("od-close").addEventListener("click", closeOrder);
  $("scrim").addEventListener("click", closeOrder);
  addEventListener("keydown", (e) => { if (e.key === "Escape" && openId) closeOrder(); });
  let tt;
  function toast(m) { $("toast-msg").textContent = m; $("toast").classList.add("on"); clearTimeout(tt); tt = setTimeout(() => $("toast").classList.remove("on"), 2600); }
  function copy(text, msg) {
    const done = () => toast(msg);
    if (navigator.clipboard && navigator.clipboard.writeText) navigator.clipboard.writeText(text).then(done, () => fallbackCopy(text, done)); else fallbackCopy(text, done);
  }
  function fallbackCopy(text, done) {
    const t = document.createElement("textarea"); t.value = text; t.style.position = "fixed"; t.style.opacity = "0"; document.body.appendChild(t); t.select();
    try { document.execCommand("copy"); done(); } catch (_) { toast("Select and copy the text manually."); } t.remove();
  }

  /* ---------- Tabs & waitlist ---------- */
  function setTab(which) {
    $("tab-orders").setAttribute("aria-selected", which === "orders");
    $("tab-waitlist").setAttribute("aria-selected", which === "waitlist");
    $("view-orders").hidden = which !== "orders"; $("view-waitlist").hidden = which !== "waitlist";
    if (which === "waitlist") renderWaitlist();
  }
  $("tab-orders").addEventListener("click", () => setTab("orders"));
  $("tab-waitlist").addEventListener("click", () => setTab("waitlist"));
  function renderWaitlist() {
    $("wl-total").textContent = waitlist.length;
    $("wl-list").innerHTML = waitlist.length ? waitlist.map((w) =>
      '<div class="wl-row"><b>' + esc(w.contact) + "</b><small>" + esc(new Date(w.created_at).toLocaleDateString("en-ZA", { day: "numeric", month: "short", year: "numeric" })) +
      '</small><button class="btn btn-ghost btn-sm" type="button" data-wdel="' + esc(w.id) + '">Remove</button></div>').join("")
      : '<div class="wl-empty"><b>No one yet</b><p>People who tap "Notify me" on your website appear here.</p></div>';
  }
  $("wl-list").addEventListener("click", async (e) => {
    const b = e.target.closest("[data-wdel]"); if (!b) return;
    if (!b.classList.contains("armed")) { b.classList.add("armed", "btn-danger"); b.textContent = "Tap to confirm"; return; }
    try { await api("waitlist?id=eq." + encodeURIComponent(b.dataset.wdel), { method: "DELETE" }); waitlist = waitlist.filter((w) => w.id !== b.dataset.wdel); renderWaitlist(); toast("Removed from waitlist"); }
    catch (_) { toast("Couldn't remove. Try again."); }
  });
  $("wl-copy").addEventListener("click", () => copy(waitlist.map((w) => w.contact).join("\n"), waitlist.length + " contacts copied"));
  $("wl-csv").addEventListener("click", () => {
    const csv = "contact,joined\n" + waitlist.map((w) => '"' + String(w.contact).replace(/"/g, '""') + '",' + w.created_at.slice(0, 10)).join("\n");
    const a = document.createElement("a");
    a.href = URL.createObjectURL(new Blob([csv], { type: "text/csv" }));
    a.download = "sweet-moments-waitlist-" + new Date().toISOString().slice(0, 10) + ".csv";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
  });

  /* ---------- Boot ---------- */
  if (configured && session && session.refresh_token) start(); else showLogin();
})();
