/* Amministrazione del sito GSF.
   Legge i file in ../dati/, li fa modificare con moduli semplici, tiene una bozza nel browser
   e salva in due modi: un pacchetto .zip da caricare sul server, oppure un commit sul repository GitHub.
   Nessuna libreria esterna, nessun dato inviato altrove se non a GitHub quando lo si chiede. */
(function () {
  "use strict";

  var FILE = ["avviso", "eventi", "corsi", "club"];
  var BOZZA = "gsf-admin-bozza-v1";
  var GIORNI = ["dom", "lun", "mar", "mer", "gio", "ven", "sab"];
  var MESI = ["gen", "feb", "mar", "apr", "mag", "giu", "lug", "ago", "set", "ott", "nov", "dic"];
  var PAGINE = [
    ["", "Nessun collegamento"], ["index.html", "Home"], ["inizia.html", "Prima volta"], ["inizia.html#in-partenza", "Prima volta: corsi in partenza"],
    ["corsi.html", "Corsi"], ["uscite.html", "Uscite ed eventi"], ["uscite.html#brevettati", "Uscite: per chi è già brevettato"],
    ["protezione-civile.html", "Protezione civile"], ["chi-siamo.html", "Chi siamo"], ["iscriviti.html", "Contatti e iscrizione"]
  ];
  var CLUB = [
    ["Associazione"],
    ["nome", "Nome ufficiale"], ["fondazione", "Data di fondazione", "date"], ["codice_fiscale", "Codice fiscale"],
    ["runts", "Numero di iscrizione al RUNTS"], ["snsi_centro", "Numero del centro SNSI"],
    ["soci_numero", "Numero di soci", "number"], ["soci_anno", "Anno del numero di soci", "number"],
    ["Sede"],
    ["sede_indirizzo", "Indirizzo della sede"], ["sede_citta", "CAP e città"], ["sede_orari", "Orari di apertura", "text", "Per esempio: giovedì dalle 21"],
    ["sede_lat", "Latitudine (mappa)", "number"], ["sede_lon", "Longitudine (mappa)", "number"],
    ["Contatti"],
    ["telefono", "Telefono", "tel"], ["email_info", "Email per informazioni", "email"], ["email_didattica", "Email della didattica", "email"],
    ["email_protezione_civile", "Email della protezione civile", "email"], ["email_segreteria", "Email della segreteria", "email"],
    ["facebook", "Pagina Facebook", "url"], ["instagram", "Profilo Instagram", "url"],
    ["Quota e pagamenti"],
    ["quota_importo", "Quota annuale", "text", "Per esempio: 60 €"], ["quota_rinnovo", "Rinnovo entro il"], ["iban", "IBAN"], ["banca", "Banca"]
  ];

  var stato = null;       // i dati in modifica
  var originale = {};     // testo dei file come sono online
  var immagini = {};      // uid evento -> data URL della locandina nuova
  var avvio = {};         // per ogni voce, la versione caricata (per dire «modificato»)
  var $ = function (s, r) { return (r || document).querySelector(s); };

  /* ---------- Utilità ---------- */
  function uid() { return "u" + Math.random().toString(36).slice(2, 9); }
  function slug(t) {
    return String(t || "").normalize("NFKD").replace(/[̀-ͯ]/g, "").toLowerCase()
      .replace(/&/g, " e ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 48) || "appuntamento";
  }
  function oggiISO() { var d = new Date(); return d.getFullYear() + "-" + String(d.getMonth() + 1).padStart(2, "0") + "-" + String(d.getDate()).padStart(2, "0"); }
  function dataBreve(iso) {
    if (!iso) return "senza data";
    var p = iso.split(/[-T:]/).map(Number), d = new Date(p[0], p[1] - 1, p[2]);
    return GIORNI[d.getDay()] + " " + p[2] + " " + MESI[p[1] - 1] + " " + p[0] + (iso.indexOf("T") > 0 ? " · " + iso.slice(11, 16) : "");
  }
  function passato(iso) { return !!iso && iso.slice(0, 10) < oggiISO(); }
  function annuncia(testo, tipo) {
    var s = $("#stato"); s.textContent = testo; s.className = "testa__stato" + (tipo ? " " + tipo : "");
  }
  function pulito(v) { return typeof v === "string" ? v.trim() : v; }

  /* ---------- Serializzazione: lo stato diventa il testo dei file ---------- */
  function percorsoLocandina(e) {
    return "img/eventi/" + (e.inizio || "senza-data").slice(0, 10) + "-" + slug(e.titolo) + ".webp";
  }
  function fileEventi() {
    var lista = stato.eventi.eventi.slice().sort(function (a, b) { return (a.inizio || "").localeCompare(b.inizio || ""); });
    return { _nota: stato.eventi._nota, eventi: lista.map(function (e) {
      var o = { id: e.id, titolo: pulito(e.titolo), tipo: pulito(e.tipo), inizio: e.inizio, luogo: pulito(e.luogo),
        testo: pulito(e.testo), prenotazione: pulito(e.prenotazione), locandina: immagini[e._uid] ? percorsoLocandina(e) : e.locandina };
      Object.keys(o).forEach(function (k) { if (o[k] == null || o[k] === "") delete o[k]; });
      return o;
    }) };
  }
  function fileCorsi() {
    var lista = stato.corsi.corsi.slice().sort(function (a, b) { return (a.inizio || "9").localeCompare(b.inizio || "9"); });
    return { _nota: stato.corsi._nota, corsi: lista.map(function (c) {
      var o = { corso: pulito(c.corso), inizio: c.inizio, dove: pulito(c.dove), testo: pulito(c.testo), costo: pulito(c.costo), posti: pulito(c.posti) };
      Object.keys(o).forEach(function (k) { if (o[k] == null || o[k] === "") delete o[k]; });
      return o;
    }) };
  }
  function fileAvviso() {
    return { _nota: stato.avviso._nota, testo: pulito(stato.avviso.testo) || "", link: pulito(stato.avviso.link) || "", fino_al: stato.avviso.fino_al || "" };
  }
  function fileClub() {
    var o = {};
    Object.keys(stato.club).forEach(function (k) { o[k] = stato.club[k]; });
    return o;
  }
  function testi() {
    var t = { avviso: fileAvviso(), eventi: fileEventi(), corsi: fileCorsi(), club: fileClub() }, r = {};
    FILE.forEach(function (n) { r[n] = JSON.stringify(t[n], null, 2) + "\n"; });
    return r;
  }
  function cambiati() {
    var t = testi(), c = FILE.filter(function (n) { return t[n] !== originale[n]; });
    return { testi: t, file: c, immagini: Object.keys(immagini).length };
  }

  /* ---------- Bozza nel browser ---------- */
  function salvaBozza() {
    var c = cambiati();
    if (!c.file.length && !c.immagini) { localStorage.removeItem(BOZZA); return; }
    try {
      localStorage.setItem(BOZZA, JSON.stringify({ stato: stato, immagini: immagini, base: originale, quando: new Date().toISOString() }));
    } catch (err) { annuncia("La bozza non entra nella memoria del browser: pubblica presto o togli qualche locandina.", "errore"); }
  }
  function aggiorna() {
    // id degli appuntamenti nuovi: seguono titolo e anno finché non sono pubblicati
    var usati = {};
    stato.eventi.eventi.forEach(function (e) { if (!e._nuovo) usati[e.id] = true; });
    stato.eventi.eventi.forEach(function (e) {
      if (!e._nuovo) return;
      var base = slug(e.titolo) + (e.inizio ? "-" + e.inizio.slice(0, 4) : ""), id = base, n = 2;
      while (usati[id]) id = base + "-" + n++;
      e.id = id; usati[id] = true;
    });
    salvaBozza();
    var c = cambiati(), quanti = c.file.length + (c.immagini && c.file.indexOf("eventi") < 0 ? 1 : 0);
    var badge = $("#conta-modifiche");
    badge.hidden = !quanti; badge.textContent = quanti;
    if (quanti) annuncia("Modifiche non pubblicate", "modificato"); else annuncia("Tutto pubblicato");
    $("#conta-eventi").textContent = stato.eventi.eventi.filter(function (e) { return !passato(e.inizio); }).length;
    $("#conta-corsi").textContent = stato.corsi.corsi.length;
  }

  /* ---------- Schede ---------- */
  var tasti = Array.prototype.slice.call(document.querySelectorAll(".scheda-tasto"));
  function apri(id, focus) {
    tasti.forEach(function (t) {
      var si = t.getAttribute("data-vai") === id;
      t.setAttribute("aria-selected", si ? "true" : "false");
      t.tabIndex = si ? 0 : -1;
      document.getElementById(t.getAttribute("data-vai")).hidden = !si;
      if (si && focus) t.focus();
    });
    if (id === "sez-salva") riepilogo();
    if (id === "sez-avviso") opzioniLink();
    history.replaceState(null, "", "#" + id.slice(4));
  }
  tasti.forEach(function (t, i) {
    t.setAttribute("role", "tab"); t.id = "tab-" + t.getAttribute("data-vai");
    document.getElementById(t.getAttribute("data-vai")).setAttribute("role", "tabpanel");
    t.addEventListener("click", function () { apri(t.getAttribute("data-vai")); });
    t.addEventListener("keydown", function (e) {
      var j = e.key === "ArrowRight" ? i + 1 : e.key === "ArrowLeft" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? tasti.length - 1 : null;
      if (j === null) return;
      e.preventDefault(); apri(tasti[(j + tasti.length) % tasti.length].getAttribute("data-vai"), true);
    });
  });

  /* ---------- Avviso ---------- */
  function opzioniLink() {
    var sel = $("#avviso-link-scelta"), cur = stato.avviso.link || "";
    sel.replaceChildren();
    var voci = PAGINE.concat(stato.eventi.eventi.filter(function (e) { return !passato(e.inizio); })
      .map(function (e) { return ["uscite.html#" + e.id, "Appuntamento: " + (e.titolo || "senza titolo") + " (" + dataBreve(e.inizio) + ")"]; }));
    var trovato = false;
    voci.forEach(function (v) {
      var o = document.createElement("option"); o.value = v[0]; o.textContent = v[1];
      if (v[0] === cur) { o.selected = true; trovato = true; }
      sel.appendChild(o);
    });
    if (!trovato) { var o = document.createElement("option"); o.value = cur; o.textContent = "Indirizzo scritto a mano"; o.selected = true; sel.appendChild(o); }
  }
  function anteprimaAvviso() {
    var a = stato.avviso, box = $("#anteprima-avviso");
    var spento = !a.testo || (a.fino_al && a.fino_al < oggiISO());
    box.className = "anteprima-avviso" + (spento ? " spento" : "");
    if (!a.testo) { box.textContent = "Nessun avviso: la riga non compare."; return; }
    if (spento) { box.textContent = "La data «Visibile fino al» è passata: l'avviso non compare."; return; }
    var b = document.createElement("b"); b.textContent = "Avviso";
    box.replaceChildren(b, document.createTextNode(a.testo));
  }
  function contaCaratteri(el) {
    var max = +el.getAttribute("data-conta"), aiuto = el.parentNode.querySelector(".aiuto");
    if (!max || !aiuto) return;
    if (!aiuto.dataset.base) aiuto.dataset.base = aiuto.textContent;
    var resto = max - el.value.length;
    aiuto.textContent = resto < 30 ? "Restano " + resto + " caratteri." : aiuto.dataset.base;
    aiuto.classList.toggle("troppo", resto < 10);
  }
  function montaAvviso() {
    var t = $("#avviso-testo"), l = $("#avviso-link"), f = $("#avviso-fino"), s = $("#avviso-link-scelta");
    t.value = stato.avviso.testo || ""; l.value = stato.avviso.link || ""; f.value = stato.avviso.fino_al || "";
    t.addEventListener("input", function () { stato.avviso.testo = t.value; contaCaratteri(t); anteprimaAvviso(); aggiorna(); });
    l.addEventListener("input", function () { stato.avviso.link = l.value; aggiorna(); });
    l.addEventListener("change", opzioniLink);
    f.addEventListener("input", function () { stato.avviso.fino_al = f.value; anteprimaAvviso(); aggiorna(); });
    s.addEventListener("change", function () { l.value = s.value; stato.avviso.link = s.value; aggiorna(); });
    opzioniLink(); anteprimaAvviso();
  }

  /* ---------- Appuntamenti ---------- */
  function statoVoce(e, el) {
    var s = el.querySelector(".voce__stato"), err = erroriEvento(e);
    var cambiato = !e._nuovo && JSON.stringify(pulisci(e)) !== avvio[e._uid];
    s.className = "voce__stato" + (err.length ? " errore" : e._nuovo ? " nuovo" : passato(e.inizio) ? " passato" : cambiato ? " nuovo" : "");
    s.textContent = err.length ? "Da sistemare" : e._nuovo ? "Nuovo" : passato(e.inizio) ? "Passato" : cambiato ? "Modificato" : immagini[e._uid] ? "Modificato" : "Online";
    el.querySelector(".voce__data").textContent = dataBreve(e.inizio);
    el.querySelector(".voce__titolo").textContent = e.titolo || "Senza titolo";
    var nota = el.querySelector(".voce__nota");
    if (nota) nota.textContent = e.id ? "Indirizzo per i collegamenti: uscite.html#" + e.id + (e._nuovo ? " (si aggiorna col titolo finché non pubblichi)" : "") : "";
  }
  function pulisci(e) { var o = {}; Object.keys(e).forEach(function (k) { if (k[0] !== "_") o[k] = e[k]; }); return o; }
  function erroriEvento(e) {
    var r = [];
    if (!pulito(e.titolo)) r.push("manca il titolo");
    if (!e.inizio) r.push("manca il giorno");
    if (!pulito(e.luogo)) r.push("manca il luogo");
    return r;
  }
  function voceEvento(e) {
    var el = $("#modello-evento").content.firstElementChild.cloneNode(true);
    el.dataset.uid = e._uid;
    var campi = {};
    el.querySelectorAll("[data-k]").forEach(function (c) { campi[c.getAttribute("data-k")] = c; });
    campi.titolo.value = e.titolo || ""; campi.tipo.value = e.tipo || ""; campi.luogo.value = e.luogo || "";
    campi.testo.value = e.testo || ""; campi.prenotazione.value = e.prenotazione || "";
    campi.giorno.value = (e.inizio || "").slice(0, 10); campi.ora.value = (e.inizio || "").slice(11, 16);
    Object.keys(campi).forEach(function (k) {
      campi[k].addEventListener("input", function () {
        if (k === "giorno" || k === "ora") e.inizio = campi.giorno.value ? campi.giorno.value + (campi.ora.value ? "T" + campi.ora.value : "") : "";
        else e[k] = campi[k].value;
        if (campi[k].required) campi[k].setAttribute("aria-invalid", campi[k].value.trim() ? "false" : "true");
        statoVoce(e, el); aggiorna();
      });
    });
    var img = el.querySelector(".locandina__img"), file = el.querySelector(".locandina__file"), togli = el.querySelector(".locandina__togli");
    function mostra() {
      var src = immagini[e._uid] || (e.locandina ? "../" + e.locandina : "");
      img.hidden = !src; togli.hidden = !src; if (src) { img.src = src; img.alt = "Locandina attuale"; }
    }
    file.addEventListener("change", function () {
      if (!file.files[0]) return;
      riduci(file.files[0]).then(function (url) { immagini[e._uid] = url; mostra(); statoVoce(e, el); aggiorna(); })
        .catch(function () { annuncia("Questa immagine non si apre: prova con un JPG o un PNG.", "errore"); });
    });
    togli.addEventListener("click", function () { delete immagini[e._uid]; e.locandina = ""; file.value = ""; mostra(); statoVoce(e, el); aggiorna(); });
    mostra();
    el.querySelector(".voce__elimina").addEventListener("click", function () {
      if (!confirm("Eliminare «" + (e.titolo || "senza titolo") + "»? Sparisce dal sito alla prossima pubblicazione.")) return;
      stato.eventi.eventi = stato.eventi.eventi.filter(function (x) { return x !== e; });
      delete immagini[e._uid]; disegnaEventi(); aggiorna(); $("#nuovo-evento").focus();
    });
    el.querySelector(".voce__duplica").addEventListener("click", function () {
      var copia = JSON.parse(JSON.stringify(pulisci(e))); copia._uid = uid(); copia._nuovo = true; copia.inizio = ""; copia.locandina = "";
      stato.eventi.eventi.push(copia); aggiorna(); disegnaEventi(copia._uid);
    });
    statoVoce(e, el);
    return el;
  }
  function disegnaEventi(apriUid) {
    var box = $("#lista-eventi"), tutti = $("#mostra-passati").checked;
    var lista = stato.eventi.eventi.slice().sort(function (a, b) { return (a.inizio || "9").localeCompare(b.inizio || "9"); })
      .filter(function (e) { return tutti || !passato(e.inizio) || e._uid === apriUid; });
    box.replaceChildren();
    if (!lista.length) {
      var v = document.createElement("p"); v.className = "vuoto";
      v.textContent = "Nessun appuntamento in programma. Sul sito la pagina Uscite lo dice e rimanda al canale WhatsApp dei soci.";
      box.appendChild(v); return;
    }
    lista.forEach(function (e) {
      var el = voceEvento(e); box.appendChild(el);
      if (e._uid === apriUid) { el.open = true; el.querySelector("[data-k=titolo]").focus(); }
    });
  }
  $("#nuovo-evento").addEventListener("click", function () {
    var e = { _uid: uid(), _nuovo: true, titolo: "", tipo: "", inizio: "", luogo: "", testo: "", prenotazione: "", locandina: "" };
    stato.eventi.eventi.push(e); aggiorna(); disegnaEventi(e._uid);
  });
  $("#mostra-passati").addEventListener("change", function () { disegnaEventi(); });

  /* Riduce un'immagine a 1200 px di larghezza e la converte in WebP */
  function riduci(f) {
    return new Promise(function (ok, ko) {
      var url = URL.createObjectURL(f), im = new Image();
      im.onload = function () {
        var s = Math.min(1, 1200 / im.naturalWidth), c = document.createElement("canvas");
        c.width = Math.round(im.naturalWidth * s); c.height = Math.round(im.naturalHeight * s);
        c.getContext("2d").drawImage(im, 0, 0, c.width, c.height);
        URL.revokeObjectURL(url);
        var d = c.toDataURL("image/webp", 0.82);
        if (d.indexOf("data:image/webp") !== 0) d = c.toDataURL("image/jpeg", 0.85); // browser senza WebP
        ok(d);
      };
      im.onerror = ko; im.src = url;
    });
  }

  /* ---------- Corsi in partenza ---------- */
  function disegnaCorsi(apriUid) {
    var box = $("#lista-corsi");
    box.replaceChildren();
    if (!stato.corsi.corsi.length) {
      var v = document.createElement("p"); v.className = "vuoto";
      v.textContent = "Nessun corso in partenza. Sul sito «Prima volta» spiega che le date arrivano e come farsi avvisare.";
      box.appendChild(v); return;
    }
    stato.corsi.corsi.forEach(function (c) {
      var el = $("#modello-corso").content.firstElementChild.cloneNode(true);
      function testa() {
        el.querySelector(".voce__data").textContent = c.inizio ? dataBreve(c.inizio) : "data da definire";
        el.querySelector(".voce__titolo").textContent = c.corso || "Senza nome";
        var s = el.querySelector(".voce__stato");
        s.className = "voce__stato" + (!pulito(c.corso) ? " errore" : passato(c.inizio) ? " passato" : "");
        s.textContent = !pulito(c.corso) ? "Da sistemare" : passato(c.inizio) ? "Già partito" : "In elenco";
      }
      el.querySelectorAll("[data-k]").forEach(function (f) {
        var k = f.getAttribute("data-k"); f.value = c[k] || "";
        f.addEventListener("input", function () { c[k] = f.value; if (f.required) f.setAttribute("aria-invalid", f.value.trim() ? "false" : "true"); testa(); aggiorna(); });
      });
      el.querySelector(".voce__elimina").addEventListener("click", function () {
        if (!confirm("Togliere «" + (c.corso || "questo corso") + "» dai corsi in partenza?")) return;
        stato.corsi.corsi = stato.corsi.corsi.filter(function (x) { return x !== c; }); disegnaCorsi(); aggiorna(); $("#nuovo-corso").focus();
      });
      testa(); box.appendChild(el);
      if (c._uid === apriUid) { el.open = true; el.querySelector("[data-k=corso]").focus(); }
    });
  }
  $("#nuovo-corso").addEventListener("click", function () {
    var c = { _uid: uid(), corso: "", inizio: "", dove: "", testo: "", costo: "", posti: "" };
    stato.corsi.corsi.push(c); aggiorna(); disegnaCorsi(c._uid);
  });

  /* ---------- Dati del club ---------- */
  function ibanValido(v) {
    var s = String(v).replace(/\s+/g, "").toUpperCase();
    if (!/^[A-Z]{2}\d{2}[A-Z0-9]{10,30}$/.test(s)) return false;
    var r = (s.slice(4) + s.slice(0, 4)).replace(/[A-Z]/g, function (l) { return l.charCodeAt(0) - 55; }), resto = 0;
    for (var i = 0; i < r.length; i++) resto = (resto * 10 + +r[i]) % 97;
    return resto === 1;
  }
  function montaClub() {
    var box = $("#campi-club"), dubbi = stato.club.da_confermare || (stato.club.da_confermare = []);
    CLUB.forEach(function (d) {
      if (d.length === 1) { var g = document.createElement("h2"); g.className = "gruppo"; g.textContent = d[0]; box.appendChild(g); return; }
      var k = d[0], tipo = d[2] || "text", w = document.createElement("div"); w.className = "campo-club";
      var lab = document.createElement("label"); lab.className = "campo"; lab.textContent = d[1];
      var inp = document.createElement("input"); inp.type = tipo === "date" ? "date" : (tipo === "number" ? "text" : tipo);
      if (tipo === "number") inp.inputMode = "decimal";
      inp.id = "club-" + k; inp.value = stato.club[k] == null ? "" : String(stato.club[k]);
      if (d[3]) inp.placeholder = d[3];
      lab.appendChild(inp); w.appendChild(lab);
      var aiuto = document.createElement("small"); aiuto.className = "aiuto"; aiuto.id = "aiuto-" + k; lab.appendChild(aiuto);
      inp.setAttribute("aria-describedby", aiuto.id);
      function controlla() {
        var v = inp.value.trim(), msg = "";
        if (!v) msg = "Vuoto: sul sito compare «Da completare».";
        else if (tipo === "email" && !/^[^@\s]+@[^@\s]+\.[a-z]{2,}$/i.test(v)) msg = "Non sembra un indirizzo email.";
        else if (tipo === "url" && !/^https:\/\//.test(v)) msg = "Deve cominciare con https://";
        else if (tipo === "number" && isNaN(Number(v.replace(",", ".")))) msg = "Scrivi solo il numero.";
        else if (k === "iban" && !ibanValido(v)) msg = "L'IBAN non torna: controlla le cifre.";
        aiuto.textContent = msg;
        inp.setAttribute("aria-invalid", msg && v ? "true" : "false");
      }
      inp.addEventListener("input", function () {
        var v = inp.value.trim();
        stato.club[k] = !v ? null : tipo === "number" ? (isNaN(Number(v.replace(",", "."))) ? v : Number(v.replace(",", "."))) : v;
        controlla(); aggiorna();
      });
      controlla();
      var sp = document.createElement("label"); sp.className = "spunta";
      var cb = document.createElement("input"); cb.type = "checkbox"; cb.checked = dubbi.indexOf(k) >= 0;
      cb.addEventListener("change", function () {
        var l = stato.club.da_confermare.filter(function (x) { return x !== k; });
        if (cb.checked) l.push(k);
        stato.club.da_confermare = l; aggiorna();
      });
      sp.appendChild(cb); sp.appendChild(document.createTextNode(" Da confermare"));
      w.appendChild(sp); box.appendChild(w);
    });
  }

  /* ---------- Riepilogo e controlli prima di pubblicare ---------- */
  function controlli() {
    var errori = [], avvisi = [];
    stato.eventi.eventi.forEach(function (e) {
      var r = erroriEvento(e);
      if (r.length) errori.push(["sez-eventi", "Appuntamento «" + (e.titolo || "senza titolo") + "»: " + r.join(", ") + "."]);
    });
    stato.corsi.corsi.forEach(function (c) { if (!pulito(c.corso)) errori.push(["sez-corsi", "C'è un corso senza nome."]); });
    var a = stato.avviso;
    if (a.testo && a.testo.length > 160) errori.push(["sez-avviso", "L'avviso supera i 160 caratteri."]);
    if (a.testo && a.fino_al && a.fino_al < oggiISO()) avvisi.push("L'avviso ha una data già passata: non si vedrà.");
    if (a.testo && !a.fino_al) avvisi.push("L'avviso non ha una data di fine: resterà finché non lo togli.");
    if (a.link && a.link.indexOf("#") > 0 && a.link.indexOf("uscite.html#") === 0) {
      var id = a.link.split("#")[1];
      if (!stato.eventi.eventi.some(function (e) { return e.id === id && !passato(e.inizio); })) avvisi.push("L'avviso punta a un appuntamento che non c'è più (" + id + ").");
    }
    if (stato.club.iban && !ibanValido(stato.club.iban)) errori.push(["sez-club", "L'IBAN non è valido."]);
    return { errori: errori, avvisi: avvisi };
  }
  function riepilogo() {
    var c = cambiati(), k = controlli(), box = $("#riepilogo"), err = $("#errori");
    box.replaceChildren(); err.replaceChildren();
    var h = document.createElement("h2"); box.appendChild(h);
    var ul = document.createElement("ul");
    var nomi = { avviso: "Avviso in cima", eventi: "Appuntamenti", corsi: "Corsi in partenza", club: "Dati del club" };
    c.file.forEach(function (n) { var li = document.createElement("li"); li.textContent = nomi[n] + " (dati/" + n + ".json)"; ul.appendChild(li); });
    Object.keys(immagini).forEach(function (u) {
      var e = stato.eventi.eventi.filter(function (x) { return x._uid === u; })[0];
      if (!e) return;
      var li = document.createElement("li"); li.textContent = "Locandina nuova: " + percorsoLocandina(e); ul.appendChild(li);
    });
    k.avvisi.forEach(function (t) { var li = document.createElement("li"); li.textContent = "Attenzione: " + t; ul.appendChild(li); });
    h.textContent = ul.children.length ? "Da pubblicare" : "Niente da pubblicare: il sito è aggiornato.";
    if (ul.children.length) box.appendChild(ul);
    if (k.errori.length) {
      var p = document.createElement("p"); p.textContent = "Prima di pubblicare sistema:"; err.appendChild(p);
      var ue = document.createElement("ul");
      k.errori.forEach(function (x) {
        var li = document.createElement("li"), a = document.createElement("a"); a.href = "#" + x[0].slice(4); a.textContent = x[1];
        a.addEventListener("click", function (ev) { ev.preventDefault(); apri(x[0], true); });
        li.appendChild(a); ue.appendChild(li);
      });
      err.appendChild(ue);
    }
    var vuoto = !c.file.length && !c.immagini;
    $("#scarica-zip").disabled = vuoto || k.errori.length > 0;
    $("#pubblica-gh").disabled = vuoto || k.errori.length > 0;
  }

  /* ---------- File da pubblicare ---------- */
  function daDataURL(u) {
    var b = atob(u.split(",")[1]), a = new Uint8Array(b.length);
    for (var i = 0; i < b.length; i++) a[i] = b.charCodeAt(i);
    return a;
  }
  function pacchetto() {
    var c = cambiati(), lista = [], enc = new TextEncoder();
    c.file.forEach(function (n) { lista.push({ percorso: "dati/" + n + ".json", dati: enc.encode(c.testi[n]) }); });
    Object.keys(immagini).forEach(function (u) {
      var e = stato.eventi.eventi.filter(function (x) { return x._uid === u; })[0];
      if (!e) return;
      var p = percorsoLocandina(e);
      if (immagini[u].indexOf("data:image/jpeg") === 0) p = p.replace(/\.webp$/, ".jpg");
      lista.push({ percorso: p, dati: daDataURL(immagini[u]) });
    });
    return { lista: lista, testi: c.testi };
  }

  /* ZIP senza compressione: abbastanza per pochi file piccoli, e si apre ovunque */
  var CRC = (function () { var t = new Uint32Array(256); for (var n = 0; n < 256; n++) { var c = n; for (var k = 0; k < 8; k++) c = c & 1 ? 0xEDB88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; } return t; })();
  function crc32(a) { var c = 0xFFFFFFFF; for (var i = 0; i < a.length; i++) c = CRC[(c ^ a[i]) & 0xFF] ^ (c >>> 8); return (c ^ 0xFFFFFFFF) >>> 0; }
  function zip(lista) {
    var parti = [], centrale = [], pos = 0, enc = new TextEncoder(), d = new Date();
    var ora = (d.getHours() << 11) | (d.getMinutes() << 5) | (d.getSeconds() >> 1);
    var giorno = ((d.getFullYear() - 1980) << 9) | ((d.getMonth() + 1) << 5) | d.getDate();
    lista.forEach(function (f) {
      var nome = enc.encode(f.percorso), crc = crc32(f.dati), n = f.dati.length;
      var l = new DataView(new ArrayBuffer(30));
      l.setUint32(0, 0x04034b50, true); l.setUint16(4, 20, true); l.setUint16(6, 0x0800, true); l.setUint16(8, 0, true);
      l.setUint16(10, ora, true); l.setUint16(12, giorno, true); l.setUint32(14, crc, true); l.setUint32(18, n, true); l.setUint32(22, n, true);
      l.setUint16(26, nome.length, true); l.setUint16(28, 0, true);
      parti.push(new Uint8Array(l.buffer), nome, f.dati);
      var c = new DataView(new ArrayBuffer(46));
      c.setUint32(0, 0x02014b50, true); c.setUint16(4, 20, true); c.setUint16(6, 20, true); c.setUint16(8, 0x0800, true); c.setUint16(10, 0, true);
      c.setUint16(12, ora, true); c.setUint16(14, giorno, true); c.setUint32(16, crc, true); c.setUint32(20, n, true); c.setUint32(24, n, true);
      c.setUint16(28, nome.length, true); c.setUint32(42, pos, true);
      centrale.push(new Uint8Array(c.buffer), nome);
      pos += 30 + nome.length + n;
    });
    var lung = centrale.reduce(function (s, p) { return s + p.length; }, 0), fine = new DataView(new ArrayBuffer(22));
    fine.setUint32(0, 0x06054b50, true); fine.setUint16(8, lista.length, true); fine.setUint16(10, lista.length, true);
    fine.setUint32(12, lung, true); fine.setUint32(16, pos, true);
    return new Blob(parti.concat(centrale, [new Uint8Array(fine.buffer)]), { type: "application/zip" });
  }

  $("#scarica-zip").addEventListener("click", function () {
    var p = pacchetto(), a = document.createElement("a");
    a.href = URL.createObjectURL(zip(p.lista));
    a.download = "gsf-aggiornamento-" + oggiISO() + ".zip";
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    var mod = $("#sez-salva .modo"), gia = mod.querySelector(".fatto");
    if (!gia) {
      gia = document.createElement("div"); gia.className = "fatto";
      var t = document.createElement("p"); t.textContent = "Quando hai caricato i file sul server, segnalo qui: le modifiche diventano la nuova base e la bozza si svuota.";
      var b = document.createElement("button"); b.type = "button"; b.className = "tasto"; b.textContent = "Ho caricato i file";
      b.addEventListener("click", function () { segnaPubblicato(p.testi); gia.remove(); });
      gia.appendChild(t); gia.appendChild(b); mod.appendChild(gia);
    }
    annuncia("Pacchetto scaricato: ora caricalo sul server", "modificato");
  });

  function segnaPubblicato(t) {
    stato.eventi.eventi.forEach(function (e) {
      if (immagini[e._uid]) { e.locandina = percorsoLocandina(e); delete immagini[e._uid]; }
      e._nuovo = false; avvio[e._uid] = JSON.stringify(pulisci(e));
    });
    immagini = {};
    originale = testi();
    disegnaEventi(); aggiorna(); riepilogo();
    annuncia("Pubblicato");
  }

  /* ---------- GitHub: un solo commit con tutti i file ---------- */
  function b64(u8) { var s = ""; for (var i = 0; i < u8.length; i += 0x8000) s += String.fromCharCode.apply(null, u8.subarray(i, i + 0x8000)); return btoa(s); }
  $("#gh-token").value = sessionStorage.getItem("gsf-gh-token") || "";
  $("#pubblica-gh").addEventListener("click", function () {
    var repo = $("#gh-repo").value.trim(), ramo = $("#gh-ramo").value.trim() || "main", token = $("#gh-token").value.trim();
    var msg = $("#gh-messaggio").value.trim() || "Aggiornamento dei contenuti dal pannello di amministrazione";
    if (!/^[\w.-]+\/[\w.-]+$/.test(repo)) { annuncia("Scrivi il repository come proprietario/nome.", "errore"); $("#gh-repo").focus(); return; }
    if (!token) { annuncia("Serve il token di GitHub.", "errore"); $("#gh-token").focus(); return; }
    sessionStorage.setItem("gsf-gh-token", token);
    var api = "https://api.github.com/repos/" + repo + "/git/";
    function gh(metodo, url, corpo) {
      return fetch(api + url, { method: metodo, headers: { Authorization: "Bearer " + token, Accept: "application/vnd.github+json", "X-GitHub-Api-Version": "2022-11-28" },
        body: corpo ? JSON.stringify(corpo) : undefined }).then(function (r) {
        if (r.ok) return r.json();
        return r.json().catch(function () { return {}; }).then(function (j) {
          var spiega = r.status === 401 ? "il token non è valido o è scaduto" : r.status === 403 ? "il token non ha il permesso di scrittura" :
            r.status === 404 ? "repository o ramo non trovato (o il token non lo vede)" : r.status === 409 || r.status === 422 ? "qualcuno ha pubblicato nel frattempo: ricarica la pagina e riprova" : (j.message || "errore " + r.status);
          throw new Error(spiega);
        });
      });
    }
    var p = pacchetto(), bottone = $("#pubblica-gh"), padre;
    bottone.disabled = true; annuncia("Pubblicazione in corso…");
    gh("GET", "ref/heads/" + encodeURIComponent(ramo)).then(function (ref) {
      padre = ref.object.sha;
      return gh("GET", "commits/" + padre);
    }).then(function (commit) {
      return Promise.all(p.lista.map(function (f) {
        return gh("POST", "blobs", { content: b64(f.dati), encoding: "base64" }).then(function (b) { return { path: f.percorso, mode: "100644", type: "blob", sha: b.sha }; });
      })).then(function (voci) { return gh("POST", "trees", { base_tree: commit.tree.sha, tree: voci }); });
    }).then(function (albero) {
      return gh("POST", "commits", { message: msg, tree: albero.sha, parents: [padre] });
    }).then(function (nuovo) {
      return gh("PATCH", "refs/heads/" + encodeURIComponent(ramo), { sha: nuovo.sha }).then(function () { return nuovo; });
    }).then(function (nuovo) {
      segnaPubblicato(p.testi);
      $("#gh-messaggio").value = "";
      annuncia("Pubblicato su GitHub (" + nuovo.sha.slice(0, 7) + "). Il sito si aggiorna in qualche minuto.");
    }).catch(function (err) {
      annuncia("Non pubblicato: " + err.message + ".", "errore"); bottone.disabled = false;
    });
  });

  $("#annulla-tutto").addEventListener("click", function () {
    if (!confirm("Buttare via tutte le modifiche non pubblicate e tornare ai dati online?")) return;
    scarta = true; localStorage.removeItem(BOZZA); location.reload();
  });
  var scarta = false;
  window.addEventListener("beforeunload", function () { if (!scarta && stato) salvaBozza(); });
  window.addEventListener("hashchange", function () {
    var id = "sez-" + location.hash.slice(1);
    if (document.getElementById(id) && stato) apri(id);
  });

  /* ---------- Avvio ---------- */
  Promise.all(FILE.map(function (n) {
    return fetch("../dati/" + n + ".json", { cache: "no-cache" }).then(function (r) { if (!r.ok) throw new Error(n); return r.text(); });
  })).then(function (t) {
    var dati = {};
    FILE.forEach(function (n, i) { dati[n] = JSON.parse(t[i]); });
    stato = dati;
    stato.eventi.eventi = stato.eventi.eventi || []; stato.corsi.corsi = stato.corsi.corsi || [];
    stato.eventi.eventi.forEach(function (e) { e._uid = uid(); });
    stato.corsi.corsi.forEach(function (c) { c._uid = uid(); });
    originale = testi(); // la stessa forma che produrrà il salvataggio
    var bozza = null;
    try { bozza = JSON.parse(localStorage.getItem(BOZZA)); } catch (e) {}
    var ripresa = false;
    if (bozza && bozza.stato) {
      var cambiatoOnline = FILE.some(function (n) { return bozza.base[n] !== originale[n]; });
      if (!cambiatoOnline || confirm("C'è una bozza non pubblicata del " + new Date(bozza.quando).toLocaleString("it-IT") +
        ", ma nel frattempo i dati online sono cambiati. Riprendere la bozza? (Annulla = parti dai dati online)")) {
        var base = stato;
        stato = bozza.stato; immagini = bozza.immagini || {}; ripresa = true;
        base.eventi.eventi.forEach(function (e) { avvio[e.id] = JSON.stringify(pulisci(e)); });
        stato.eventi.eventi.forEach(function (e) { var a = avvio[e.id]; delete avvio[e.id]; if (!e._nuovo && a) avvio[e._uid] = a; });
      } else localStorage.removeItem(BOZZA);
    }
    if (!ripresa) stato.eventi.eventi.forEach(function (e) { avvio[e._uid] = JSON.stringify(pulisci(e)); });
    montaAvviso(); disegnaEventi(); disegnaCorsi(); montaClub(); aggiorna();
    if (ripresa) annuncia("Ripresa la bozza non pubblicata", "modificato");
    var h = location.hash.slice(1); apri(document.getElementById("sez-" + h) ? "sez-" + h : "sez-avviso");
  }).catch(function (err) {
    annuncia("Non riesco a leggere i dati del sito (" + err.message + "). Apri questa pagina dal sito, non dal disco.", "errore");
  });
})();
