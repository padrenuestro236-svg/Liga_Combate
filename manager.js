// =====================================================================
//  MODO MANAGER — Liga Combate
//
//  Archivo independiente: no toca nada de app.js. Si esto falla,
//  Liga Combate sigue funcionando exactamente igual.
//
//  Parte 1: selector de modo y creación del peleador.
// =====================================================================
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";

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
.mgr-volver{background:var(--card,#161922);border:1px solid var(--line,#262a36);
  border-radius:10px;padding:7px 11px;font-size:12.5px;font-weight:600;color:var(--tx2,#9aa3b2)}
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
  mgr.classList.toggle("on", esMgr);
  if (esMgr) { window.scrollTo(0, 0); pinta(); }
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
    c.innerHTML = '<div class="mgr-top"><h2>Vaya</h2></div>' +
      '<div class="box"><div style="font-size:13.5px;color:var(--tx2)">' + esc(S.error) + '</div></div>';
    return;
  }
  if (!S.peleador) return pintaCreacion(c);
  return pintaCarrera(c);
}

function cabecera(titulo) {
  return '<div class="mgr-top"><h2>' + esc(titulo) + '</h2>' +
    '<button class="mgr-volver" id="mgrSalir">Liga Combate</button></div>';
}
function cableaSalir() {
  const b = $("#mgrSalir");
  if (b) b.onclick = () => muestraModo("liga");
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
function pintaCarrera(c) {
  const p = S.peleador, car = (p.mgr_carreras || [])[0] || {};
  const ESCALONES = ["Gimnasio de barrio", "Veladas locales", "Promotora regional",
                     "Promotora nacional", "La antesala", "La grande"];
  c.innerHTML = cabecera(p.nombre) +
    '<div class="box" style="margin-bottom:12px">' +
    (p.apodo ? '<div style="font-size:13px;color:var(--tx2);margin-bottom:8px">«' + esc(p.apodo) + '»</div>' : '') +
    '<div style="display:flex;flex-wrap:wrap;gap:6px;margin-bottom:12px">' +
    ATRIB.map(([k, n]) => '<span class="mgr-pill">' + n + ' ' + p[k] + '</span>').join("") +
    '<span class="mgr-pill">Mentón ' + p.menton + '</span></div>' +
    '<div style="font-size:13px;color:var(--tx2)">' +
    esc((CATEGORIAS.find(x => x[0] === p.categoria) || [])[1] || p.categoria) +
    ' · ' + p.peso_natural + ' kg · ' + estiloNombre(Number(p.estilo)) + '</div></div>' +
    '<div class="box"><div style="font-size:13px;color:var(--tx2);margin-bottom:4px">Estás en</div>' +
    '<div style="font-size:18px;font-weight:700;margin-bottom:10px">' +
    esc(ESCALONES[car.escalon || 0]) + '</div>' +
    '<div style="font-size:13px;color:var(--tx2)">Récord ' + (car.victorias || 0) + '-' + (car.derrotas || 0) + '</div>' +
    '<div class="mgr-nota" style="margin-top:14px">Las ofertas de pelea, el campamento y el gimnasio ' +
    'llegan en la siguiente entrega.</div></div>';
  cableaSalir();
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
