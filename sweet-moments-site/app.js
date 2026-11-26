/* =====================================================================
   SWEET MOMENTS — EDIT YOUR DETAILS HERE
   Change the values in CONFIG, MENU and GIFTS below, save, and re-upload
   the folder to Netlify. Leave a value as "" or null to hide it.
   ===================================================================== */
const CONFIG = {
  // Launch date and time, e.g. "2026-12-01T09:00". Leave null to show "Launching soon".
  launchDate: null,
  // WhatsApp number in international format without + or spaces, e.g. "27721234567".
  // When filled in, customers also get a "Send on WhatsApp" button.
  whatsapp: "",
  email: "",            // e.g. "hello@sweetmoments.co.za"
  instagram: "",        // handle without @, e.g. "sweetmoments.za"
  facebook: "",         // page name from the link, e.g. "sweetmomentsza"
  area: "",             // e.g. "Based in Johannesburg South · Delivery in selected areas"
  minNoticeDays: 2      // earliest date customers can pick on the order form
};

// Treats menu. price: a number in rands (e.g. 350) or null for "Price on enquiry".
const MENU = [
  { id: "rose-cake", cat: "Cakes", name: "Rose Garden Celebration Cake", img: "images/cake.jpg",
    desc: "Soft sponge crowned with piped buttercream roses, fresh strawberries and a satin ribbon.",
    price: null, priceNote: "from",
    options: { Size: ["Small (serves 8–10)", "Medium (serves 12–16)", "Large (serves 20–24)"], Flavour: ["Vanilla", "Strawberry", "Chocolate", "Red velvet"] } },
  { id: "muffins", cat: "Muffins", name: "Chocolate Chip Muffins", img: "images/muffins.jpg",
    desc: "Golden, generously domed muffins packed with chocolate chips, baked in pink cases.",
    price: null, priceNote: "",
    options: { Box: ["Box of 6", "Box of 12"], Flavour: ["Chocolate chip", "Blueberry", "Double chocolate"] } },
  { id: "scones", cat: "Scones", name: "Cranberry Scones", img: "images/scones.jpg",
    desc: "Tall, buttery scones dotted with cranberries and dusted with icing sugar.",
    price: null, priceNote: "",
    options: { Box: ["Box of 6", "Box of 12"], Flavour: ["Cranberry", "Plain", "Cheese"] } },
  { id: "biscuits", cat: "Biscuits", name: "Ribbon Biscuit Stack", img: "images/biscuits.jpg",
    desc: "Crisp butter biscuits tied with ribbon, with pretty iced-heart biscuits to finish.",
    price: null, priceNote: "",
    options: { Pack: ["Stack of 6", "Stack of 12"], Style: ["Butter biscuits", "Iced hearts", "A mix of both"] } }
];

// Ready-made gift bags.
const GIFTS = [
  { id: "g-birthday", icon: "i-gift", name: "Birthday Bliss", price: null, items: ["2 chocolate chip muffins", "Iced heart biscuits", "Birthday gift tag", "Pink gift bag with tissue"] },
  { id: "g-selfcare", icon: "i-spa", name: "Self-Care Sweetness", price: null, items: ["2 cranberry scones", "Scented candle", "Bath salts", "Keepsake gift box"] },
  { id: "g-wedding", icon: "i-rings", name: "Wedding Favours", price: null, items: ["Mini biscuit stack", "Ribbon in your colours", "Names & date on the tag", "Priced per favour"] },
  { id: "g-thanks", icon: "i-hands", name: "Thank You Treat", price: null, items: ["Ribbon biscuit stack", "2 muffins", "Handwritten thank-you card", "Pink gift bag"] }
];

