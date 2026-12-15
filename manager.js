// =====================================================================
//  MODO MANAGER — Liga Combate
//
//  Archivo independiente: no toca nada de app.js. Si esto falla,
//  Liga Combate sigue funcionando exactamente igual.
//
//  Parte 1: selector de modo y creación del peleador.
// =====================================================================
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";
import { Pelea, ESQUINAS, aplicarCorte, riesgoPesaje } from "./motor.js";

const SUPABASE_URL = "https://bleemrijqpdzpjvaamiv.supabase.co";
const SUPABASE_KEY = "sb_publishable_hbuEsmva8RP5h54K-b7EzQ_xBtqXdjP";
// Sin opciones de auth a propósito: así usa la misma sesión que app.js
// y no te pide iniciar sesión otra vez al cambiar de modo.
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

const $ = s => document.querySelector(s);
const esc = s => String(s == null ? "" : s).replace(/[&<>"']/g,
  c => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

// ---------------------------------------------------------------- reglas
const CREDITOS = 350;
const PRECIO = { tecnica: 1.40, lucha: 1.10, pegada: 1.10, suelo: 0.70, cardio: 0.70 };
const ATRIB = [
  ["pegada",  "Pegada",  "Cuánto daño hace cuando conecta"],
  ["tecnica", "Técnica", "Acierta más y le aciertan menos"],
  ["lucha",   "Lucha",   "Derriba y evita que le derriben"],
  ["suelo",   "Suelo",   "Controla y somete en el suelo"],
  ["cardio",  "Cardio",  "Aguanta el ritmo hasta el final"],
];
const MIN_AT = 35, MAX_AT = 85;

const CATEGORIAS = [
  ["mosca",  "Mosca",   57],
  ["pluma",  "Pluma",   66],
  ["ligero", "Ligero",  70],
  ["welter", "Wélter",  77],
  ["medio",  "Medio",   84],
  ["pesado", "Pesado", 120],
];

const S = { uid: null, modo: null, peleador: null, cargando: true };

// ---------------------------------------------------------------- estilo
// El estilo sale del reparto: más pie que suelo = más pegador.
function estiloDe(a) {
  const pie = a.pegada + a.tecnica, suelo = a.lucha + a.suelo;
  return Math.max(0.10, Math.min(0.90, 0.5 + (pie - suelo) / 160));
}
function estiloNombre(e) {
  if (e >= 0.68) return "Pegador";
  if (e >= 0.56) return "Más de pie";
  if (e > 0.44)  return "Equilibrado";
  if (e > 0.32)  return "Más de suelo";
  return "Luchador";
}
const coste = a => ATRIB.reduce((t, [k]) => t + PRECIO[k] * a[k], 0);

// ---------------------------------------------------------------- estilos CSS
function meteEstilos() {
  if ($("#mgrCss")) return;
  const st = document.createElement("style");
  st.id = "mgrCss";
  st.textContent = `
#mgr{display:none;max-width:720px;margin:0 auto;padding:12px 12px 90px}
#mgr.on{display:block}
.mgr-top{display:flex;align-items:center;gap:10px;margin-bottom:14px}
.mgr-top h2{font-size:19px;flex:1;margin:0}
.mgr-volver{background:none;border:1px solid var(--line,#262a36);border-radius:9px;
  padding:5px 9px;font-size:11.5px;font-weight:700;color:var(--tx2,#9aa3b2);flex:none}
.mgr-pick{position:fixed;inset:0;z-index:200;background:var(--bg,#0b0d12);
  display:flex;flex-direction:column;justify-content:center;gap:14px;padding:24px}
.mgr-pick .tt{text-align:center;margin-bottom:6px}
.mgr-pick .tt h2{font-size:25px;margin:0 0 6px}
.mgr-pick .tt p{font-size:13.5px;color:var(--tx2,#9aa3b2);margin:0}
.mgr-card{width:100%;max-width:420px;margin:0 auto;text-align:left;
  background:var(--card,#161922);border:1px solid var(--line,#262a36);
  border-radius:16px;padding:17px 18px}
.mgr-card b{display:block;font-size:16.5px;margin-bottom:5px}
.mgr-card span{font-size:13px;color:var(--tx2,#9aa3b2);line-height:1.45}
.mgr-card:active{border-color:var(--acc,#c3f53c)}
.mgr-bar{height:7px;border-radius:5px;background:var(--line,#262a36);overflow:hidden;margin-top:6px}
.mgr-bar i{display:block;height:100%;background:var(--acc,#c3f53c);transition:width .15s}
.mgr-at{margin-bottom:13px}
.mgr-at .l{display:flex;align-items:baseline;gap:8px;font-size:13.5px;margin-bottom:3px}
.mgr-at .l b{font-size:14px}
.mgr-at .l span{color:var(--tx3,#6b7384);font-size:11.5px;flex:1}
.mgr-at .l i{font-style:normal;font-variant-numeric:tabular-nums;font-weight:700;font-size:15px}
.mgr-at input[type=range]{width:100%;accent-color:var(--acc,#c3f53c)}
.mgr-at .pr{font-size:11px;color:var(--tx3,#6b7384)}
.mgr-cred{position:sticky;top:0;z-index:5;background:var(--bg,#0b0d12);
  padding:9px 0 11px;margin-bottom:4px}
.mgr-cred .n{display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:2px}
.mgr-cred .n b{font-variant-numeric:tabular-nums}
.mgr-cred.mal .n b{color:var(--red,#ef4444)}
.mgr-pill{display:inline-block;background:var(--line,#262a36);border-radius:999px;
  padding:3px 10px;font-size:12px;font-weight:600;margin-right:6px}
.mgr-cat{display:flex;flex-wrap:wrap;gap:6px}
.mgr-cat button{background:var(--card,#161922);border:1px solid var(--line,#262a36);
  border-radius:10px;padding:7px 11px;font-size:12.5px;font-weight:600;color:var(--tx2,#9aa3b2)}
.mgr-cat button[aria-pressed=true]{border-color:var(--acc,#c3f53c);color:var(--acc,#c3f53c)}
.mgr-nota{font-size:12.5px;color:var(--tx3,#6b7384);line-height:1.5;margin-top:5px}
#mgrModo{background:none;border:1px solid var(--line,#262a36);border-radius:9px;
  padding:5px 9px;font-size:11.5px;font-weight:700;color:var(--tx2,#9aa3b2);flex:none}
`;
  document.head.appendChild(st);
}

// ---------------------------------------------------------------- armazón
function contenedor() {
  let c = $("#mgr");
  if (!c) {
    c = document.createElement("div");
    c.id = "mgr";
    document.body.insertBefore(c, document.querySelector("nav.nav") || null);
  }
  return c;
}

function muestraModo(modo) {
  S.modo = modo;
  try { localStorage.setItem("lc_modo", modo); } catch (e) {}
  const app = $("#app"), nav = document.querySelector("nav.nav"), mgr = contenedor();
  const esMgr = modo === "manager";
  if (app) app.classList.toggle("hide", esMgr);
  if (nav) nav.classList.toggle("hide", esMgr);
  const ligaTop = document.querySelector("header.top:not(#mgrTop)");
  if (ligaTop) ligaTop.style.display = esMgr ? "none" : "";
  barraMgr().style.display = esMgr ? "" : "none";
  mgr.classList.toggle("on", esMgr);
  const esc_ = $("#mgrEscape");
  if (esc_) esc_.style.display = esMgr ? "" : "none";
  if (esMgr) { window.scrollTo(0, 0); pinta(); }
}

// La barra de arriba del manager: su nombre, su escalón y SU dinero.
// La de Liga Combate se esconde, que enseñaba el saldo de las apuestas.
function barraMgr() {
  let h = document.getElementById("mgrTop");
  if (h) return h;
  h = document.createElement("header");
  h.className = "top";
  h.id = "mgrTop";
  h.style.display = "none";
  h.innerHTML = '<div class="top-in">' +
    '<div class="logo"><span class="gl" style="font-size:16px;line-height:30px;text-align:center">🏆</span>' +
    '<span style="min-width:0"><b id="mgHdNom">Manager</b><small id="mgHdEsc">—</small></span></div>' +
    '<div class="purse"><div class="v num" id="mgHdDin">—</div><div class="l">en el gimnasio</div></div>' +
    '<button class="mgr-volver" id="mgrSalir" style="margin-left:8px">LIGA COMBATE</button></div>';
  document.body.insertBefore(h, document.body.firstChild);
  h.querySelector("#mgrSalir").onclick = () => muestraModo("liga");
  return h;
}

function refrescaBarra(p, car, gim) {
  barraMgr();
  const n = $("#mgHdNom"), e = $("#mgHdEsc"), d = $("#mgHdDin");
  if (n) n.textContent = p ? p.nombre : "Manager";
  if (e) e.textContent = car ? ESCALERA[car.escalon][0] : "sin peleador";
  if (d) d.textContent = gim ? (gim.dinero || 0) + " €" : "—";
}

// Botón para cambiar de modo, metido en la cabecera de Liga Combate.
function meteBotonModo() {
  if ($("#mgrModo")) return;
  const top = document.querySelector(".top-in");
  if (!top) return;
  const b = document.createElement("button");
  b.id = "mgrModo";
  b.textContent = "MANAGER";
  b.onclick = () => muestraModo("manager");
  top.appendChild(b);
}

function pantallaModo() {
  const d = document.createElement("div");
  d.className = "mgr-pick";
  d.innerHTML =
    '<div class="tt"><h2>¿A qué juegas hoy?</h2><p>Puedes cambiar cuando quieras.</p></div>' +
    '<button class="mgr-card" data-m="liga"><b>🥊 Liga Combate</b>' +
    '<span>Apuestas sobre peleas reales de UFC y WOW, con tus amigos.</span></button>' +
    '<button class="mgr-card" data-m="manager"><b>🏆 Modo Manager</b>' +
    '<span>Tu propio peleador, del gimnasio de barrio a lo más alto. En solitario.</span></button>';
  d.querySelectorAll("[data-m]").forEach(b => b.onclick = () => {
    d.remove();
    muestraModo(b.dataset.m);
  });
  document.body.appendChild(d);
}

// ---------------------------------------------------------------- datos
async function cargar() {
  S.cargando = true;
  const { data, error } = await sb
    .from("mgr_peleadores")
    .select("*, mgr_carreras(*)")
    .eq("usuario_id", S.uid)
    .eq("estado", "activo")
    .maybeSingle();
  S.cargando = false;
  if (error && error.code !== "PGRST116") { S.error = error.message; return; }
  S.peleador = data || null;
}

// ---------------------------------------------------------------- pintar
function pinta() {
  const c = contenedor();
  if (S.cargando) { c.innerHTML = '<div class="sk"></div><div class="sk"></div>'; return; }
  if (S.error) {
    c.innerHTML = cabecera("Vaya") +
      '<div class="box"><div style="font-size:13.5px;color:var(--tx2)">' + esc(S.error) + '</div></div>';
    cableaSalir();
    return;
  }
  if (!S.peleador) { refrescaBarra(null, null, S.gimnasio); return pintaCreacion(c); }
  pintaCarrera(c);
}

function cabecera(titulo) {
  return '<div class="mgr-top"><h2>' + esc(titulo) + '</h2></div>';
}
function cableaSalir() {
  const b = $("#mgrSalir");
  if (b) b.onclick = () => muestraModo("liga");
  if (b) { const v = $("#mgrEscape"); if (v) v.remove(); return; }
  if (!$("#mgrEscape")) {
    const e = document.createElement("button");
    e.id = "mgrEscape";
    e.textContent = "Volver a Liga Combate";
    e.style.cssText = "position:fixed;left:12px;right:12px;bottom:14px;z-index:150;" +
      "padding:11px;border-radius:12px;border:1px solid var(--line,#262a36);" +
      "background:rgba(11,13,18,.92);color:var(--tx2,#9aa3b2);font-size:12.5px;font-weight:600";
    e.onclick = () => muestraModo("liga");
    document.body.appendChild(e);
  }
  $("#mgrEscape").style.display = "";
}

// ------------------------------------------------- creación del peleador
function pintaCreacion(c) {
  // el mentón no se compra: viene dado, como la altura
  const menton = S.mentonRodado || (S.mentonRodado = 48 + Math.floor(Math.random() * 38));
  const a = S.nuevo || (S.nuevo = { pegada: 60, tecnica: 60, lucha: 60, suelo: 55, cardio: 55 });
  const cat = S.cat || (S.cat = "welter");
  const peso = S.peso || (S.peso = 79);

  let h = cabecera("Tu peleador");
  h += '<div class="box" style="margin-bottom:12px">' +
    '<div class="fld"><label>Nombre</label><input id="mgNom" maxlength="40" placeholder="Nombre y apellido"></div>' +
    '<div class="fld"><label>Apodo (opcional)</label><input id="mgApo" maxlength="30" placeholder="El Chaval"></div>' +
    '</div>';

  // --- peso y categoría
  h += '<div class="box" style="margin-bottom:12px">' +
    '<div class="mgr-at"><div class="l"><b>Peso natural</b><span>lo que pesa sin hacer dieta</span>' +
    '<i id="mgPesoV">' + peso + ' kg</i></div>' +
    '<input type="range" id="mgPeso" min="56" max="110" step="1" value="' + peso + '"></div>' +
    '<div style="font-size:13px;color:var(--tx2);margin:2px 0 7px">¿En qué categoría peleas?</div>' +
    '<div class="mgr-cat" id="mgCats"></div>' +
    '<div class="mgr-nota" id="mgCorte"></div></div>';

  // --- atributos
  h += '<div class="box">' +
    '<div class="mgr-cred" id="mgCred"></div><div id="mgAtribs"></div>' +
    '<div class="mgr-nota" style="margin:10px 0 14px">' +
    '<b style="color:var(--tx2)">Mentón ' + menton + '</b> — no se compra, viene con el peleador. ' +
    'Es lo que aguanta antes de que el árbitro pare la pelea.</div>' +
    '<button class="btn" id="mgCrear">Empezar la carrera</button>' +
    '<div class="err hide" id="mgErr" style="margin-top:10px"></div></div>';

  c.innerHTML = h;
  cableaSalir();

  const pintaCats = () => {
    $("#mgCats").innerHTML = CATEGORIAS.map(([k, n, lim]) =>
      '<button data-c="' + k + '" aria-pressed="' + (k === S.cat) + '"' +
      (S.peso < lim - 9 || S.peso > lim + 14 ? ' disabled style="opacity:.35"' : '') +
      '>' + n + ' <span style="opacity:.6">' + (lim === 120 ? "+93" : lim) + '</span></button>').join("");
    $("#mgCats").querySelectorAll("[data-c]").forEach(b => b.onclick = () => {
      S.cat = b.dataset.c; pintaCats(); pintaCorte();
    });
  };
  const pintaCorte = () => {
    const lim = (CATEGORIAS.find(x => x[0] === S.cat) || [])[2] || 77;
    const kg = Math.max(0, S.peso - lim);
    let t;
    if (lim === 120) t = "En pesado no se corta: peleas con lo que pesas.";
    else if (kg <= 0) t = "No cortas nada. Serás de los pequeños de la categoría.";
    else if (kg <= 2) t = "Cortas " + kg + " kg. Sin penalización.";
    else if (kg <= 6) t = "Cortas " + kg + " kg: pegarás más fuerte, pero llegarás con menos fuelle.";
    else t = "Cortas " + kg + " kg. Ventaja de tamaño grande, pero te vacías y puedes no dar el peso.";
    $("#mgCorte").textContent = t;
  };
  const pintaAtribs = () => {
    $("#mgAtribs").innerHTML = ATRIB.map(([k, nom, desc]) =>
      '<div class="mgr-at"><div class="l"><b>' + nom + '</b><span>' + desc + '</span>' +
      '<i id="mgV' + k + '">' + a[k] + '</i></div>' +
      '<input type="range" data-a="' + k + '" min="' + MIN_AT + '" max="' + MAX_AT +
      '" value="' + a[k] + '">' +
      '<div class="pr">' + PRECIO[k].toFixed(2).replace(".", ",") + ' créditos por punto</div></div>').join("");
    $("#mgAtribs").querySelectorAll("[data-a]").forEach(inp => inp.oninput = () => {
      const k = inp.dataset.a, v = parseInt(inp.value, 10);
      const otros = coste(a) - PRECIO[k] * a[k];
      const max = Math.floor((CREDITOS - otros) / PRECIO[k]);
      a[k] = Math.min(v, Math.max(MIN_AT, max));
      if (a[k] !== v) inp.value = a[k];
      $("#mgV" + k).textContent = a[k];
      pintaCred();
    });
  };
  const pintaCred = () => {
    const g = coste(a), queda = CREDITOS - g;
    const e = estiloDe(a);
    $("#mgCred").className = "mgr-cred" + (queda < 0 ? " mal" : "");
    $("#mgCred").innerHTML =
      '<div class="n"><span>Créditos</span><b>' + Math.round(g) + ' / ' + CREDITOS + '</b></div>' +
      '<div class="mgr-bar"><i style="width:' + Math.min(100, 100 * g / CREDITOS) + '%"></i></div>' +
      '<div style="margin-top:7px"><span class="mgr-pill">' + estiloNombre(e) + '</span>' +
      '<span style="font-size:12px;color:var(--tx3)">te quedan ' + Math.round(queda) + '</span></div>';
  };

  pintaCats(); pintaCorte(); pintaAtribs(); pintaCred();

  $("#mgPeso").oninput = e => {
    S.peso = parseInt(e.target.value, 10);
    $("#mgPesoV").textContent = S.peso + " kg";
    const lim = (CATEGORIAS.find(x => x[0] === S.cat) || [])[2] || 77;
    if (S.peso < lim - 9 || S.peso > lim + 14) {
      const mejor = CATEGORIAS.filter(x => S.peso >= x[2] - 9 && S.peso <= x[2] + 14)[0];
      if (mejor) S.cat = mejor[0];
    }
    pintaCats(); pintaCorte();
  };

  $("#mgCrear").onclick = () => crear(a, menton);
}

async function crear(a, menton) {
  const err = $("#mgErr"), btn = $("#mgCrear");
  const di = m => { err.textContent = m; err.classList.remove("hide"); };
  const nombre = String($("#mgNom").value || "").trim();
  if (nombre.length < 2) return di("Ponle un nombre a tu peleador.");
  if (coste(a) > CREDITOS) return di("Te has pasado de créditos.");

  btn.disabled = true; err.classList.add("hide");
  const fila = {
    usuario_id: S.uid,
    nombre,
    apodo: String($("#mgApo").value || "").trim() || null,
    pegada: a.pegada, tecnica: a.tecnica, lucha: a.lucha,
    suelo: a.suelo, cardio: a.cardio, menton,
    peso_natural: S.peso,
    categoria: S.cat,
    estilo: Math.round(estiloDe(a) * 100) / 100,
  };
  const { data: p, error } = await sb.from("mgr_peleadores").insert(fila).select().single();
  if (error) { btn.disabled = false; return di("No se pudo crear: " + error.message); }

  const { error: e2 } = await sb.from("mgr_carreras").insert({ peleador_id: p.id });
  if (e2) { btn.disabled = false; return di("Se creó el peleador pero no la carrera: " + e2.message); }

  await sb.rpc("mgr_mi_gimnasio");
  S.nuevo = null; S.mentonRodado = null;
  await cargar();
  pinta();
}

// ------------------------------------------------- carrera (de momento, resumen)
// =====================================================================
//  PARTE 2: la escalera, las ofertas, el corte de peso y la pelea
// =====================================================================

// escalón: nombre, fuerza media del rival, victorias para subir, bolsa al ganar
const ESCALERA = [
  ["Gimnasio de barrio", 330, 2,  10, 2],
  ["Veladas locales",    368, 3,  25, 3],
  ["Promotora regional", 402, 3,  45, 3],
  ["Promotora nacional", 440, 3,  80, 3],
  ["La antesala",        478, 2, 150, 3],
  ["La grande",          508, 4, 300, 3],
];
const COSTE_PUNTO = 45;     // lo que cuesta subir un punto con dinero
const TOPE_COMPRA = 2;      // puntos que puedes comprar por pelea
const TOPE_ATRIB = 95;      // ningún atributo pasa de aquí

// Las sesiones de campamento. El sparring da más, pero puede salirte cara.
const SESIONES = {
  tecnica:  { et: "Técnica",  base: 2, dice: "Pulir lo que ya sabe hacer", riesgo: 0,
              campos: ["tecnica", "suelo", "lucha"] },
  fisico:   { et: "Físico",   base: 2, dice: "Correr, pesas y aguantar",   riesgo: 0,
              campos: ["cardio", "pegada"] },
  sparring: { et: "Sparring", base: 4, dice: "Lo que más sube, y lo que más duele", riesgo: 0.20,
              campos: ["pegada", "tecnica", "lucha", "suelo", "cardio"] },
};
const rendimiento = (base, nivelEnt) => Math.max(1, Math.round(base * (1 + 0.10 * nivelEnt)));
const riesgoLesion = (tipo, nivelInst) =>
  Math.max(0, SESIONES[tipo].riesgo - 0.02 * nivelInst);

const TIENDA = {
  entrenadores: { et: "Entrenadores", max: 5, coste: n => 60 * (n + 1),
                  dice: n => "Cada sesión rinde un " + (10 * (n + 1)) + "% más" },
  instalaciones:{ et: "Instalaciones", max: 5, coste: n => 80 * (n + 1),
                  dice: n => "Menos lesiones" + (n + 1 >= 3 ? ", y una sesión más al día" : "") },
};
const sesionesDe = gim => 3 + ((gim.nivel_instalaciones || 0) >= 3 ? 1 : 0);

const NOMBRES = ["Marco","Dani","Iván","Hugo","Rubén","Aitor","Sergio","Nico","Bilal",
  "Tom","Kevin","Luka","Dragan","Pavel","Yusuf","Diego","Pablo","Óscar","Adrián","Mateo"];
const APELLIDOS = ["Ferreira","Kowalski","Prats","Petrov","Mendes","Osei","Varela","Nikolić",
  "Duarte","Bakker","Rossi","Colombo","Navarro","Haddad","Lindgren","Moyano","Esteche",
  "Brito","Fiore","Belk","Vasilev","Okafor"];
const rnd = n => Math.floor(Math.random() * n);
const elige = a => a[rnd(a.length)];
function gauss(med, des) {
  let u = 0, v = 0;
  while (!u) u = Math.random();
  while (!v) v = Math.random();
  return med + des * Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

// --------------------------------------------------- generar un rival
function generaRival(escalon, categoria) {
  const total = Math.max(260, Math.round(gauss(ESCALERA[escalon][1], 22)));
  const pesos = [0, 0, 0, 0, 0, 0].map(() => 0.6 + Math.random());
  const s = pesos.reduce((x, y) => x + y, 0);
  const v = pesos.map(p => Math.max(30, Math.min(92, Math.round(total * p / s))));
  const peleas = 2 + rnd(14);
  const victorias = Math.max(1, Math.round(peleas * (0.45 + Math.random() * 0.4)));
  const r = {
    nombre: elige(NOMBRES) + " " + elige(APELLIDOS),
    pegada: v[0], tecnica: v[1], lucha: v[2], suelo: v[3], cardio: v[4], menton: v[5],
    record: victorias + "-" + Math.max(0, peleas - victorias),
    categoria,
  };
  r.estilo = Math.max(0.10, Math.min(0.90,
    0.5 + ((r.pegada + r.tecnica) - (r.lucha + r.suelo)) / 160));
  return r;
}

// Lo que ves del rival: el récord, el estilo y los atributos a ojo.
const BANDAS = [[0, "muy baja"], [52, "baja"], [62, "media"], [72, "media-alta"], [82, "alta"]];
function aOjo(v) {
  const ruido = v + rnd(7) - 3;          // a ojo, no con precisión
  let et = "media";
  for (const [lim, nom] of BANDAS) if (ruido >= lim) et = nom;
  return et;
}
function fichaRival(r) {
  return '<div style="font-size:13px;color:var(--tx2);line-height:1.6">' +
    '<b style="color:var(--tx1,#e8ecf3);font-size:14.5px">' + esc(r.nombre) + '</b> · ' +
    esc(r.record) + ' · ' + estiloNombre(r.estilo) + '<br>' +
    'Pegada ' + aOjo(r.pegada) + ' · técnica ' + aOjo(r.tecnica) + '<br>' +
    'Lucha ' + aOjo(r.lucha) + ' · suelo ' + aOjo(r.suelo) + ' · cardio ' + aOjo(r.cardio) +
    '</div>';
}

// --------------------------------------------------- ofertas
async function aseguraOfertas(car, p) {
  // Cerrojo: si la pantalla se dibuja dos veces a la vez, solo se generan una vez.
  if (S.generando) return S.generando;
  const { data } = await sb.from("mgr_ofertas").select("*")
    .eq("carrera_id", car.id).order("creada", { ascending: true });
  if (data && data.length >= 3) {
    if (data.length > 3) {   // si alguna vez sobran, fuera
      await sb.from("mgr_ofertas").delete().in("id", data.slice(3).map(o => o.id));
    }
    return data.slice(0, 3);
  }
  if (data && data.length) {   // quedaron sueltas: empezamos limpio
    await sb.from("mgr_ofertas").delete().eq("carrera_id", car.id);
  }
  const base = ESCALERA[car.escalon][3];
  const filas = [
    { dura: false, mult: 0.7 },
    { dura: true,  mult: 1.4 },
    { dura: false, mult: 1.0 },
  ].map(o => {
    const r = generaRival(car.escalon + (o.dura ? 1 : 0) > 5 ? 5 : car.escalon + (o.dura ? 1 : 0),
                          p.categoria);
    return {
      carrera_id: car.id,
      rival: r,
      bolsa: Math.round(base * o.mult),
      categoria: p.categoria,
      asaltos: ESCALERA[car.escalon][4],
      titulo: false,
    };
  });
  S.generando = sb.from("mgr_ofertas").insert(filas).select()
    .then(r => (r.data || []).slice(0, 3));
  const nuevas = await S.generando;
  S.generando = null;
  return nuevas;
}

// --------------------------------------------------- pantalla de carrera
const CAT_LIM = k => (CATEGORIAS.find(x => x[0] === k) || [])[2] || 77;

// Supabase devuelve la carrera como objeto (es una por peleador), pero
// según la versión puede venir como lista. Aceptamos las dos formas.
function carreraDe(p) {
  const c = p && p.mgr_carreras;
  if (!c) return null;
  return Array.isArray(c) ? (c[0] || null) : c;
}

function barraPestanas(activa) {
  const t = [["peleas", "Peleas"], ["campamento", "Campamento"], ["gimnasio", "Gimnasio"]];
  return '<div class="seg" style="margin-bottom:10px">' + t.map(([k, n]) =>
    '<button data-tab="' + k + '" aria-pressed="' + (k === activa) + '">' + n + '</button>'
  ).join("") + '</div>';
}

function cableaPestanas(c) {
  c.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
    S.tab = b.dataset.tab;
    pinta();
  });
}

async function pintaCarrera(c) {
  const p = S.peleador, car = carreraDe(p);
  if (!car) {
    c.innerHTML = cabecera("Vaya") +
      '<div class="box"><div style="font-size:13.5px;color:var(--tx2);margin-bottom:12px">' +
      'No encuentro la carrera de este peleador.</div>' +
      '<button class="btn" id="mgArreglar">Crear la carrera que falta</button></div>';
    cableaSalir();
    const b = $("#mgArreglar");
    if (b) b.onclick = async () => {
      b.disabled = true;
      await sb.from("mgr_carreras").insert({ peleador_id: p.id });
      await cargar();
      pinta();
    };
    return;
  }

  if (S.pelea) return pintaPelea(c);

  c.innerHTML = cabecera(p.nombre) + '<div class="sk"></div><div class="sk"></div>';
  cableaSalir();

  const [ofertas, gim] = await Promise.all([
    aseguraOfertas(car, p),
    sb.rpc("mgr_mi_gimnasio").then(r => r.data || {}),
  ]);
  const { data: restan } = await sb.rpc("mgr_peleas_restantes", { p_carrera: car.id });
  S.gimnasio = gim;
  refrescaBarra(p, car, gim);

  const hechas = (await sb.rpc("mgr_sesiones_hechas", { p_carrera: car.id })).data || 0;
  S.hechas = hechas;
  const esc_ = ESCALERA[car.escalon];
  S.tab = S.tab || "peleas";
  let h = cabecera(p.nombre);
  if (S.aviso) {
    h += '<div class="box" style="margin-bottom:10px;border-color:var(--acc,#c3f53c)">' +
      '<div style="font-size:13.5px">' + esc(S.aviso) + '</div></div>';
    S.aviso = null;
  }
  h += barraPestanas(S.tab);

  // --- ficha
  h += '<div class="box" style="margin-bottom:12px">' +
    '<div style="display:flex;align-items:baseline;gap:8px;margin-bottom:9px">' +
    '<div style="font-size:16px;font-weight:700;flex:1">' + esc(esc_[0]) + '</div>' +
    '<div style="font-size:13px;color:var(--tx2)">' + (car.victorias || 0) + '-' + (car.derrotas || 0) + '</div></div>' +
    '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:9px">' +
    ATRIB.map(([k, n]) => '<span class="mgr-pill">' + n + ' ' + p[k] + '</span>').join("") +
    '<span class="mgr-pill">Mentón ' + p.menton + '</span></div>' +
    '<div style="font-size:12.5px;color:var(--tx3)">' +
    (CATEGORIAS.find(x => x[0] === p.categoria) || [])[1] + ' · ' + p.peso_natural + ' kg · ' +
    (gim.dinero || 0) + ' € en el gimnasio · ' +
    (car.victorias_escalon || 0) + ' de ' + esc_[2] + ' victorias para subir</div></div>';

  if (S.tab === "campamento") {
    c.innerHTML = h + pintaCampamento(p, car, gim, hechas);
    cableaSalir(); cableaPestanas(c); cableaCampamento(p, car, gim, hechas);
    return;
  }
  if (S.tab === "gimnasio") {
    c.innerHTML = h + pintaGimnasio(p, car, gim);
    cableaSalir(); cableaPestanas(c); cableaGimnasio(p, car, gim);
    return;
  }

  // --- ofertas
  if (car.tocado) {
    h += '<div class="box" style="margin-bottom:10px;border-color:var(--amb,#f59e0b)">' +
      '<b style="color:var(--amb,#f59e0b)">Tu peleador viene tocado</b>' +
      '<div class="mgr-nota">Se lesionó entrenando. Si peleas así, entras mermado. ' +
      'Puedes pagar fisio en el gimnasio o esperar a mañana.</div></div>';
  }
  if (restan <= 0) {
    h += '<div class="box"><div style="font-size:15px;font-weight:700;margin-bottom:6px">Por hoy ya está</div>' +
      '<div class="mgr-nota">Tu peleador ha hecho tres peleas hoy. Vuelve mañana.</div></div>';
  } else {
    h += '<div style="font-size:13px;color:var(--tx2);margin:0 0 8px 2px">' +
      'Tres ofertas. Elige una. Te quedan ' + restan + ' peleas hoy.</div>';
    h += ofertas.map(o => {
      const kg = Math.max(0, Number(p.peso_natural) - CAT_LIM(o.categoria));
      return '<div class="box" style="margin-bottom:10px">' +
        fichaRival(o.rival) +
        '<div style="display:flex;align-items:center;gap:10px;margin-top:11px">' +
        '<div style="flex:1;font-size:13px"><b style="font-size:15px">' + o.bolsa + ' €</b>' +
        '<span style="color:var(--tx3)"> · ' + o.asaltos + ' asaltos</span></div>' +
        '<button class="btn" data-of="' + o.id + '" style="width:auto;padding:9px 16px">Aceptar</button>' +
        '</div></div>';
    }).join("");
  }
  c.innerHTML = h;
  cableaSalir();
  cableaPestanas(c);
  c.querySelectorAll("[data-of]").forEach(b => b.onclick = () => {
    const o = ofertas.find(x => x.id === b.dataset.of);
    if (o) pantallaCorte(o, car, p);
  });
}

// --------------------------------------------------- corte de peso
function pantallaCorte(oferta, car, p) {
  const c = contenedor();
  const lim = CAT_LIM(oferta.categoria);
  const maxCorte = Math.max(0, Math.round(Number(p.peso_natural) - lim));
  let kg = Math.min(maxCorte, 2);

  const pinta2 = () => {
    const tras = aplicarCorte(p, kg, true);
    const riesgo = Math.round(100 * riesgoPesaje(p, kg));
    let aviso = "";
    if (riesgo >= 20) aviso = '<div class="err" style="margin-top:10px">Riesgo alto de no dar el peso. Si fallas, pierdes un tercio de la bolsa y entras hecho polvo.</div>';
    else if (riesgo >= 8) aviso = '<div class="mgr-nota" style="color:var(--amb,#f59e0b)">Hay riesgo de no dar el peso.</div>';
    $("#mgCorteBox").innerHTML =
      '<div class="mgr-at"><div class="l"><b>Bajas</b><span>de ' + p.peso_natural + ' kg</span>' +
      '<i>' + kg + ' kg</i></div>' +
      '<input type="range" id="mgKg" min="0" max="' + maxCorte + '" value="' + kg + '"></div>' +
      '<div style="display:flex;flex-wrap:wrap;gap:6px;margin:8px 0">' +
      '<span class="mgr-pill">Pegada ' + tras.pegada + '</span>' +
      '<span class="mgr-pill">Lucha ' + tras.lucha + '</span>' +
      '<span class="mgr-pill">Cardio ' + tras.cardio + '</span></div>' +
      '<div class="mgr-nota">Riesgo de no dar el peso: <b>' + riesgo + '%</b></div>' + aviso;
    $("#mgKg").oninput = e => { kg = parseInt(e.target.value, 10); pinta2(); };
  };

  c.innerHTML = cabecera("El pesaje") +
    '<div class="box" style="margin-bottom:12px">' + fichaRival(oferta.rival) + '</div>' +
    '<div class="box"><div id="mgCorteBox"></div>' +
    '<button class="btn" id="mgPelear" style="margin-top:14px">Al cage</button>' +
    '<button class="mgr-volver" id="mgAtras" style="width:100%;margin-top:9px;padding:10px">Pensármelo</button>' +
    '</div>';
  cableaSalir();
  pinta2();
  $("#mgAtras").onclick = () => pinta();
  $("#mgPelear").onclick = () => arrancaPelea(oferta, car, p, kg);
}

// --------------------------------------------------- la pelea
function arrancaPelea(oferta, car, p, kg) {
  const dioPeso = Math.random() >= riesgoPesaje(p, kg);
  const mio = { ...aplicarCorte(p, kg, dioPeso), nombre: p.nombre, estilo: Number(p.estilo) };
  const suyo = { ...oferta.rival, nombre: oferta.rival.nombre };
  S.pelea = {
    oferta, car, p, kg, dioPeso, mio, suyo,
    motor: new Pelea(mio, suyo, oferta.asaltos),
    fase: "aviso", lineas: [], resumen: null, guardada: false,
  };
  pinta();
}

const FLOJO = ["{a} toca con el jab.", "Intercambio corto, mejor {a}.",
               "{a} entra y sale sin que le contesten.", "Mano suelta de {a}."];
const MEDIO = ["{a} conecta un cross limpio.", "Buena combinación de {a} arriba.",
               "{a} le planta una patada al cuerpo.", "{a} acierta de lleno y {b} lo acusa."];
const FUERTE = ["¡Mano enorme de {a}! {b} se va para atrás.", "{a} lo tambalea.",
                "¡Rodillazo de {a}! {b} se agarra como puede.", "¡Bombazo de {a}!"];

function frase(e) {
  const F = (t, a, b) => t.replace("{a}", a).replace("{b}", b);
  switch (e.tipo) {
    case "golpe": {
      const banco = e.dano < 4 ? FLOJO : e.dano < 8 ? MEDIO : FUERTE;
      return F(elige(banco), e.quien, e.rival);
    }
    case "derribo": return e.quien + " se tira a las piernas y lo lleva al suelo.";
    case "derribo_fallado": return e.quien + " busca el derribo y se queda corto.";
    case "contra": return "¡" + e.quien + " lo castiga a la entrada!";
    case "levanta": return e.quien + " hace pared y se pone de pie.";
    case "sumision": return "¡" + e.quien + " cierra la sumisión " +
      (e.desde === "arriba" ? "desde arriba" : "desde la guardia") + "! " + e.rival + " golpea el suelo.";
    case "ko": return "¡Se acabó! " + e.rival + " cae y el árbitro se mete.";
    default: return null;
  }
}

function pintaPelea(c) {
  const F = S.pelea, m = F.motor;
  const yoSoy = F.mio.nombre;

  if (F.fase === "aviso") {
    c.innerHTML = cabecera("Pesaje") + '<div class="box">' +
      (F.dioPeso
        ? '<div style="font-size:16px;font-weight:700;color:var(--grn,#22c55e);margin-bottom:6px">Peso dado</div>' +
          '<div class="mgr-nota">' + (F.kg > 0 ? 'Bajaste ' + F.kg + ' kg y los diste. ' : '') + 'Todo en orden.</div>'
        : '<div style="font-size:16px;font-weight:700;color:var(--red,#ef4444);margin-bottom:6px">No has dado el peso</div>' +
          '<div class="mgr-nota">Te has quedado por encima. Pierdes un tercio de la bolsa y entras vacío.</div>') +
      '<button class="btn" id="mgSigue" style="margin-top:14px">Empieza la pelea</button></div>';
    cableaSalir();
    $("#mgSigue").onclick = () => { F.fase = "asalto"; F.instruccion = null; pinta(); };
    return;
  }

  if (F.fase === "asalto") {
    const r = m.jugarAsalto(F.instruccion, m.asalto === 0 ? null : esquinaRival(m));
    F.lineas = m.eventos.filter(e => e.asalto === m.asalto).map(frase).filter(Boolean);
    F.resumen = m.fin ? null : r;
    F.fase = m.fin ? "final" : "esquina";
    if (m.fin && !F.guardada) { F.guardada = true; guardaPelea(); }
  }

  let h = cabecera("Asalto " + m.asalto);
  h += '<div class="box" style="margin-bottom:12px"><div id="mgRelato" style="font-size:13.5px;line-height:1.75"></div></div>';

  if (F.fase === "esquina") {
    const r = F.resumen;
    const mio = yoSoy === m.a.p.nombre;
    h += '<div class="box" style="margin-bottom:12px">' +
      '<div style="font-size:13px;color:var(--tx2);margin-bottom:7px">Fin del asalto ' + r.asalto + '</div>' +
      '<div style="display:flex;gap:8px;flex-wrap:wrap">' +
      '<span class="mgr-pill">Tu fuelle ' + (mio ? r.stamA : r.stamB) + '%</span>' +
      '<span class="mgr-pill">Su fuelle ' + (mio ? r.stamB : r.stamA) + '%</span>' +
      '<span class="mgr-pill">Castigo ' + (mio ? r.danoA : r.danoB) + '-' + (mio ? r.danoB : r.danoA) + '</span>' +
      '</div></div>';
    const puedeRematar = mio ? r.remateA : r.remateB;
    h += '<div style="font-size:13px;color:var(--tx2);margin:0 0 8px 2px">La esquina. ¿Qué le dices?</div>';
    for (const k of ["suelo", "pie", "aguanta"].concat(puedeRematar ? ["remate"] : [])) {
      h += '<button class="box" data-ins="' + k + '" style="width:100%;text-align:left;margin-bottom:8px;' +
        (k === "remate" ? "border-color:var(--red,#ef4444)" : "") + '">' +
        '<b style="font-size:14.5px">' + ESQUINAS[k].etiqueta + '</b></button>';
    }
  } else if (F.fase === "final") {
    const gana = m.fin.gana;
    const gane = gana && gana.nombre === yoSoy;
    h += '<div class="box"><div style="font-size:19px;font-weight:800;margin-bottom:5px;color:' +
      (gane ? "var(--grn,#22c55e)" : "var(--red,#ef4444)") + '">' +
      (gana ? (gane ? "Victoria" : "Derrota") : "Empate") + '</div>' +
      '<div style="font-size:13.5px;color:var(--tx2)">' + m.fin.metodo +
      ' en el asalto ' + m.fin.asalto + '</div>' +
      '<div id="mgPago" class="mgr-nota" style="margin-top:12px"></div>' +
      '<button class="btn" id="mgFin" style="margin-top:14px">Seguir</button></div>';
  }

  c.innerHTML = h;
  cableaSalir();

  // el relato sale línea a línea
  const caja = $("#mgRelato");
  let i = 0;
  const siguiente = () => {
    if (i >= F.lineas.length) return;
    const d = document.createElement("div");
    d.textContent = F.lineas[i++];
    d.style.opacity = 0;
    caja.appendChild(d);
    requestAnimationFrame(() => { d.style.transition = "opacity .25s"; d.style.opacity = 1; });
    caja.scrollIntoView({ block: "end", behavior: "smooth" });
    S.timer = setTimeout(siguiente, 420);
  };
  clearTimeout(S.timer);
  siguiente();

  c.querySelectorAll("[data-ins]").forEach(b => b.onclick = () => {
    clearTimeout(S.timer);
    F.instruccion = b.dataset.ins;
    F.fase = "asalto";
    pinta();
  });
  const fin = $("#mgFin");
  if (fin) fin.onclick = async () => { clearTimeout(S.timer); S.pelea = null; await cargar(); pinta(); };
  if (F.fase === "final") pintaPago();
}

// El rival también tiene esquina: no es un saco.
function esquinaRival(m) {
  const b = m.b;
  if (b.stam < 35) return "aguanta";
  if (m.a.dano / m.a.umbral() >= 0.36) return "remate";
  return Math.random() < 0.5 ? "pie" : "suelo";
}


// =====================================================================
//  EL CAMPAMENTO
// =====================================================================
function pintaCampamento(p, car, gim, hechas) {
  const total = sesionesDe(gim);
  const quedan = Math.max(0, total - hechas);
  const nivelEnt = gim.nivel_entrenadores || 0;
  const nivelIns = gim.nivel_instalaciones || 0;

  let h = '';
  if (car.tocado) {
    h += '<div class="box" style="margin-bottom:10px;border-color:var(--amb,#f59e0b)">' +
      '<b style="color:var(--amb,#f59e0b)">Vienes tocado</b>' +
      '<div class="mgr-nota">Entrenar así no rinde. Pásate por el gimnasio a por fisio, ' +
      'o descansa hasta mañana.</div></div>';
  }

  h += '<div class="box" style="margin-bottom:12px">' +
    '<div style="display:flex;align-items:baseline;gap:8px">' +
    '<div style="font-size:15px;font-weight:700;flex:1">Sesiones</div>' +
    '<div style="font-size:19px;font-weight:800;color:var(--acc,#c3f53c)">' + quedan + ' / ' + total + '</div></div>' +
    '<div class="mgr-nota">Se recargan cuando peleas.' +
    (nivelEnt ? ' Tus entrenadores suben el rendimiento un ' + (10 * nivelEnt) + '%.' : '') +
    '</div></div>';

  if (quedan <= 0) {
    h += '<div class="box"><div class="mgr-nota">No te quedan sesiones. ' +
      'Acepta una pelea y vuelve a tener ' + total + '.</div></div>';
    return h;
  }

  h += '<div style="font-size:13px;color:var(--tx2);margin:0 0 8px 2px">¿Qué toca hoy?</div>';
  for (const [k, S_] of Object.entries(SESIONES)) {
    const pts = rendimiento(S_.base, nivelEnt);
    const rg = Math.round(100 * riesgoLesion(k, nivelIns));
    h += '<div class="box" style="margin-bottom:10px">' +
      '<div style="display:flex;align-items:baseline;gap:8px;margin-bottom:3px">' +
      '<b style="font-size:15px;flex:1">' + S_.et + '</b>' +
      '<span class="mgr-pill">+' + pts + '</span>' +
      (rg ? '<span class="mgr-pill" style="color:var(--amb,#f59e0b)">' + rg + '% lesión</span>' : '') +
      '</div><div class="mgr-nota" style="margin-bottom:9px">' + S_.dice + '</div>' +
      '<div class="mgr-cat">' + S_.campos.map(a =>
        '<button data-ses="' + k + '" data-at="' + a + '"' +
        (p[a] >= TOPE_ATRIB ? ' disabled style="opacity:.35"' : '') + '>' +
        (ATRIB.find(x => x[0] === a) || [, a])[1] + ' ' + p[a] + '</button>').join("") +
      '</div></div>';
  }
  return h;
}

function cableaCampamento(p, car, gim, hechas) {
  const c = contenedor();
  c.querySelectorAll("[data-ses]").forEach(b => b.onclick = async () => {
    c.querySelectorAll("[data-ses]").forEach(x => x.disabled = true);
    const tipo = b.dataset.ses, at = b.dataset.at;
    const pts = rendimiento(SESIONES[tipo].base, gim.nivel_entrenadores || 0);
    const lesion = Math.random() < riesgoLesion(tipo, gim.nivel_instalaciones || 0);
    const nuevoValor = Math.min(TOPE_ATRIB, p[at] + (car.tocado ? Math.ceil(pts / 2) : pts));

    await sb.from("mgr_campamento").insert({
      carrera_id: car.id, tipo, atributo: at,
      puntos: nuevoValor - p[at], lesion,
    });
    await sb.from("mgr_peleadores").update({ [at]: nuevoValor }).eq("id", p.id);
    if (lesion) await sb.from("mgr_carreras").update({ tocado: true }).eq("id", car.id);

    S.aviso = (ATRIB.find(x => x[0] === at) || [, at])[1] + " sube a " + nuevoValor +
      (lesion ? ". Pero te has hecho daño en el sparring." : ".");
    await cargar();
    pinta();
  });
}

// =====================================================================
//  EL GIMNASIO
// =====================================================================
function pintaGimnasio(p, car, gim) {
  const dinero = gim.dinero || 0;
  let h = '<div class="box" style="margin-bottom:12px">' +
    '<div style="display:flex;align-items:baseline;gap:8px">' +
    '<div style="font-size:15px;font-weight:700;flex:1">Caja</div>' +
    '<div style="font-size:21px;font-weight:800;color:var(--acc,#c3f53c)">' + dinero + ' €</div></div>' +
    '<div class="mgr-nota">Esto es tuyo, no de tu peleador. Se queda cuando él se retire.</div></div>';

  if (car.tocado) {
    h += '<div class="box" style="margin-bottom:10px;border-color:var(--amb,#f59e0b)">' +
      '<div style="display:flex;align-items:center;gap:10px">' +
      '<div style="flex:1"><b>Fisioterapia</b>' +
      '<div class="mgr-nota">Te quita lo de venir tocado, ahora mismo.</div></div>' +
      '<button class="btn" data-com="fisio" style="width:auto;padding:9px 14px"' +
      (dinero < 40 ? ' disabled' : '') + '>40 €</button></div></div>';
  }

  for (const [k, T] of Object.entries(TIENDA)) {
    const n = gim["nivel_" + k] || 0;
    const tope = n >= T.max;
    const precio = T.coste(n);
    h += '<div class="box" style="margin-bottom:10px">' +
      '<div style="display:flex;align-items:center;gap:10px">' +
      '<div style="flex:1"><b style="font-size:15px">' + T.et + '</b> ' +
      '<span class="mgr-pill">nivel ' + n + '</span>' +
      '<div class="mgr-nota">' + (tope ? "Al máximo." : T.dice(n)) + '</div></div>' +
      (tope ? '' : '<button class="btn" data-com="' + k + '" style="width:auto;padding:9px 14px"' +
        (dinero < precio ? ' disabled' : '') + '>' + precio + ' €</button>') +
      '</div></div>';
  }

  const quedan = TOPE_COMPRA - (car.comprados || 0);
  h += '<div class="box"><b style="font-size:15px">Entrenador personal</b>' +
    '<div class="mgr-nota" style="margin-bottom:9px">Un punto donde quieras, ' +
    COSTE_PUNTO + ' €. Máximo ' + TOPE_COMPRA + ' entre pelea y pelea. Te quedan ' + quedan + '.</div>' +
    (quedan <= 0
      ? '<div class="mgr-nota">Ya has comprado los de esta pelea.</div>'
      : '<div class="mgr-cat">' + ATRIB.map(([k, n]) =>
          '<button data-pun="' + k + '"' +
          (dinero < COSTE_PUNTO || p[k] >= TOPE_ATRIB ? ' disabled style="opacity:.35"' : '') +
          '>' + n + ' ' + p[k] + '</button>').join("") + '</div>') +
    '</div>';
  return h;
}

function cableaGimnasio(p, car, gim) {
  const c = contenedor();
  const dinero = gim.dinero || 0;

  c.querySelectorAll("[data-com]").forEach(b => b.onclick = async () => {
    c.querySelectorAll("button").forEach(x => x.disabled = true);
    const k = b.dataset.com;
    if (k === "fisio") {
      await sb.from("mgr_gimnasio").update({ dinero: dinero - 40 }).eq("usuario_id", S.uid);
      await sb.from("mgr_carreras").update({ tocado: false }).eq("id", car.id);
      S.aviso = "Como nuevo.";
    } else {
      const n = gim["nivel_" + k] || 0, precio = TIENDA[k].coste(n);
      const cambios = { dinero: dinero - precio };
      cambios["nivel_" + k] = n + 1;
      if (k === "instalaciones") cambios.sesiones = sesionesDe({ nivel_instalaciones: n + 1 });
      await sb.from("mgr_gimnasio").update(cambios).eq("usuario_id", S.uid);
      S.aviso = TIENDA[k].et + " al nivel " + (n + 1) + ".";
    }
    await cargar();
    pinta();
  });

  c.querySelectorAll("[data-pun]").forEach(b => b.onclick = async () => {
    c.querySelectorAll("button").forEach(x => x.disabled = true);
    const at = b.dataset.pun;
    await sb.from("mgr_peleadores").update({ [at]: p[at] + 1 }).eq("id", p.id);
    await sb.from("mgr_carreras").update({ comprados: (car.comprados || 0) + 1 }).eq("id", car.id);
    await sb.from("mgr_gimnasio").update({ dinero: dinero - COSTE_PUNTO }).eq("usuario_id", S.uid);
    S.aviso = (ATRIB.find(x => x[0] === at) || [, at])[1] + " sube a " + (p[at] + 1) + ".";
    await cargar();
    pinta();
  });
}

// --------------------------------------------------- guardar el resultado
async function guardaPelea() {
  const F = S.pelea, m = F.motor, { oferta, car, p } = F;
  const gana = m.fin.gana;
  const empate = !gana;
  const gane = !!(gana && gana.nombre === F.mio.nombre);
  // El empate paga entero: no has perdido.
  let bolsa = (gane || empate) ? oferta.bolsa : Math.floor(oferta.bolsa / 2);
  if (!F.dioPeso) bolsa = Math.floor(bolsa * 2 / 3);

  // la pelea
  await sb.from("mgr_peleas").insert({
    carrera_id: car.id, rival: oferta.rival, escalon: car.escalon,
    categoria: oferta.categoria, corte: F.kg, dio_peso: F.dioPeso,
    gane, metodo: m.fin.metodo, asalto: m.fin.asalto, bolsa,
    relato: m.eventos.slice(0, 400),
  });

  // la carrera
  const esc_ = ESCALERA[car.escalon];
  let { escalon, victorias_escalon: ve, derrotas_seguidas: ds,
        victorias: v, derrotas: d, peleas_dia: pd, dia } = car;
  if (dia !== new Date().toISOString().slice(0, 10)) { pd = 0; }
  pd = Math.min(3, (pd || 0) + 1);
  let subio = false;
  if (empate) {
    ds = 0;                       // ni victoria ni derrota: no cuenta para nada
  } else if (gane) {
    v++; ve++; ds = 0;
    if (ve >= esc_[2] && escalon < 5) { escalon++; ve = 0; subio = true; }
  } else {
    d++; ve = 0; ds++;
    if (ds >= 2 && escalon > 0) { escalon--; ds = 0; }
  }
  await sb.from("mgr_carreras").update({
    escalon, victorias_escalon: ve, derrotas_seguidas: ds, victorias: v, derrotas: d,
    peleas_dia: pd, dia: new Date().toISOString().slice(0, 10),
    comprados: 0,          // vuelta a empezar: 2 puntos por pelea
    tocado: false,         // la pelea te cura el susto del sparring
  }).eq("id", car.id);

  // el dinero y las ofertas gastadas
  await sb.from("mgr_gimnasio")
    .update({ dinero: (S.gimnasio.dinero || 0) + bolsa })
    .eq("usuario_id", S.uid);
  await sb.from("mgr_ofertas").delete().eq("carrera_id", car.id);

  F.pago = { bolsa, subio, escalon };
  pintaPago();
}

function pintaPago() {
  const F = S.pelea, caja = $("#mgPago");
  if (!caja || !F || !F.pago) return;
  caja.innerHTML = 'Cobras <b>' + F.pago.bolsa + ' €</b>' +
    (F.dioPeso ? '' : ' (te quitaron un tercio por no dar el peso)') +
    (F.pago.subio ? '<br><b style="color:var(--acc,#c3f53c)">¡Subes a ' +
      esc(ESCALERA[F.pago.escalon][0]) + '!</b>' : '');
}
// ---------------------------------------------------------------- arranque
async function init() {
  meteEstilos();
  const { data: { session } } = await sb.auth.getSession();
  if (!session) return;
  S.uid = session.user.id;
  meteBotonModo();
  await cargar();

  let modo = null;
  try { modo = localStorage.getItem("lc_modo"); } catch (e) {}
  if (!modo) pantallaModo();
  else if (modo === "manager") muestraModo("manager");
}

sb.auth.onAuthStateChange(ev => { if (ev === "SIGNED_IN" && !S.uid) init(); });
init();
