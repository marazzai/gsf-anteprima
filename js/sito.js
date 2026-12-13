/* Gruppo Sommozzatori Feltre — comportamento del sito.
   Legge i contenuti aggiornabili da dati/*.json (avviso, eventi, corsi, dati del club).
   Senza JavaScript restano i testi di riserva scritti nelle pagine. */
(function () {
  "use strict";
  window.GSF = true;

  var MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
  var MESI_LUNGHI = ["gennaio", "febbraio", "marzo", "aprile", "maggio", "giugno", "luglio", "agosto", "settembre", "ottobre", "novembre", "dicembre"];
  var GIORNI = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
  var GIORNI_LUNGHI = ["domenica", "lunedì", "martedì", "mercoledì", "giovedì", "venerdì", "sabato"];
  var fermo = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  /* Crea un elemento: h("p", {class: "x"}, "testo", figlio) */
  function h(tag, attr) {
    var el = document.createElement(tag);
    if (attr) for (var k in attr) {
      if (attr[k] == null || attr[k] === false) continue;
      if (k === "class") el.className = attr[k]; else el.setAttribute(k, attr[k]);
    }
    for (var i = 2; i < arguments.length; i++) {
      var c = arguments[i];
      if (c == null || c === false) continue;
      el.appendChild(typeof c === "string" ? document.createTextNode(c.replace(/'/g, "\u2019")) : c);
    }
    return el;
  }
  function daCompletare(cosa) { return h("mark", { class: "dc" }, "Da completare" + (cosa ? ": " + cosa : "")); }

  function leggi(nome) {
    return fetch("dati/" + nome + ".json", { cache: "no-cache" }).then(function (r) {
      if (!r.ok) throw new Error(nome);
      return r.json();
    });
  }

  function data(iso) {
    // "2027-01-05T19:30" in ora locale, senza conversioni di fuso
    var p = iso.split(/[-T:]/).map(Number);
    return new Date(p[0], p[1] - 1, p[2], p[3] || 0, p[4] || 0);
  }
  function oggi() { var d = new Date(); d.setHours(0, 0, 0, 0); return d; }
  function ora(d) { return String(d.getHours()).padStart(2, "0") + ":" + String(d.getMinutes()).padStart(2, "0"); }
  function haOra(iso) { return iso.indexOf("T") > 0; }

  /* ---------- Menu ---------- */
  var bottoneMenu = document.querySelector(".apri-menu");
  var menu = document.getElementById("menu");
  if (bottoneMenu && menu) {
    var scritta = bottoneMenu.querySelector("span");
    function imposta(aperto) {
      menu.classList.toggle("aperto", aperto);
      bottoneMenu.setAttribute("aria-expanded", aperto ? "true" : "false");
      if (scritta) scritta.textContent = aperto ? "Chiudi" : "Menu";
    }
    bottoneMenu.addEventListener("click", function () { imposta(!menu.classList.contains("aperto")); });
    document.addEventListener("keydown", function (e) {
      if (e.key === "Escape" && menu.classList.contains("aperto")) { imposta(false); bottoneMenu.focus(); }
    });
    document.addEventListener("click", function (e) {
      if (menu.classList.contains("aperto") && !menu.contains(e.target) && !bottoneMenu.contains(e.target)) imposta(false);
    });
    menu.addEventListener("focusout", function (e) {
      var t = e.relatedTarget;
      if (menu.classList.contains("aperto") && t && !menu.contains(t) && t !== bottoneMenu) imposta(false);
    });
  }

  /* ---------- Avviso in cima ---------- */
  leggi("avviso").then(function (a) {
    var box = document.querySelector(".avviso");
    if (!box || !a.testo) return;
    if (a.fino_al && data(a.fino_al) < oggi()) return;
    var link = box.querySelector("a");
    link.href = a.link || "#";
    link.replaceChildren(h("b", null, "Avviso"), " ", h("span", null, a.testo));
    box.hidden = false;
  }).catch(function () {});

  /* ---------- Dati del club ---------- */
  leggi("club").then(function (c) {
    var dubbi = c.da_confermare || [];
    document.querySelectorAll("[data-club]").forEach(function (el) {
      var k = el.getAttribute("data-club");
      var v = c[k];
      if (v == null || v === "") { el.replaceChildren(daCompletare(el.getAttribute("data-cosa") || "")); return; }
      var testo = String(v);
      if (el.hasAttribute("data-mail")) {
        el.replaceChildren(h("a", { href: "mailto:" + testo }, testo));
      } else if (el.hasAttribute("data-tel")) {
        el.replaceChildren(h("a", { href: "tel:" + testo.replace(/[^+\d]/g, "") }, testo));
      } else {
        el.textContent = (el.getAttribute("data-prima") || "") + testo + (el.getAttribute("data-dopo") || "");
      }
      if (dubbi.indexOf(k) >= 0) el.classList.add("dc-forse");
    });
  }).catch(function () {});

  /* ---------- Eventi ---------- */
  function futuri(lista) {
    var o = oggi();
    return lista.filter(function (e) { return data(e.inizio) >= o; })
      .sort(function (a, b) { return data(a.inizio) - data(b.inizio); });
  }
  function bloccoData(d) {
    return h("div", { class: "data", "aria-hidden": "true" }, h("b", null, String(d.getDate())), h("span", null, MESI[d.getMonth()] + (d.getFullYear() !== new Date().getFullYear() ? " " + d.getFullYear() : "")));
  }
  function dataLetta(d) {
    return h("span", { class: "vela" }, GIORNI_LUNGHI[d.getDay()] + " " + d.getDate() + " " + MESI_LUNGHI[d.getMonth()] + " " + d.getFullYear() + ". ");
  }
  function quando(e) {
    var d = data(e.inizio);
    return GIORNI_LUNGHI[d.getDay()] + " " + d.getDate() + " " + MESI_LUNGHI[d.getMonth()] + (haOra(e.inizio) ? ", ore " + ora(d) : "");
  }

  function biglietto(e) {
    if (!e) {
      return h("a", { class: "biglietto biglietto--vuoto", href: "uscite.html" },
        h("div", { class: "biglietto__testa" }, h("span", { class: "etichetta" }, "Prossimo appuntamento")),
        h("div", { class: "biglietto__corpo" }, h("div", null,
          h("p", { class: "biglietto__titolo" }, "Nessuna data fissata"),
          h("p", null, "Le prossime uscite e serate compaiono qui appena sono decise."))));
    }
    var d = data(e.inizio);
    return h("a", { class: "biglietto", href: "uscite.html#" + e.id },
      h("div", { class: "biglietto__testa" },
        h("span", { class: "etichetta" }, "Prossimo appuntamento"), " ",
        h("span", { class: "etichetta" }, e.tipo ? e.tipo + " · per i soci" : "Per i soci")),
      h("div", { class: "biglietto__corpo" },
        bloccoData(d),
        h("div", null,
          dataLetta(d),
          h("p", { class: "biglietto__titolo" }, e.titolo),
          h("p", null, h("span", { class: "ora" }, GIORNI_LUNGHI[d.getDay()] + (haOra(e.inizio) ? ", ore " + ora(d) : "")), " · " + e.luogo))));
  }

  /* Un corso con le iscrizioni aperte ha la precedenza sugli eventi nel biglietto della home */
  function bigliettoCorso(c) {
    var d = data(c.inizio);
    return h("a", { class: "biglietto", href: "inizia.html#in-partenza" },
      h("div", { class: "biglietto__testa" },
        h("span", { class: "etichetta" }, "Iscrizioni aperte"), " ",
        h("span", { class: "etichetta" }, "Corso")),
      h("div", { class: "biglietto__corpo" },
        bloccoData(d),
        h("div", null,
          dataLetta(d),
          h("p", { class: "biglietto__titolo" }, c.corso),
          h("p", null, h("span", { class: "ora" }, "dal " + d.getDate() + " " + MESI_LUNGHI[d.getMonth()]), c.dove ? " · " + c.dove : ""))));
  }

  function appuntamento(e) {
    var d = data(e.inizio);
    return h("article", { class: "appuntamento entra", id: e.id },
      bloccoData(d),
      h("div", null,
        dataLetta(d),
        e.tipo ? h("span", { class: "etichetta", style: "color:var(--bombola-testo)" }, e.tipo) : null,
        h("h3", null, e.titolo),
        h("p", { class: "dove" }, quando(e) + " · " + e.luogo),
        e.testo ? h("p", null, e.testo) : null,
        e.prenotazione ? h("p", { class: "prenota" }, h("b", null, "Come prenotare"), e.prenotazione) : null),
      e.locandina ? h("a", { href: e.locandina, "aria-label": "Locandina di " + e.titolo },
        h("img", { class: "locandina", src: e.locandina, alt: "Locandina: " + e.titolo, loading: "lazy", width: "180", height: "150" })) : null);
  }

  var posti = {
    prossimo: document.querySelectorAll('[data-eventi="prossimo"]'),
    elenco: document.querySelectorAll('[data-eventi="elenco"]')
  };
  if (posti.prossimo.length || posti.elenco.length) {
    Promise.all([leggi("eventi"), posti.prossimo.length ? leggi("corsi").catch(function () { return {}; }) : {}]).then(function (r) {
      var lista = futuri(r[0].eventi || []);
      var corso = ((r[1] && r[1].corsi) || []).filter(function (c) { return c.inizio && data(c.inizio) >= oggi(); })
        .sort(function (a, b) { return data(a.inizio) - data(b.inizio); })[0];
      posti.prossimo.forEach(function (el) { el.replaceChildren(corso ? bigliettoCorso(corso) : biglietto(lista[0])); });
      posti.elenco.forEach(function (el) {
        var max = Number(el.getAttribute("data-max")) || 99;
        if (!lista.length) {
          el.replaceChildren(h("p", { class: "vuoto" }, "In questo momento non ci sono appuntamenti in calendario. I soci ricevono le date nel canale WhatsApp; se non sei ancora socio scrivi a ", h("a", { href: "mailto:info@gsfeltre.it" }, "info@gsfeltre.it"), "."));
          return;
        }
        el.replaceChildren.apply(el, lista.slice(0, max).map(appuntamento));
        osserva(el.querySelectorAll(".entra"));
        if (location.hash) { var t = document.getElementById(location.hash.slice(1)); if (t) t.scrollIntoView(); }
      });
    }).catch(function () {});
  }

  /* ---------- Corsi in partenza ---------- */
  document.querySelectorAll("[data-corsi]").forEach(function (el) {
    leggi("corsi").then(function (j) {
      var lista = (j.corsi || []).filter(function (c) { return !c.inizio || data(c.inizio) >= oggi(); });
      if (!lista.length) {
        el.replaceChildren(h("p", { class: "vuoto" }, "Le date dei prossimi corsi non sono ancora fissate. Scrivi a ", h("a", { href: "mailto:didattica@gsfeltre.it?subject=Avvisatemi%20quando%20partono%20i%20corsi" }, "didattica@gsfeltre.it"), ": ti avvisiamo appena partono."));
        return;
      }
      el.replaceChildren.apply(el, lista.map(function (c) {
        var d = c.inizio ? data(c.inizio) : null;
        return h("article", { class: "appuntamento" },
          d ? bloccoData(d) : h("div", { class: "data", "aria-hidden": "true" }, h("b", null, "—")),
          h("div", null,
            d ? dataLetta(d) : null,
            h("span", { class: "etichetta", style: "color:var(--bombola-testo)" }, "Corso in partenza"),
            h("h3", null, c.corso),
            h("p", { class: "dove" }, [d ? "Dal " + d.getDate() + " " + MESI_LUNGHI[d.getMonth()] : null, c.dove].filter(Boolean).join(" · ")),
            c.testo ? h("p", null, c.testo) : null,
            h("p", null, c.costo ? "Costo: " + c.costo : null, c.posti ? " · Posti: " + c.posti : null)));
      }));
    }).catch(function () {});
  });

  /* ---------- Copia IBAN ---------- */
  document.querySelectorAll("[data-copia]").forEach(function (b) {
    var src = document.getElementById(b.getAttribute("data-copia"));
    var esito = document.getElementById(b.getAttribute("data-copia") + "-esito");
    if (!src || !navigator.clipboard || !window.isSecureContext) return; // il pulsante resta nascosto
    b.hidden = false;
    b.addEventListener("click", function () {
      navigator.clipboard.writeText(src.textContent.replace(/\s+/g, "")).then(function () {
        var t = b.textContent; b.textContent = "Copiato";
        if (esito) esito.textContent = "IBAN copiato negli appunti.";
        setTimeout(function () { b.textContent = t; if (esito) esito.textContent = ""; }, 2500);
      }, function () {
        getSelection().selectAllChildren(src);
        if (esito) esito.textContent = "Copia non riuscita: l’IBAN è selezionato, copialo a mano.";
      });
    });
  });

  /* ---------- Comparsa allo scorrimento ---------- */
  var io = ("IntersectionObserver" in window) ? new IntersectionObserver(function (voci) {
    voci.forEach(function (v) { if (v.isIntersecting) { v.target.classList.add("visto"); io.unobserve(v.target); } });
  }, { rootMargin: "0px 0px -8% 0px" }) : null;
  function osserva(els) {
    els.forEach(function (el) { if (io && !fermo) io.observe(el); else el.classList.add("visto"); });
  }
  osserva(document.querySelectorAll(".entra"));

  /* ---------- Il computer subacqueo (home) ----------
     Ogni sezione dichiara la sua profondità (data-prof, metri). La profondità segue il centro dello schermo,
     interpolata fra le sezioni; l'aria scende con la profondità massima raggiunta e il tempo passato. */
  var computer = document.querySelector(".computer");
  if (computer) {
    var tappe = Array.prototype.slice.call(document.querySelectorAll("[data-prof]"));
    var vProf = computer.querySelector("[data-v=prof]");
    var vAria = computer.querySelector("[data-v=aria]");
    var barra = computer.querySelector(".computer__barra i");
    var stato = computer.querySelector(".computer__stato");
    var traccia = computer.querySelector(".profilo polyline");
    var punto = computer.querySelector(".profilo circle");
    var maxProf = 45, aria = 200, ultimo = -1;

    // Disegna il profilo dell'immersione
    var punti = tappe.map(function (t, i) {
      var x = tappe.length > 1 ? (i / (tappe.length - 1)) * 136 + 2 : 70;
      return [x, 3 + (Number(t.getAttribute("data-prof")) / maxProf) * 28];
    });
    if (traccia) traccia.setAttribute("points", punti.map(function (p) { return p.join(","); }).join(" "));

    function misura() {
      var c = window.innerHeight * 0.5, prof = 0, frazione = 0;
      var centri = tappe.map(function (t) { var r = t.getBoundingClientRect(); return r.top + r.height / 2; });
      if (c <= centri[0]) { prof = Number(tappe[0].getAttribute("data-prof")); frazione = 0; }
      else if (c >= centri[centri.length - 1]) { prof = Number(tappe[tappe.length - 1].getAttribute("data-prof")); frazione = tappe.length - 1; }
      else for (var i = 0; i < centri.length - 1; i++) {
        if (c >= centri[i] && c < centri[i + 1]) {
          var f = (c - centri[i]) / (centri[i + 1] - centri[i]);
          var a = Number(tappe[i].getAttribute("data-prof")), b = Number(tappe[i + 1].getAttribute("data-prof"));
          prof = a + (b - a) * f; frazione = i + f; break;
        }
      }
      return { prof: prof, frazione: frazione };
    }
    var piede = document.querySelector(".piede");
    function aggiorna() {
      var m = misura();
      var prof = Math.max(0, m.prof);
      // l'aria cala di più in profondità (pressione), mai sotto 50 bar
      var consumo = (m.frazione / Math.max(1, tappe.length - 1)) * 120 + (prof / maxProf) * 20;
      aria = Math.max(50, Math.round(200 - consumo));
      vProf.textContent = prof.toFixed(1).replace(".", ",");
      vAria.textContent = String(aria);
      barra.style.transform = "scaleX(" + (aria / 200).toFixed(3) + ")";
      if (punto && punti.length > 1) {
        var i = Math.min(punti.length - 2, Math.floor(m.frazione)), f = m.frazione - i;
        punto.setAttribute("cx", (punti[i][0] + (punti[i + 1][0] - punti[i][0]) * f).toFixed(1));
        punto.setAttribute("cy", (punti[i][1] + (punti[i + 1][1] - punti[i][1]) * f).toFixed(1));
      }
      var piu = null;
      tappe.forEach(function (t) { var r = t.getBoundingClientRect(); if (r.top < window.innerHeight * .5 && r.bottom > window.innerHeight * .5) piu = t; });
      stato.textContent = piu ? (piu.getAttribute("data-stato") || "") : "";
      computer.classList.toggle("acceso", window.scrollY > window.innerHeight * 0.35 && (!piede || piede.getBoundingClientRect().top > window.innerHeight - 24));
      ultimo = -1;
    }
    function chiedi() { if (ultimo < 0) ultimo = requestAnimationFrame(aggiorna); }
    window.addEventListener("scroll", chiedi, { passive: true });
    window.addEventListener("resize", chiedi);
    aggiorna();
  }

  /* ---------- Righello delle pagine interne ----------
     Una scala verticale sul bordo sinistro: scorrendo la pagina si scende
     fino alla sua profondità (data-max), con le tacche ogni 5 metri. */
  var righello = document.querySelector(".righello");
  if (righello) {
    var max = Number(righello.getAttribute("data-max")) || 10;
    var asta = righello.querySelector(".righello__asta");
    var segno = righello.querySelector(".righello__segno");
    var valore = segno.querySelector("b");
    var passo = max <= 12 ? 2 : 5;
    for (var q = 0; q <= max; q += passo) {
      var t = h("span", { class: "righello__tacca", style: "top:" + (q / max * 100).toFixed(2) + "%" }, q === 0 ? "0" : "−" + q);
      asta.appendChild(t);
    }
    if (max % passo) asta.appendChild(h("span", { class: "righello__tacca", style: "top:100%" }, "−" + max));
    var attesa = -1;
    function scendi() {
      var corsa = document.documentElement.scrollHeight - window.innerHeight;
      var f = corsa > 0 ? Math.min(1, Math.max(0, window.scrollY / corsa)) : 0;
      segno.style.top = (f * 100).toFixed(2) + "%";
      valore.textContent = (f * max).toFixed(1).replace(".", ",");
      var carta = document.querySelector(".carta-sezione"), coperto = false;
      if (carta) { var r = carta.getBoundingClientRect(); coperto = r.top < window.innerHeight * .6 && r.bottom > window.innerHeight * .4; }
      righello.classList.toggle("acceso", window.scrollY > 80 && !coperto);
      attesa = -1;
    }
    window.addEventListener("scroll", function () { if (attesa < 0) attesa = requestAnimationFrame(scendi); }, { passive: true });
    window.addEventListener("resize", scendi);
    scendi();
  }
})();