// Gift builder choices.
const BUILDER = {
  occasions: ["Birthday", "Self-care", "Wedding", "Thank you", "Baby shower", "Just because"],
  packs: [
    { id: "petite", name: "Petite gift bag", note: "A sweet little hello", img: "images/bag.jpg", max: 2 },
    { id: "classic", name: "Classic gift bag", note: "Our favourite size", img: "images/bag.jpg", max: 4 },
    { id: "box", name: "Keepsake gift box", note: "Satin ribbon finish", img: "images/box.jpg", max: 6 }
  ],
  fillers: ["Chocolate chip muffins (2)", "Cranberry scones (2)", "Ribbon biscuit stack", "Iced heart biscuits", "Mini celebration cake", "Fresh pink rose", "Scented candle", "Bath salts", "Handwritten card"]
};
/* ======================= END OF EDITABLE SECTION ======================= */

(function () {
  "use strict";
  const $ = (id) => document.getElementById(id);
  const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const money = (n) => "R" + Number(n).toLocaleString("en-ZA", { minimumFractionDigits: 0 });
  const isPreview = location.protocol === "file:" || /claude|claudeusercontent|localhost|127\.0\.0\.1/.test(location.hostname);
  if (isPreview) $("preview-note").hidden = false;

  /* ---------- Storage (order basket) ---------- */
  const KEY = "sweetmoments-order-v1";
  let order = [];
  try { order = JSON.parse(localStorage.getItem(KEY) || "[]"); if (!Array.isArray(order)) order = []; } catch (_) { order = []; }
  function save() { try { localStorage.setItem(KEY, JSON.stringify(order)); } catch (_) {} }

  /* ---------- Header, mobile nav ---------- */
  const header = $("site-header");
  addEventListener("scroll", () => header.classList.toggle("scrolled", scrollY > 8), { passive: true });
  const mnav = $("mobile-nav"), mbtn = $("menu-btn");
  function setMenu(on) { mnav.classList.toggle("on", on); mbtn.setAttribute("aria-expanded", on); mbtn.innerHTML = '<svg aria-hidden="true"><use href="#' + (on ? "i-close" : "i-menu") + '"/></svg>'; }
  mbtn.addEventListener("click", () => setMenu(!mnav.classList.contains("on")));
  mnav.addEventListener("click", (e) => { if (e.target.tagName === "A") setMenu(false); });

  /* ---------- Countdown ---------- */
  const cd = $("countdown");
  function tick() {
    if (!CONFIG.launchDate) { cd.innerHTML = '<span class="cd-note">Launching soon. Pre-order enquiries are open now.</span>'; return; }
    const diff = new Date(CONFIG.launchDate) - new Date();
    if (isNaN(diff)) { cd.innerHTML = ""; return; }
    if (diff <= 0) {
      $("hero-eyebrow").textContent = "Now open";
      $("hero-title").innerHTML = "We're <span>open!</span>";
      cd.innerHTML = '<span class="cd-note">Orders are open. Treat yourself, or someone you love.</span>';
      return;
    }
    const d = Math.floor(diff / 864e5), h = Math.floor(diff / 36e5) % 24, m = Math.floor(diff / 6e4) % 60, s = Math.floor(diff / 1e3) % 60;
    cd.innerHTML = [[d, "days"], [h, "hours"], [m, "mins"], [s, "secs"]].map(([v, l]) => '<div class="cd-unit"><b>' + String(v).padStart(2, "0") + "</b><span>" + l + "</span></div>").join("");
    setTimeout(tick, 1000);
  }
  tick();

  /* ---------- Menu ---------- */
  const cats = ["All"].concat([...new Set(MENU.map((p) => p.cat))]);
  let activeCat = "All";
  $("tabs").innerHTML = cats.map((c) => '<button class="tab" role="tab" type="button" aria-selected="' + (c === "All") + '" data-cat="' + esc(c) + '">' + esc(c) + "</button>").join("");
  $("tabs").addEventListener("click", (e) => {
    const b = e.target.closest(".tab"); if (!b) return;
    activeCat = b.dataset.cat;
    $("tabs").querySelectorAll(".tab").forEach((t) => t.setAttribute("aria-selected", t === b));
    renderMenu();
  });
  function priceHtml(p) { return p.price ? (p.priceNote ? "<small>" + esc(p.priceNote) + " </small>" : "") + money(p.price) : "<small>Price on enquiry</small>"; }
  function renderMenu() {
    $("menu-grid").innerHTML = MENU.filter((p) => activeCat === "All" || p.cat === activeCat).map((p) =>
      '<article class="product" data-id="' + esc(p.id) + '">' +
        '<div class="ph"><img src="' + esc(p.img) + '" alt="' + esc(p.name) + '" loading="lazy"></div>' +
        '<div class="body"><span class="cat">' + esc(p.cat) + "</span><h3>" + esc(p.name) + "</h3><p>" + esc(p.desc) + "</p>" +
        Object.entries(p.options || {}).map(([k, vals], i) =>
          '<div class="opt"><label for="opt-' + esc(p.id) + "-" + i + '">' + esc(k) + '</label><select id="opt-' + esc(p.id) + "-" + i + '" data-opt="' + esc(k) + '">' +
          vals.map((v) => "<option>" + esc(v) + "</option>").join("") + "</select></div>").join("") +
        '<div class="foot"><span class="price">' + priceHtml(p) + '</span><button class="btn btn-primary btn-sm" type="button" data-add="' + esc(p.id) + '">Add to order</button></div>' +
      "</div></article>").join("");
  }
  renderMenu();
  $("menu-grid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-add]"); if (!b) return;
    const p = MENU.find((x) => x.id === b.dataset.add);
    const card = b.closest(".product");
    const opts = [...card.querySelectorAll("select")].map((s) => s.dataset.opt + ": " + s.value);
    addItem({ key: p.id + "|" + opts.join("|"), name: p.name, detail: opts.join(" · "), img: p.img, price: p.price || null });
  });

  /* ---------- Ready-made gifts ---------- */
  $("ready-grid").innerHTML = GIFTS.map((g) =>
    '<article class="ready"><div class="ic"><svg aria-hidden="true"><use href="#' + esc(g.icon) + '"/></svg></div><h3>' + esc(g.name) + "</h3><ul>" +
    g.items.map((i) => "<li>" + esc(i) + "</li>").join("") + '</ul><span class="price">' + (g.price ? money(g.price) : "<small>Price on enquiry</small>") +
    '</span><button class="btn btn-ghost btn-sm" type="button" data-gift="' + esc(g.id) + '">Add to order</button></article>').join("");
  $("ready-grid").addEventListener("click", (e) => {
    const b = e.target.closest("[data-gift]"); if (!b) return;
    const g = GIFTS.find((x) => x.id === b.dataset.gift);
    addItem({ key: g.id, name: g.name + " gift bag", detail: g.items.join(", "), img: null, icon: g.icon, price: g.price || null });
  });

  /* ---------- Gift builder ---------- */
  $("b-occasion").innerHTML = BUILDER.occasions.map((o, i) => '<label class="choice"><input type="radio" name="b-occ" id="b-occ-' + i + '" value="' + esc(o) + '"' + (i === 0 ? " checked" : "") + "><span>" + esc(o) + "</span></label>").join("");
  $("b-pack").innerHTML = BUILDER.packs.map((p, i) => '<label class="pack"><input type="radio" name="b-pack" id="b-pack-' + i + '" value="' + esc(p.id) + '"' + (i === 1 ? " checked" : "") + '><div class="card"><img src="' + esc(p.img) + '" alt="" loading="lazy"><div><b>' + esc(p.name) + "</b><small>" + esc(p.note) + " · up to " + p.max + " items</small></div></div></label>").join("");
  $("b-fill").innerHTML = BUILDER.fillers.map((f, i) => '<label class="fill"><input type="checkbox" id="b-fill-' + i + '" value="' + esc(f) + '">' + esc(f) + "</label>").join("");
  const bState = () => {
    const pack = BUILDER.packs.find((p) => p.id === (document.querySelector('input[name="b-pack"]:checked') || {}).value) || BUILDER.packs[1];
    return {
      occasion: (document.querySelector('input[name="b-occ"]:checked') || {}).value || "",
      pack,
      fill: [...document.querySelectorAll("#b-fill input:checked")].map((x) => x.value),
      to: $("b-to").value.trim(), from: $("b-from").value.trim(), msg: $("b-msg").value.trim()
    };
  };
  function renderBuilder(changed) {
    const s = bState();
    if (changed && changed.closest && changed.closest("#b-fill") && s.fill.length > s.pack.max) { changed.checked = false; s.fill.pop(); flash("b-err", "The " + s.pack.name.toLowerCase() + " holds up to " + s.pack.max + " items. Choose a bigger one to add more."); }
    else if (changed) $("b-err").hidden = true;
    $("b-count").textContent = "(" + s.fill.length + " of " + s.pack.max + ")";
    $("t-to").textContent = s.to ? "For " + s.to : "For you";
    $("t-msg").textContent = s.msg || (s.occasion === "Birthday" ? "Happy birthday!" : s.occasion === "Thank you" ? "Thank you, sincerely" : "A little something sweet");
    $("t-from").textContent = "♥ " + (s.from ? "Love, " + s.from : "Sweet Moments");
    $("b-msg-left").textContent = "(" + (80 - s.msg.length) + " characters left)";
    $("b-summary").innerHTML =
      "<div><dt>Occasion</dt><dd>" + esc(s.occasion) + "</dd></div>" +
      "<div><dt>Packaging</dt><dd>" + esc(s.pack.name) + "</dd></div>" +
      "<div><dt>Inside</dt><dd>" + (s.fill.length ? esc(s.fill.join(", ")) : "Nothing yet") + "</dd></div>";
  }
  $("builder").addEventListener("input", (e) => renderBuilder(e.target));
  $("builder").addEventListener("change", (e) => renderBuilder(e.target));
  renderBuilder();
  $("b-add").addEventListener("click", () => {
    const s = bState();
    if (!s.fill.length) { flash("b-err", "Pick at least one thing to go inside your gift."); return; }
    const tag = [s.to && "To: " + s.to, s.msg && "“" + s.msg + "”", s.from && "From: " + s.from].filter(Boolean).join(" · ");
    addItem({ key: "custom-" + Date.now(), name: "Custom " + s.occasion.toLowerCase() + " gift (" + s.pack.name.toLowerCase() + ")", detail: s.fill.join(", ") + (tag ? " | Tag: " + tag : ""), img: s.pack.img, price: null });
    document.querySelectorAll("#b-fill input").forEach((x) => (x.checked = false));
    $("b-to").value = $("b-from").value = $("b-msg").value = "";
    renderBuilder();
  });
  function flash(id, msg) { const el = $(id); el.textContent = msg; el.hidden = false; }

  /* ---------- Order basket ---------- */
  function addItem(item) {
    const found = order.find((x) => x.key === item.key);
    if (found) found.qty += 1; else order.push(Object.assign({ qty: 1 }, item));
    save(); renderOrder();
    toast("Added to your order");
    const b = $("badge"); b.classList.remove("pop"); void b.offsetWidth; b.classList.add("pop");
  }
  function itemHtml(it, i) {
    const pic = it.img ? '<img src="' + esc(it.img) + '" alt="">' : '<span class="noimg"><svg aria-hidden="true"><use href="#' + esc(it.icon || "i-gift") + '"/></svg></span>';
    return '<li class="oi">' + pic + "<div><b>" + esc(it.name) + "</b><small>" + esc(it.detail) + "</small></div>" +
      '<div class="qty"><button type="button" data-dec="' + i + '" aria-label="One less ' + esc(it.name) + '">−</button><span>' + it.qty + '</span><button type="button" data-inc="' + i + '" aria-label="One more ' + esc(it.name) + '">+</button></div></li>';
  }
  function renderOrder() {
    const count = order.reduce((a, b) => a + b.qty, 0);
    const badge = $("badge"); badge.textContent = count; badge.hidden = count === 0;
    $("basket-btn").setAttribute("aria-label", "Open my order (" + count + " item" + (count === 1 ? "" : "s") + ")");
    const total = order.every((x) => x.price) && order.length ? order.reduce((a, b) => a + b.price * b.qty, 0) : null;
    const list = order.length
      ? '<ul class="order-items">' + order.map(itemHtml).join("") + "</ul>" + (total ? '<p class="small" style="margin-top:14px">Estimated total: <b>' + money(total) + "</b> (final price confirmed by us)</p>" : '<p class="small" style="margin-top:14px">We’ll confirm the final price when we reply.</p>')
      : '<div class="empty"><p>Your order is empty. Add treats from the menu or build a gift bag.</p><a class="btn btn-ghost btn-sm" href="#menu">Browse the treats</a></div>';
    $("order-list").innerHTML = list;
    $("drawer-list").innerHTML = list;
    $("drawer-go").hidden = !order.length;
    $("o-items").value = order.map((x) => x.qty + " × " + x.name + (x.detail ? " — " + x.detail : "")).join("\n");
    updateWa();
  }
  function onQty(e) {
    const inc = e.target.closest("[data-inc]"), dec = e.target.closest("[data-dec]");
    if (inc) order[+inc.dataset.inc].qty++;
    else if (dec) { const i = +dec.dataset.dec; order[i].qty--; if (order[i].qty <= 0) order.splice(i, 1); }
    else return;
    save(); renderOrder();
  }
  $("order-list").addEventListener("click", onQty);
  $("drawer-list").addEventListener("click", onQty);

  /* ---------- Drawer & toast ---------- */
  const drawer = $("drawer"), scrim = $("scrim");
  function setDrawer(on) { drawer.classList.toggle("on", on); scrim.classList.toggle("on", on); drawer.setAttribute("aria-hidden", !on); document.body.classList.toggle("lock", on); if (on) $("drawer-close").focus(); }
  $("basket-btn").addEventListener("click", () => setDrawer(true));
  $("drawer-close").addEventListener("click", () => setDrawer(false));
  $("drawer-keep").addEventListener("click", () => setDrawer(false));
  $("drawer-go").addEventListener("click", () => setDrawer(false));
  scrim.addEventListener("click", () => { setDrawer(false); setMenu(false); });
  addEventListener("keydown", (e) => { if (e.key === "Escape") { setDrawer(false); setMenu(false); } });
  let tt;
  function toast(msg) { $("toast-msg").textContent = msg; $("toast").classList.add("on"); clearTimeout(tt); tt = setTimeout(() => $("toast").classList.remove("on"), 3200); }
  $("toast-view").addEventListener("click", () => { $("toast").classList.remove("on"); setDrawer(true); });

  /* ---------- Order form ---------- */
  const dateIn = $("o-date");
  const minD = new Date(Date.now() + (CONFIG.minNoticeDays || 0) * 864e5);
  dateIn.min = minD.getFullYear() + "-" + String(minD.getMonth() + 1).padStart(2, "0") + "-" + String(minD.getDate()).padStart(2, "0");
  document.querySelectorAll('input[name="fulfilment"]').forEach((r) => r.addEventListener("change", () => { $("o-address-wrap").hidden = !$("o-deliver").checked; updateWa(); }));
  ["o-name", "o-date", "o-address", "o-notes"].forEach((id) => $(id).addEventListener("input", updateWa));

  const isPre = () => $("o-kind-pre").checked;
  function syncKind() {
    const pre = isPre();
    $("o-date-hint").hidden = pre;
    $("o-notes-label").innerHTML = pre ? 'Notes, allergies or special requests <span class="hint">(optional)</span>' : "Your question or request";
    $("o-notes").placeholder = pre ? "Colours, theme, cake message, dietary needs…" : "e.g. Can you make 40 wedding favour bags in sage green for 12 December?";
    $("o-submit-text").textContent = pre ? "Send my pre-order" : "Send my question";
    updateWa();
  }
  document.querySelectorAll('input[name="order-type"]').forEach((r) => r.addEventListener("change", syncKind));

  function orderText() {
    const f = $("o-deliver").checked ? "Delivery to " + ($("o-address").value.trim() || "(address to follow)") : "Collection";
    return "Hi Sweet Moments! " + (isPre() ? "I'd like to place a pre-order." : "I have a question.") + "\n\n" + ($("o-items").value || "") +
      "\n\nName: " + ($("o-name").value.trim() || "-") + "\nDate needed: " + ($("o-date").value || "-") + "\n" + f +
      ($("o-notes").value.trim() ? "\nNotes: " + $("o-notes").value.trim() : "");
  }
  function updateWa() {
    const wa = $("o-wa");
    if (!CONFIG.whatsapp) { wa.hidden = true; return; }
    wa.hidden = false; wa.href = "https://wa.me/" + CONFIG.whatsapp.replace(/\D/g, "") + "?text=" + encodeURIComponent(orderText());
  }

  /* ---------- Sending: Supabase backend first, Netlify Forms as email alert / fallback ---------- */
  const BE = window.SWEET_MOMENTS_BACKEND || {};
  const hasBackend = !!(BE.supabaseUrl && BE.supabaseKey);
  class UserError extends Error {}
  function rpc(fn, args) {
    return fetch(BE.supabaseUrl.replace(/\/+$/, "") + "/rest/v1/rpc/" + fn, {
      method: "POST",
      headers: { "Content-Type": "application/json", apikey: BE.supabaseKey },
      body: JSON.stringify(args)
    }).then(async (r) => {
      const body = await r.json().catch(() => null);
      if (!r.ok) {
        // Messages raised by our own database checks are written for customers; show them as-is.
        if (body && body.code === "P0001" && body.message) throw new UserError(body.message);
        throw new Error("HTTP " + r.status);
      }
      return body;
    });
  }
  function netlifyPost(form) {
    return fetch("/", { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(new FormData(form)).toString() })
      .then((r) => { if (!r.ok) throw new Error(r.status); });
  }
  // Returns the order reference (or null when only Netlify Forms is used).
  function sendOrder(form, payload) {
    if (isPreview && !window.__SM_TEST__) return new Promise((r) => setTimeout(() => r(hasBackend ? "SM-PREVIEW" : null), 500));
    if (!hasBackend) return netlifyPost(form).then(() => null);
    return rpc("create_order", payload).then((ref) => {
      // Best-effort copy to Netlify Forms so you also get an email alert. Never blocks the customer.
      if (!isPreview) { const refIn = form.querySelector('[name="reference"]'); if (refIn) refIn.value = ref; netlifyPost(form).catch(() => {}); }
      return ref;
    });
  }
  function sendWaitlist(form, contact) {
    if (isPreview && !window.__SM_TEST__) return new Promise((r) => setTimeout(r, 500));
    if (!hasBackend) return netlifyPost(form);
    return rpc("join_waitlist", { p_contact: contact }).then(() => { if (!isPreview) netlifyPost(form).catch(() => {}); });
  }

  $("order-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const err = (m, f) => { flash("o-err", m); if (f) $(f).focus(); };
    $("o-err").hidden = true;
    const pre = isPre();
    const name = $("o-name").value.trim(), phone = $("o-phone").value.trim(), email = $("o-email").value.trim(), notes = $("o-notes").value.trim();
    if (pre && !order.length) return err("Your pre-order is empty. Add treats from the menu or build a gift bag first, or choose “Ask a question”.", "o-kind-enq");
    if (!pre && !notes && !order.length) return err("Tell us what you'd like to ask.", "o-notes");
    if (!name) return err("Please add your name.", "o-name");
    if (!phone && !email) return err("Add a cell number or email so we can reply to you.", "o-phone");
    if (phone && phone.replace(/\D/g, "").length < 9) return err("That number looks too short. Include the full number.", "o-phone");
    if (email && !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return err("That email doesn't look right. Check it and try again.", "o-email");
    if (pre && !dateIn.value) return err("Choose the date you need your order.", "o-date");
    if (dateIn.value && dateIn.value < dateIn.min) return err("Please choose a date at least " + CONFIG.minNoticeDays + " days from today so we have time to bake.", "o-date");
    if ($("o-deliver").checked && !$("o-address").value.trim()) return err("Add your delivery area or address.", "o-address");
    const payload = {
      p_kind: pre ? "preorder" : "enquiry",
      p_name: name, p_phone: phone || null, p_email: email || null,
      p_date_needed: dateIn.value || null,
      p_fulfilment: $("o-deliver").checked ? "Delivery" : "Collection",
      p_address: $("o-deliver").checked ? $("o-address").value.trim() : null,
      p_notes: notes || null,
      p_items: order.map((x) => ({ name: x.name, detail: x.detail || "", qty: x.qty, price: x.price || null }))
    };
    const btn = $("o-submit"), label = $("o-submit-text"), was = label.textContent;
    btn.disabled = true; label.textContent = "Sending…";
    sendOrder($("order-form"), payload).then((ref) => {
      $("o-done-msg").textContent = "Thank you, " + name.split(" ")[0] + ". Your " + (pre ? "pre-order" : "question") + " is with us and we'll be in touch soon" + (pre ? " to confirm the details and price." : ".") + (isPreview && !window.__SM_TEST__ ? " (Preview: nothing was sent.)" : "");
      $("o-ref").hidden = !ref; if (ref) $("o-ref").textContent = "Your reference: " + ref;
      $("order-form").hidden = true; $("o-done").hidden = false;
      $("o-done").scrollIntoView({ block: "center" });
      order = []; save(); renderOrder();
    }).catch((x) => err(x instanceof UserError ? x.message : "Your " + (pre ? "pre-order" : "question") + " didn't send. Check your connection and try again" + (CONFIG.whatsapp ? ", or use the WhatsApp button." : ".")))
      .then(() => { btn.disabled = false; label.textContent = was; });
  });
  $("o-again").addEventListener("click", () => { $("order-form").reset(); $("o-address-wrap").hidden = true; syncKind(); $("o-done").hidden = true; $("order-form").hidden = false; document.getElementById("menu").scrollIntoView(); });

  /* ---------- Waitlist ---------- */
  $("wl-form").addEventListener("submit", (e) => {
    e.preventDefault();
    const v = $("wl-contact").value.trim();
    $("wl-err").hidden = true;
    const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v) || v.replace(/\D/g, "").length >= 9;
    if (!ok) { flash("wl-err", "Enter an email address or a full WhatsApp number."); $("wl-contact").focus(); return; }
    $("wl-submit").disabled = true;
    sendWaitlist($("wl-form"), v).then(() => { $("wl-form").hidden = true; $("wl-ok").hidden = false; if (isPreview && !window.__SM_TEST__) $("wl-ok").textContent += " (Preview: nothing was sent.)"; })
      .catch((x) => flash("wl-err", x instanceof UserError ? x.message : "That didn't go through. Check your connection and try again."))
      .then(() => { $("wl-submit").disabled = false; });
  });

  /* ---------- Footer contact ---------- */
  const links = [];
  if (CONFIG.whatsapp) links.push('<li><a href="https://wa.me/' + esc(CONFIG.whatsapp.replace(/\D/g, "")) + '" target="_blank" rel="noopener">WhatsApp: +' + esc(CONFIG.whatsapp.replace(/\D/g, "")) + "</a></li>");
  if (CONFIG.email) links.push('<li><a href="mailto:' + esc(CONFIG.email) + '">' + esc(CONFIG.email) + "</a></li>");
  if (CONFIG.instagram) links.push('<li><a href="https://instagram.com/' + esc(CONFIG.instagram) + '" target="_blank" rel="noopener">Instagram @' + esc(CONFIG.instagram) + "</a></li>");
  if (CONFIG.facebook) links.push('<li><a href="https://facebook.com/' + esc(CONFIG.facebook) + '" target="_blank" rel="noopener">Facebook</a></li>');
  if (links.length) { $("contact-list").innerHTML = links.join(""); $("contact-col").hidden = false; }
  if (CONFIG.area) { $("area-line").textContent = CONFIG.area; $("area-line").hidden = false; }
  $("year").textContent = new Date().getFullYear();

  renderOrder();
})();
