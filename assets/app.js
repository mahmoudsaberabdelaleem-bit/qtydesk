/* QtyDesk site logic: order summary, test-mode checkout, delivery page. */
(function (root) {
  var CAT = root.QTYDESK || {items: {}, files: []};

  function money(n) {
    return "$" + Number(n).toFixed(2).replace(/\.00$/, "");
  }

  function itemFromQuery(search) {
    var m = /[?&]item=([^&]+)/.exec(search || "");
    return m ? decodeURIComponent(m[1]) : "toolkit";
  }

  function orderLines(key) {
    var it = CAT.items[key];
    if (!it) return null;
    return {key: key, name: it.name, price: it.price, files: it.files || [], kind: it.kind || "product"};
  }

  function setCatalogue(c) { CAT = c || {items: {}, offers: []}; }

  function offers() { return CAT.offers || []; }

  function applyOffer(code, key, now) {
    var c = (code || "").trim().toUpperCase();
    if (!c) return {ok: false, reason: "none"};
    var list = offers(), found = null;
    for (var i = 0; i < list.length; i++) if (list[i].code === c) found = list[i];
    if (!found) return {ok: false, reason: "unknown"};
    if (found.item !== key) return {ok: false, reason: "item"};
    var t = now ? new Date(now) : new Date();
    if (found.valid_until && t > new Date(found.valid_until + "T23:59:59")) return {ok: false, reason: "expired"};
    var base = (CAT.items[key] || {}).price;
    if (base === undefined) return {ok: false, reason: "item"};
    return {ok: true, code: c, price: found.price, discount: base - found.price, label: found.label || c};
  }

  function priceFor(key, code, now) {
    var it = CAT.items[key];
    if (!it) return null;
    var o = applyOffer(code, key, now);
    return o.ok ? o.price : it.price;
  }

  function validate(v) {
    var e = [];
    if (!v.name || v.name.trim().length < 2) e.push("Enter your full name.");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(v.email || "")) e.push("Enter a valid email address.");
    var digits = (v.card || "").replace(/\s|-/g, "");
    if (v.kind !== "service" && !/^\d{15,16}$/.test(digits)) e.push("Card number should be 15 or 16 digits.");
    if (v.kind !== "service" && !/^(0[1-9]|1[0-2])\/?\d{2}$/.test(v.exp || "")) e.push("Expiry should look like 12/30.");
    if (v.kind !== "service" && !/^\d{3,4}$/.test(v.cvc || "")) e.push("CVC should be 3 or 4 digits.");
    if (!v.terms) e.push("Please accept the terms and refund policy.");
    return e;
  }

  function orderId() {
    return "QD-" + Date.now().toString(36).toUpperCase().slice(-6);
  }

  function renderSummary(el, key, offer) {
    var o = orderLines(key);
    if (!el || !o) return;
    var total = o.price, rows = "";
    if (offer && offer.ok) {
      total = offer.price;
      rows = "<tr><td>" + offer.label + " (" + offer.code + ")</td><td class='r'>-" + money(offer.discount) + "</td></tr>";
    }
    el.innerHTML = "<table><tr><td>" + o.name + "</td><td class='r'>" + money(o.price) +
      "</td></tr>" + rows + "<tr><td class='muted small'>Delivery: download" +
      (o.kind === "service" ? " after the work is scheduled" : " immediately") +
      "</td><td class='r'><strong>Total " + money(total) + "</strong></td></tr></table>";
  }

  function renderDownloads(el, key, files) {
    if (!el) return;
    var o = orderLines(key);
    if (!o) { el.textContent = "Order not found."; return; }
    if (o.kind === "service") {
      el.innerHTML = "<p>Nothing to download yet. I will write to the address you gave within one working day with the next step.</p>";
      return;
    }
    el.innerHTML = "<p>Your files are sent to the address you entered as soon as the payment is confirmed. " +
      "Nothing to download from this page.</p>";
  }

  function wire() {
    var form = document.getElementById("checkoutForm");
    if (form) {
      var key = itemFromQuery(root.location.search);
      renderSummary(document.getElementById("orderSummary"), key);
      var o = orderLines(key);
      var pay = document.getElementById("payAmount");
      var promoInput = form.elements.promo;
      var promoNote = document.getElementById("promoNote");
      var active = {ok: false, reason: "none"};
      function refresh() {
        var code = promoInput ? promoInput.value : "";
        active = applyOffer(code, key);
        var price = o ? (active.ok ? active.price : o.price) : 0;
        if (pay) pay.textContent = money(price);
        if (promoNote) {
          promoNote.textContent = !code.trim() ? "" :
            active.ok ? active.label + " applied: " + money(active.discount) + " off." :
            active.reason === "unknown" ? "That code is not recognised." :
            active.reason === "item" ? "That code does not apply to this item." :
            active.reason === "expired" ? "That code has expired." : "";
        }
        renderSummary(document.getElementById("orderSummary"), key, active.ok ? active : null);
      }
      if (promoInput) promoInput.addEventListener("input", refresh);
      refresh();
      form.addEventListener("submit", function (ev) {
        ev.preventDefault();
        var f = form.elements;
        var errs = validate({
          name: f.name.value, email: f.email.value, card: f.card.value,
          exp: f.exp.value, cvc: f.cvc.value, terms: f.terms.checked,
          kind: o ? o.kind : "product"
        });
        var box = document.getElementById("checkoutError");
        if (errs.length) { box.textContent = errs.join(" "); return; }
        box.textContent = "";
        var id = orderId();
        try { root.sessionStorage.setItem("qd_order", JSON.stringify({id: id, item: key, email: f.email.value})); } catch (e) {}
        root.location.href = "thanks.html?item=" + encodeURIComponent(key) + "&order=" + id;
      });
    }

    var dl = document.getElementById("downloads");
    if (dl) {
      var k = itemFromQuery(root.location.search);
      renderDownloads(dl, k);
      var line = document.getElementById("thanksLine");
      var m = /[?&]order=([^&]+)/.exec(root.location.search);
      if (line && m) line.textContent = "Order " + decodeURIComponent(m[1]) + " confirmed.";
    }

    var cf = document.getElementById("contactForm");
    if (cf) {
      cf.addEventListener("submit", function (ev) {
        ev.preventDefault();
        document.getElementById("formNote").textContent =
          "This form is not connected yet. Please email the address on your receipt and it will be answered.";
      });
    }
  }

  if (typeof module !== "undefined" && module.exports) {
    module.exports = {money: money, itemFromQuery: itemFromQuery, orderLines: orderLines, validate: validate, applyOffer: applyOffer, priceFor: priceFor, setCatalogue: setCatalogue};
  } else if (root.document) {
    if (root.document.readyState === "loading") root.document.addEventListener("DOMContentLoaded", wire);
    else wire();
  }
})(typeof window !== "undefined" ? window : this);
