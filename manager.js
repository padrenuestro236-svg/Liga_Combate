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

const S = { uid: null, modo: null, peleador: null, cargando: true, tab: "semana", eligiendo: null };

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
/* ---------- tema del modo manager: pizarra y azul ----------
   Fondo oscuro pero desaturado (nunca negro puro) y el acento solo
   en las piezas que mandan. El resto lo hace el blanco sobre pizarra. */
body.mgr{--bg:#1A1E25;--bg2:#1F242C;--card:#242A33;--card2:#2B323D;--line:#343B47;
  --tx:#EDEFF3;--tx2:#949DAB;--tx3:#79828F;
  --acc:#6698E0;--acc-tx:#101319;--red:#E8705F;--grn:#4FC98A;--amb:#E3A857;--blu:#6698E0;
  background:#1A1E25}
body.mgr #mgrTop{background:rgba(26,30,37,.94)}

/* la energía, por segmentos: se ve que se gasta */
.mgr-seg{display:flex;gap:3px;margin-top:6px}
.mgr-seg i{flex:1;height:11px;border-radius:3px;background:var(--line);overflow:hidden;display:block}
.mgr-seg i u{display:block;height:100%;background:var(--acc);text-decoration:none}

/* el coste, pegado al botón que lo gasta */
.mgr-rayo{display:inline-flex;align-items:center;gap:3px;font-size:11.5px;font-weight:700;
  border-radius:999px;padding:2px 8px;background:rgba(102,152,224,.16);color:var(--acc);
  vertical-align:middle;margin-left:6px}
.mgr-rayo.sobre{background:rgba(0,0,0,.18);color:inherit}
.mgr-rayo svg{width:11px;height:11px;fill:currentColor}

/* la licencia: un documento, no una cabecera de aplicación */
.mgr-lic{display:flex;align-items:center;margin:-4px 0 10px}
.mgr-lic .n{font-size:9px;font-weight:700;letter-spacing:.2em;color:var(--tx3)}
.mgr-foto{width:50px;height:60px;border:1px solid var(--line);border-radius:4px;
  background:var(--bg2,#1F242C);flex:none;display:grid;place-items:center;
  font-family:'Barlow Condensed',sans-serif;font-size:21px;font-weight:700;color:var(--tx3)}

/* la ruta: de dónde vienes, dónde estás, qué te espera */
.mgr-ruta{margin-bottom:12px}
.mgr-ruta .atras{display:flex;align-items:center;gap:9px;padding:0 2px 9px;
  font-size:12.5px;color:var(--tx3)}
.mgr-ruta .atras svg{width:13px;height:13px;flex:none}
.mgr-ruta .aqui{border:1px solid var(--acc);border-radius:13px;padding:12px 13px;
  background:var(--card)}
.mgr-ruta .aqui .t{display:flex;align-items:baseline;gap:8px;margin-bottom:7px}
.mgr-ruta .aqui .t b{font-family:'Barlow Condensed',sans-serif;font-size:21px;
  font-weight:700;letter-spacing:.02em;text-transform:uppercase;flex:1;min-width:0}
.mgr-ruta .aqui .t span{font-size:11.5px;font-weight:700;color:var(--acc);flex:none}
.mgr-ruta .barras{display:flex;gap:4px;margin-bottom:8px}
.mgr-ruta .barras i{flex:1;height:4px;border-radius:2px;background:var(--line)}
.mgr-ruta .barras i.on{background:var(--acc)}
.mgr-ruta .aqui .d{font-size:13px;color:var(--tx2);line-height:1.4}
.mgr-ruta .luego{display:block;padding:11px 2px 2px 13px;border-left:1px solid var(--line);
  margin:9px 0 0 6px}
.mgr-ruta .luego .k{display:block;font-size:9px;font-weight:700;letter-spacing:.17em;
  color:var(--tx3);margin-bottom:3px}
.mgr-ruta .luego b{display:block;font-family:'Barlow Condensed',sans-serif;font-size:18px;
  font-weight:700;text-transform:uppercase;color:var(--tx2)}
.mgr-ruta .luego .d{display:block;font-size:12.5px;color:var(--tx3);line-height:1.4;margin-top:3px}
.mgr-ruta .resto{font-size:11.5px;color:var(--tx3);padding:10px 2px 0;margin-top:9px;
  border-top:1px solid var(--line)}
.mgr-ruta .resto b{color:var(--tx2);font-weight:600}

/* la tira de récords */
.mgr-tira{display:flex;gap:8px;margin-bottom:13px}
.mgr-tira>div{flex:1;border-radius:13px;padding:9px 12px;background:var(--card2);border:1px solid var(--line)}
.mgr-tira>div.pri{flex:1.35;background:var(--acc);border-color:var(--acc)}
.mgr-tira b{display:block;font-family:'Barlow Condensed',sans-serif;font-size:26px;
  font-weight:700;line-height:1;color:var(--tx)}
.mgr-tira>div.pri b{color:var(--acc-tx)}
.mgr-tira span{display:block;font-size:9.5px;font-weight:700;letter-spacing:.12em;
  text-transform:uppercase;color:var(--tx3);margin-top:3px}
.mgr-tira>div.pri span{color:var(--acc-tx);opacity:.72}

#mgr{display:none;max-width:720px;margin:0 auto;padding:12px 12px 96px}
#mgr.on{display:block}
.mgr-top{display:none}

/* ---------- ficha del peleador ---------- */
.mgr-hero{background:linear-gradient(160deg,var(--card2,#1e2330),var(--card,#171b25));
  border:1px solid var(--line,#272d3b);border-radius:16px;padding:16px;margin-bottom:12px}
.mgr-id{display:flex;align-items:center;gap:12px;margin-bottom:14px}
.mgr-av{width:52px;height:52px;border-radius:14px;flex:none;display:grid;place-items:center;
  font-family:'Barlow Condensed',sans-serif;font-size:23px;font-weight:700;color:#0b0d12}
.mgr-id .nm{min-width:0;flex:1}
.mgr-id .nm h3{font-size:22px;line-height:1.05;margin:0}
.mgr-id .nm small{display:block;font-size:12px;color:var(--tx2,#99a2b5);margin-top:3px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mgr-rec{text-align:right;flex:none}
.mgr-rec b{font-family:'Barlow Condensed',sans-serif;font-size:28px;line-height:1;display:block}
.mgr-rec span{font-size:9px;letter-spacing:.8px;text-transform:uppercase;color:var(--tx3,#67708a);font-weight:600}

/* ---------- barras de atributo ---------- */
.mgr-otros{font-size:11.5px;color:var(--tx3,#67708a);margin:-6px 0 12px;letter-spacing:.2px}
.mgr-medidor{margin-top:11px}
.mgr-medidor .t{display:flex;justify-content:space-between;font-size:10.5px;margin-bottom:4px;
  text-transform:uppercase;letter-spacing:.6px;color:var(--tx2,#99a2b5);font-weight:600}
.mgr-medidor .t b{font-family:'Barlow Condensed',sans-serif;font-size:15px;letter-spacing:0}
.mgr-medidor .t b span{text-transform:none;letter-spacing:0;font-weight:500}
.mgr-medidor .b{height:7px;border-radius:5px;background:var(--line);overflow:hidden}
.mgr-medidor .b i{display:block;height:100%;background:var(--acc);transition:width .4s}
.mgr-medidor.cache .b i{background:var(--acc);opacity:.55}
.mgr-donde{font-size:12px;color:var(--tx2,#99a2b5);line-height:1.5;
  padding:2px 10px 10px 24px;margin-top:-2px}
.mgr-esc .p span{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mgr-ats{display:grid;grid-template-columns:1fr 1fr;gap:7px 14px}
.mgr-a{min-width:0}
.mgr-a .t{display:flex;justify-content:space-between;font-size:11px;margin-bottom:3px}
.mgr-a .t span{color:var(--tx2,#99a2b5);text-transform:uppercase;letter-spacing:.5px;font-weight:600}
.mgr-a .t b{font-family:'Barlow Condensed',sans-serif;font-size:14px}
.mgr-a .b{height:5px;border-radius:4px;background:#0b0d12;overflow:hidden}
.mgr-a .b i{display:block;height:100%;border-radius:4px;background:var(--acc,#c9fa4b);
  transition:width .4s cubic-bezier(.2,.8,.2,1)}
.mgr-a.sube .b i{background:var(--grn,#3ddc84)}

/* ---------- la escalera ---------- */
.mgr-esc{margin-bottom:12px}
.mgr-esc .p{display:flex;align-items:center;gap:9px;padding:7px 10px;border-radius:10px;
  font-size:12.5px;color:var(--tx3,#67708a);margin-bottom:3px}
.mgr-esc .p i{width:5px;height:5px;border-radius:50%;background:var(--line,#272d3b);flex:none;font-style:normal}
.mgr-esc .p.hecho{color:var(--tx2,#99a2b5)}
.mgr-esc .p.hecho i{background:var(--grn,#3ddc84)}
.mgr-esc .p.aqui{background:var(--card,#171b25);border:1px solid var(--acc,#c9fa4b);
  color:var(--tx,#eef1f6);font-weight:700;font-size:14px;padding:11px 10px}
.mgr-esc .p.aqui i{background:var(--acc,#c9fa4b);width:7px;height:7px}
.mgr-esc .p b{margin-left:auto;font-size:11px;color:var(--acc,#c9fa4b);font-weight:700}

/* ---------- ofertas ---------- */
.mgr-of{background:var(--card,#171b25);border:1px solid var(--line,#272d3b);
  border-radius:14px;padding:14px;margin-bottom:9px}
.mgr-of .ch{display:flex;align-items:center;gap:10px;margin-bottom:9px}
.mgr-of .ch .qn{flex:1;min-width:0}
.mgr-of .ch h4{font-family:'Barlow Condensed',sans-serif;font-size:19px;margin:0;line-height:1.05;
  text-transform:uppercase;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mgr-of .ch .rc{display:block;font-size:11.5px;color:var(--tx2,#99a2b5);margin-top:2px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.mgr-dif{font-family:'Barlow Condensed',sans-serif;font-size:11px;letter-spacing:.8px;
  border:1px solid;border-radius:999px;padding:2px 8px;flex:none;font-weight:700}
.mgr-of .gr{display:grid;grid-template-columns:repeat(5,1fr);gap:5px;margin-bottom:11px}
.mgr-of .gr div{text-align:center}
.mgr-of .gr small{display:block;font-size:9px;letter-spacing:.4px;text-transform:uppercase;
  color:var(--tx2,#99a2b5);margin-bottom:4px;font-weight:600}
.mgr-of .gr i{display:block;height:6px;border-radius:4px;background:#05070b;overflow:hidden;font-style:normal;
  border:1px solid var(--line,#272d3b)}
.mgr-of .gr i u{display:block;height:100%;background:var(--blu,#5aa9ff);opacity:.8;text-decoration:none}
.mgr-of .gr .alto i u{background:var(--amb,#ffb340);opacity:1}
.mgr-of .gr .alto small{color:var(--amb,#ffb340)}
.mgr-of .gr .bajo i u{background:var(--red,#ff4d5e);opacity:.75}
.mgr-of .gr .bajo small{color:var(--red,#ff4d5e);opacity:.8}
.mgr-of .pie{display:flex;align-items:center;gap:10px}
.mgr-of .eur{font-family:'Barlow Condensed',sans-serif;font-size:24px;color:var(--acc,#c9fa4b);line-height:1}
.mgr-of .pie small{font-size:11px;color:var(--tx3,#67708a);flex:1}

/* ---------- la pelea ---------- */
.mgr-cage{background:var(--card,#171b25);border:1px solid var(--line,#272d3b);
  border-radius:16px;padding:14px;margin-bottom:12px}
.mgr-vs{display:flex;align-items:center;gap:10px;margin-bottom:12px}
.mgr-vs .q{flex:1;min-width:0}
.mgr-vs .q h4{font-family:'Barlow Condensed',sans-serif;font-size:19px;margin:0 0 6px;
  text-transform:uppercase;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;line-height:1}
.mgr-vs .q.der{text-align:right}
.mgr-vs .vs{font-family:'Barlow Condensed',sans-serif;font-size:13px;color:var(--tx3,#67708a);flex:none}
.mgr-hp{height:6px;border-radius:4px;background:#0b0d12;overflow:hidden;margin-bottom:4px}
.mgr-hp i{display:block;height:100%;background:var(--grn,#3ddc84);transition:width .5s}
.mgr-hp.bajo i{background:var(--amb,#ffb340)}
.mgr-hp.critico i{background:var(--red,#ff4d5e)}
.mgr-vs .q small{font-size:9px;letter-spacing:.5px;text-transform:uppercase;color:var(--tx3,#67708a);font-weight:600}
.mgr-rd{text-align:center;font-family:'Barlow Condensed',sans-serif;font-size:13px;
  letter-spacing:2px;color:var(--tx3,#67708a);text-transform:uppercase;margin-bottom:11px}
.mgr-play{font-size:14px;line-height:1.85;min-height:120px}
.mgr-play div{opacity:0;transform:translateY(5px);transition:opacity .3s,transform .3s}
.mgr-play div.ok{opacity:1;transform:none}
.mgr-play div.fuerte{color:var(--amb,#ffb340);font-weight:600}
.mgr-play div.mom{color:var(--blu,#5aa9ff);font-weight:600}
.mgr-msg{background:var(--card,#171b25);border:1px solid var(--line,#272d3b);
  border-radius:13px;padding:12px 13px;margin-bottom:8px}
.mgr-msg.leido{opacity:.62}
.mgr-msg.marca{border-color:var(--amb,#ffb340)}
.mgr-msg .cab{display:flex;align-items:center;gap:8px;font-size:13px}
.mgr-tira-c{display:flex;gap:14px;align-items:baseline;padding:9px 13px;margin-bottom:10px;
  background:var(--card);border:1px solid var(--line);border-radius:10px}
.mgr-tira-c span{font-size:15px;font-weight:700;color:var(--tx)}
.mgr-tira-c i{font-style:normal;font-size:11.5px;font-weight:500;color:var(--tx3)}
.mgr-tira-c .en{margin-left:auto}
.mgr-ini{flex:none;width:26px;height:26px;border-radius:7px;display:flex;
  align-items:center;justify-content:center;font-size:10.5px;font-weight:700;
  color:#fff;letter-spacing:.02em;opacity:.9}
.mgr-msg .cab b{flex:1;min-width:0;overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mgr-msg .cab .cu{font-size:10.5px;color:var(--tx3,#67708a);flex:none;text-transform:uppercase;letter-spacing:.5px}
/* El contexto en pequeño y en color; la voz, en grande. Antes era al
   revés y por eso todo sonaba a notificación. */
.mgr-msg .ti{font-size:11px;font-weight:600;color:var(--acc);margin:7px 0 4px}
.mgr-msg .cuerpo{font-size:14px;color:var(--tx);line-height:1.45}
.mgr-msg .rol{font-size:10.5px;color:var(--tx3);font-weight:500}
.mgr-msg .cu2{font-size:13px;color:var(--tx2,#99a2b5);line-height:1.5}
.mgr-msg .acc{display:flex;gap:8px;align-items:center;margin-top:10px}
/* Una opción es una decisión, no un botón: se lee entera antes de tocarla. */
.mgr-opc{display:block;width:100%;text-align:left;margin-top:9px;padding:11px 13px;
  background:var(--bg);border:1px solid var(--line);border-radius:10px;cursor:pointer;
  font-family:inherit;transition:border-color .13s}
.mgr-opc:hover,.mgr-opc.sel{border-color:var(--acc)}
.mgr-opc b{display:block;font-size:14.5px;color:var(--tx);margin-bottom:2px}
.mgr-opc span{display:block;font-size:12.5px;color:var(--tx2);line-height:1.45}
.mgr-opc.sel b{color:var(--acc)}
.mgr-opc:disabled{opacity:.45;cursor:default}
/* Lo que te juegas: lo bueno a la izquierda en azul, lo malo en rojo.
   Se lee de un vistazo y no hace falta leerlo entero. */
.mgr-juegas{margin-top:10px;display:flex;flex-direction:column;gap:6px}
.mgr-juegas div{font-size:12.5px;line-height:1.45;padding-left:11px;border-left:2px solid}
.mgr-juegas .b{color:var(--tx2);border-color:var(--acc)}
.mgr-juegas .m{color:var(--tx2);border-color:var(--red,#ff4d5e)}
/* Lo que viene. Es la tarjeta que tiene que tirar de ti al abrir la app,
   asi que es la unica con el borde en color y el dia en grande. */
.mgr-viene{background:var(--card);border:1px solid var(--acc);border-radius:13px;
  padding:14px 15px;margin-top:12px}
.mgr-viene.vacio{border-color:var(--line);border-style:dashed}
.mgr-viene .k{font-size:10.5px;letter-spacing:.11em;font-weight:700;color:var(--acc)}
.mgr-viene.vacio .k{color:var(--tx3)}
.mgr-viene .qn{margin-top:7px}
.mgr-viene .qn b{display:block;font-family:'Barlow Condensed',sans-serif;font-size:25px;
  line-height:1.05;text-transform:uppercase;color:var(--tx)}
.mgr-viene .qn span{display:block;font-size:12.5px;color:var(--tx2);margin-top:2px}
.mgr-viene .d{font-size:13px;color:var(--tx2);line-height:1.5;margin-top:7px}
/* El historial: una linea por pelea, la inicial del resultado a la izquierda. */
.mgr-hist{display:flex;flex-direction:column;gap:1px;background:var(--line);
  border:1px solid var(--line);border-radius:11px;overflow:hidden}
.mgr-hist .f{display:flex;align-items:center;gap:10px;background:var(--card);padding:10px 13px}
.mgr-hist .r{flex:none;width:21px;height:21px;border-radius:6px;font-size:11.5px;font-weight:700;
  display:flex;align-items:center;justify-content:center;background:var(--acc);color:var(--acc-tx,#101319)}
.mgr-hist .perdida .r{background:var(--red,#ff4d5e);color:#fff}
.mgr-hist .n{font-size:14px;color:var(--tx);font-weight:600;flex:1;min-width:0;
  overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
.mgr-hist .c{font-size:11.5px;color:var(--tx3);flex:none}
/* Arriba del todo no va un trofeo: va su licencia. Las iniciales en el
   mismo hueco de foto que la ficha, para que sea la misma persona. */
.mgr-chapa{flex:none;width:30px;height:30px;border-radius:8px;display:flex;
  align-items:center;justify-content:center;background:var(--card2,#2b3240);
  border:1px solid var(--line);color:var(--tx2);font-size:11.5px;font-weight:700;
  letter-spacing:.03em}
/* Y el boton de volver deja de ser una pestaña de nada. */
.mgr-salir{flex:none;margin-left:10px;padding:7px 11px;border-radius:9px;
  background:var(--card2,#2b3240);border:1px solid var(--line);color:var(--tx2);
  font-family:'Barlow Condensed',sans-serif;font-size:13px;line-height:1.05;
  text-transform:uppercase;letter-spacing:.04em;cursor:pointer;text-align:center}
.mgr-salir:hover{border-color:var(--acc);color:var(--tx)}
.btn.mini{width:auto;padding:8px 14px;font-size:13px}
.mgr-ficha{background:linear-gradient(160deg,var(--card2,#1e2330),var(--card,#171b25));
  border:1px solid var(--acc,#c9fa4b);border-radius:16px;padding:15px;margin-bottom:12px}
.mgr-ficha .ch{display:flex;align-items:center;gap:10px;margin-bottom:10px}
.mgr-ficha .qn{flex:1;min-width:0}
.mgr-ficha h4{font-family:'Barlow Condensed',sans-serif;font-size:19px;text-transform:uppercase;margin:0;line-height:1.05}
.mgr-ficha .rc{display:block;font-size:11.5px;color:var(--tx2,#99a2b5);margin-top:2px}
.mgr-ficha p{font-size:13.5px;line-height:1.6;color:var(--tx,#eef1f6);margin:0 0 13px;font-style:italic}
.mgr-momento{margin-top:14px}
.mgr-momento h4{font-family:'Barlow Condensed',sans-serif;font-size:20px;text-transform:uppercase;
  color:var(--amb,#ffb340);margin:0 0 10px 2px;line-height:1.1}
.mgr-rd.alerta{color:var(--amb,#ffb340);font-weight:700}
.mgr-play div.fin{color:var(--acc,#c9fa4b);font-weight:700;font-size:15.5px}

/* ---------- esquina ---------- */
.mgr-esq{width:100%;text-align:left;background:var(--card,#171b25);
  border:1px solid var(--line,#272d3b);border-radius:13px;padding:13px 14px;margin-bottom:8px;
  display:flex;align-items:center;gap:11px}
.mgr-esq b{font-family:'Barlow Condensed',sans-serif;font-size:17px;text-transform:uppercase;flex:1}
.mgr-esq small{font-size:11.5px;color:var(--tx3,#67708a);display:block;margin-top:2px;
  font-family:Inter,sans-serif;text-transform:none;font-weight:400}
.mgr-esq.rem{border-color:var(--red,#ff4d5e)}
.mgr-esq.rem b{color:var(--red,#ff4d5e)}

/* ---------- veredicto ---------- */
.mgr-ver{text-align:center;padding:22px 14px}
.mgr-ver h2{font-size:42px;line-height:1}
.mgr-ver h2.g{color:var(--grn,#3ddc84)} .mgr-ver h2.l{color:var(--red,#ff4d5e)}
.mgr-ver p{font-size:13.5px;color:var(--tx2,#99a2b5);margin:7px 0 0}
.mgr-ver .eur{font-family:'Barlow Condensed',sans-serif;font-size:32px;color:var(--acc,#c9fa4b);margin-top:14px}

/* ---------- varios ---------- */
.mgr-pick{position:fixed;inset:0;z-index:200;background:var(--bg,#0b0d12);
  display:flex;flex-direction:column;justify-content:center;gap:14px;padding:24px}
.mgr-pick .tt{text-align:center;margin-bottom:6px}
.mgr-pick .tt h2{font-size:30px;margin:0 0 6px}
.mgr-pick .tt p{font-size:13.5px;color:var(--tx2,#99a2b5);margin:0}
.mgr-card{width:100%;max-width:420px;margin:0 auto;text-align:left;
  background:var(--card,#171b25);border:1px solid var(--line,#272d3b);border-radius:16px;padding:17px 18px}
.mgr-card b{display:block;font-family:'Barlow Condensed',sans-serif;font-size:21px;
  text-transform:uppercase;margin-bottom:4px}
.mgr-card span{font-size:13px;color:var(--tx2,#99a2b5);line-height:1.45}
.mgr-card:active{border-color:var(--acc,#c9fa4b)}
.mgr-bar{height:7px;border-radius:5px;background:var(--line,#272d3b);overflow:hidden;margin-top:6px}
.mgr-bar i{display:block;height:100%;background:var(--acc,#c9fa4b);transition:width .15s}
.mgr-at{margin-bottom:13px}
.mgr-at .l{display:flex;align-items:baseline;gap:8px;font-size:13.5px;margin-bottom:3px}
.mgr-at .l b{font-size:14px}
.mgr-at .l span{color:var(--tx3,#67708a);font-size:11.5px;flex:1}
.mgr-at .l i{font-style:normal;font-variant-numeric:tabular-nums;font-weight:700;font-size:15px}
.mgr-at input[type=range]{width:100%;accent-color:var(--acc,#c9fa4b)}
.mgr-at .pr{font-size:11px;color:var(--tx3,#67708a)}
.mgr-cred{position:sticky;top:0;z-index:5;background:var(--bg,#0b0d12);padding:9px 0 11px;margin-bottom:4px}
.mgr-cred .n{display:flex;justify-content:space-between;font-size:13.5px;margin-bottom:2px}
.mgr-cred .n b{font-variant-numeric:tabular-nums}
.mgr-cred.mal .n b{color:var(--red,#ff4d5e)}
.mgr-pill{display:inline-block;background:var(--line,#272d3b);border-radius:999px;
  padding:3px 10px;font-size:11.5px;font-weight:600;margin-right:5px}
.mgr-cat{display:flex;flex-wrap:wrap;gap:6px}
.mgr-cat button{background:var(--card2,#1e2330);border:1px solid var(--line,#272d3b);
  border-radius:10px;padding:8px 12px;font-size:12.5px;font-weight:600;color:var(--tx2,#99a2b5)}
.mgr-cat button[aria-pressed=true]{border-color:var(--acc,#c9fa4b);color:var(--acc,#c9fa4b)}
.mgr-nota{font-size:12.5px;color:var(--tx3,#67708a);line-height:1.5;margin-top:5px}
.mgr-volver{background:none;border:1px solid var(--line,#272d3b);border-radius:9px;
  padding:5px 9px;font-size:11.5px;font-weight:700;color:var(--tx2,#99a2b5);flex:none}

/* ---------- NOCHE DE PELEAS ---------- */
#mgr{position:relative}
#mgr::before{content:"";position:fixed;left:50%;top:-140px;width:560px;height:420px;
  transform:translateX(-50%);pointer-events:none;z-index:-1;
  background:radial-gradient(ellipse at center,rgba(201,250,75,.10),transparent 68%)}
.mgr-hero{position:relative;overflow:hidden;
  background:linear-gradient(158deg,#222838,#161a24 62%,#12151d)}
.mgr-hero::after{content:"";position:absolute;inset:0 0 auto 0;height:2px;
  background:linear-gradient(90deg,transparent,var(--acc,#c9fa4b),transparent);opacity:.55}
.mgr-rec b{text-shadow:0 0 26px rgba(201,250,75,.35)}
.mgr-av{box-shadow:0 6px 18px rgba(0,0,0,.45),inset 0 1px 0 rgba(255,255,255,.3)}

/* el dinero es oro, no verde lima */
.mgr-of .eur,.mgr-ver .eur{color:#f3c74f;text-shadow:0 0 22px rgba(243,199,79,.3)}

/* lo que te reclama, late */
@keyframes latido{0%,100%{box-shadow:0 0 0 0 rgba(201,250,75,.42)}
  70%{box-shadow:0 0 0 13px rgba(201,250,75,0)}}
.mgr-ficha{animation:latido 2.6s infinite}
.seg button.hay::after{content:"";display:inline-block;width:7px;height:7px;border-radius:50%;
  background:var(--acc,#c9fa4b);margin-left:6px;vertical-align:1px;animation:latido 2s infinite}

/* el cage, con su foco */
.mgr-cage{background:
  radial-gradient(120% 90% at 50% -10%,rgba(90,169,255,.09),transparent 60%),
  linear-gradient(170deg,#1b2030,#14171f)}
.mgr-vs .q h4{text-shadow:0 2px 14px rgba(0,0,0,.6)}

/* el veredicto entra, no aparece */
@keyframes entra{0%{opacity:0;transform:scale(.82)}60%{transform:scale(1.04)}100%{opacity:1;transform:scale(1)}}
.mgr-ver h2{animation:entra .55s cubic-bezier(.2,.9,.3,1.2) both;letter-spacing:-1px}
.mgr-ver h2.g{text-shadow:0 0 42px rgba(61,220,132,.45)}
.mgr-ver h2.l{text-shadow:0 0 42px rgba(255,77,94,.35)}
.mgr-ver .eur{animation:entra .5s .25s cubic-bezier(.2,.9,.3,1.2) both}

/* el momento te interrumpe de verdad */
@keyframes aviso{0%{background:rgba(255,179,64,0)}35%{background:rgba(255,179,64,.16)}100%{background:rgba(255,179,64,0)}}
.mgr-momento h4{animation:aviso 1.1s ease-out 2}
.mgr-esq{transition:transform .12s,border-color .12s}
.mgr-esq:active{transform:scale(.985);border-color:var(--acc,#c9fa4b)}

/* las barras brillan por dentro */
.mgr-hp i{box-shadow:none}
.mgr-a .b i{color:var(--acc,#c9fa4b)}
.mgr-medidor .b i{color:var(--acc)}
.mgr-medidor.cache .b i{color:var(--amb,#ffb340)}
.mgr-hp i{color:var(--grn,#3ddc84)}
.mgr-hp.bajo i{color:var(--amb,#ffb340)}
.mgr-hp.critico i{color:var(--red,#ff4d5e)}

/* el escalón donde estás, iluminado */
.mgr-esc .p.aqui{background:linear-gradient(90deg,rgba(201,250,75,.10),transparent);
  box-shadow:0 0 22px rgba(201,250,75,.10)}

#mgrModo{background:none;border:1px solid var(--line,#272d3b);border-radius:9px;
  padding:5px 9px;font-size:11.5px;font-weight:700;color:var(--tx2,#99a2b5);flex:none;margin-left:8px}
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
  document.body.classList.toggle("mgr", esMgr);   // enciende el tema pizarra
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
    '<div class="logo"><span class="mgr-chapa" id="mgHdIni">—</span>' +
    '<span style="min-width:0"><b id="mgHdNom">Manager</b><small id="mgHdEsc">—</small></span></div>' +
    '<div class="purse"><div class="v num" id="mgHdDin">—</div><div class="l">en el gimnasio</div></div>' +
    '<button class="mgr-salir" id="mgrSalir">Liga<br>Combate</button></div>';
  document.body.insertBefore(h, document.body.firstChild);
  h.querySelector("#mgrSalir").onclick = () => muestraModo("liga");
  return h;
}

function refrescaBarra(p, car, gim) {
  barraMgr();
  const n = $("#mgHdNom"), e = $("#mgHdEsc"), d = $("#mgHdDin");
  const ini = $("#mgHdIni");
  if (ini && p) ini.textContent = iniciales(p.nombre);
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
    '<button class="mgr-card" data-m="liga"><b>Liga Combate</b>' +
    '<span>Apuestas sobre peleas reales de UFC y WOW, con tus amigos.</span></button>' +
    '<button class="mgr-card" data-m="manager"><b>Modo Manager</b>' +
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

// La escalera. Siete escalones, de la calle a la grande.
//   nombre, fuerza del rival, victorias para subir, bolsa base,
//   asaltos, ¿se puede entrenar?, fase del récord, qué es ese sitio
const ESCALERA = [
  ["La calle",           316, 2,   8, 1, false, "calle",
   "Sin reglas, sin médico y sin récord. Cobras lo que apuestan por ti."],
  ["Gimnasio de barrio", 344, 3,   0, 2, true,  "amateur",
   "Alguien te ha metido dentro. Aquí se aprende."],
  ["Veladas de barrio",  372, 4,  18, 3, true,  "amateur",
   "Polideportivos y sótanos. Tu primera bolsa, en un sobre."],
  ["Circuito regional",  400, 4,  40, 3, true,  "pro",
   "Te haces profesional. Tu récord empieza a contar de verdad."],
  ["Promotora nacional", 428, 4,  85, 3, true,  "pro",
   "Contrato, cartel con tu cara y un cinturón que defender."],
  ["Circuito europeo",   454, 4, 170, 3, true,  "pro",
   "Aquí peleas sabiendo que los de arriba te están mirando."],
  ["La grande",          478, 5, 350, 3, true,  "pro",
   "Ya estás dentro. Lo que queda es el cinturón."],
];
const FASES = { calle: ["v_calle", "d_calle"], amateur: ["v_am", "d_am"], pro: ["victorias", "derrotas"] };
const TOPE_COMPRA = 2;          // puntos sueltos entre pelea y pelea

// Lo que cuesta cada cosa de energía. Todo bebe del mismo sitio.
// La energía bloquea lo FÍSICO y nada más. Pelear y entrenar cuestan.
// Hablar, negociar, leer, planificar y comprar son gratis: cuando se te
// acaba la energía no se acaba el juego, se acaba el gimnasio.
const ENERGIA = { pelear: 28, sesion: 14, campania: 0, relacion: 0 };

const TOPE_ATRIB = 99;          // el límite físico, no un techo de diseño

// Lo que cuesta el SIGUIENTE punto de un atributo. No hay techo que te
// diga "no puedes": lo que hay es que cada punto cuesta más que el
// anterior. Por eso llegar a 95 es una gesta y no un trámite.
const precioPunto = v =>
  v < 68 ? 10 : v < 76 ? 24 : v < 83 ? 55 : v < 88 ? 110 :
  v < 92 ? 210 : v < 96 ? 420 : 800;

// Las sesiones ya no dan puntos sueltos: dan PREPARACIÓN, que cuaja en
// puntos al precio de arriba. El sparring da el doble y puede costarte.
const SESIONES = {
  tecnica:  { et: "Técnica",  prep: 60,  dice: "Pulir lo que ya sabe hacer", riesgo: 0,
              campos: ["tecnica", "suelo", "lucha"] },
  fisico:   { et: "Físico",   prep: 60,  dice: "Correr, pesas y aguantar",   riesgo: 0,
              campos: ["cardio", "pegada"] },
  sparring: { et: "Sparring", prep: 120, dice: "Lo que más sube, y lo que más duele", riesgo: 0.20,
              campos: ["pegada", "tecnica", "lucha", "suelo", "cardio"] },
};

// El entrenador rinde más si te llevas bien con él: de 0.75 a 1.25.
const trato = rel => 0.75 + 0.5 * ((rel == null ? 50 : rel) / 100);

// ---------- ESTANTE 3: el gimnasio (permanente, sobrevive a la retirada)
// Cada nivel hace que entrenar ESE atributo produzca un 22% más, para
// siempre. Es lo que hace que el peleador que venga detrás llegue antes.
const GIM_MAX = 6;
const GIMNASIO = {
  pegada: "Saco pesado", tecnica: "Ring", lucha: "Jaula",
  suelo: "Tatami", cardio: "Zona de físico",
};
const costeGim = n => Math.round(400 * Math.pow(3, n));
const produce = (gim, at) => Math.pow(1.22, gim["gim_" + at] || 0);

// ---------- ESTANTE 2: el equipo (del peleador, muere con él)
// Cada nivel le da un 5% más de ese atributo, y se nota en la barra ya.
const EQ_MAX = 5;
const EQUIPO = {
  pegada: "Guantillas", tecnica: "Manoplas", lucha: "Muñeco de agarre",
  suelo: "Quimono de rodaje", cardio: "Cuerda",
};
const costeEq = n => Math.round(150 * Math.pow(2.8, n));
const bonoEq = (car, at, v) => Math.round(v * 0.05 * ((car && car["eq_" + at]) || 0));

// El peleador tal y como sale a pelear: lo suyo, más el equipo que le
// has comprado, más el sparring de nivel si lo contrataste para esta.
function paraPelear(p, car) {
  const plus = (car && car.plus_prox) || 0;
  const q = { ...p };
  for (const [k] of ATRIB) {
    q[k] = Math.min(TOPE_ATRIB, p[k] + bonoEq(car, k, p[k]) + plus);
  }
  return q;
}

// Un punto suelto cuesta el precio del atributo y, además, un 35% más
// por cada punto que ya hayas comprado en esta carrera.
const costePunto = (v, comprados) =>
  Math.round(precioPunto(v) * 1.2 * Math.pow(1.35, comprados || 0));

// ---------- ESTANTE 1: consumibles
const CONSUMIBLES = {
  energia:  { et: "Bebida de recuperación", precio: 60,
              dice: "Te devuelve 40 de energía, ahora mismo" },
  fisio:    { et: "Fisioterapia", precio: 40,
              dice: "Te quita lo de venir tocado" },
  sparring: { et: "Sparring de nivel", precio: 120,
              dice: "Un compañero bueno para preparar la próxima: +4 a todo, solo esa pelea" },
};

const riesgoLesion = (tipo, nivelInst) =>
  Math.max(0, SESIONES[tipo].riesgo - 0.02 * nivelInst);

const INSTAL_MAX = 5;
const costeInstal = n => Math.round(500 * Math.pow(2, n));
const sesionesDe = gim => 3 + ((gim.nivel_instalaciones || 0) >= 3 ? 1 : 0);

// Preparación que da una sesión: lo suyo x gimnasio x trato del entrenador
const prepSesion = (tipo, gim, at, rel) =>
  Math.round(SESIONES[tipo].prep * produce(gim, at) * trato(rel));

// El caché decide lo que cobras. Tope para que no sea una bola de nieve.
const multiplicadorCache = c => 0.6 + 1.9 * Math.min(1, (c || 0) / 1000);

// Cuánto caché mueve una pelea. Acabarla vale mucho más que ganarla a puntos.
function cacheDeLaPelea(gane, metodo, asalto, escalon, dificultad) {
  if (!gane) return -(26 + 6 * escalon);
  let g = 14 + 5 * escalon;
  if (metodo === "KO/TKO") g *= 2.1;
  else if (metodo === "Sumision") g *= 1.8;
  else g *= 0.85;                       // la decisión aburre
  if (asalto === 1) g *= 1.25;
  if (dificultad === "PELIGROSO") g *= 1.5;
  else if (dificultad === "ASEQUIBLE") g *= 0.6;
  return Math.round(g);
}

// Quién manda en cada escalón. Te fichan ellos, no subes solo.
// Tu entrenador es una persona, no una función. Te toca uno y es el
// tuyo durante toda la carrera.
const ENTRENADORES = ["Quique", "Nando", "Sergei", "Chema", "Toni", "Valentín"];
const entrenadorDe = p => ENTRENADORES[
  Math.abs(String(p && p.id || "x").split("").reduce((a, c) => a + c.charCodeAt(0), 0)) % ENTRENADORES.length];

const PROMOTORES = [
  null,
  { n: "Paco Ibarra",    g: "Gimnasio Ibarra",      d: "Te vi en el descampado. Pegas, pero no sabes lo que haces. Ven el lunes a las siete." },
  { n: "Rubén Olmedo",   g: "Veladas Olmedo",       d: "Tengo una velada el día 14 en el polideportivo. Cien euros y la gente que traigas." },
  { n: "Marta Seoane",   g: "Circuito Levante",     d: "Esto ya es profesional. Lo que hagas aquí te sigue toda la carrera. ¿Estás seguro?" },
  { n: "Dani Vilaplana", g: "Promotora Hierro",     d: "Contrato de cuatro peleas. Cartel, foto y cinturón si llegas. Firma aquí." },
  { n: "Karel Novák",    g: "Iron Cage Europe",     d: "En Europa se pelea distinto. Si aguantas dos años, los de arriba te llaman ellos." },
  { n: "La grande",      g: "",                     d: "Han llamado. No hace falta que te diga quiénes." },
];

const MARCAS = [
  [], // nivel 0
  ["Asador El Molino", "Talleres Nevado", "Batidos Maxxor", "Bar La Esquina", "Neumáticos Rubio"],
  ["Kombat Wear", "Isotonic X", "Gimnasios Volcán", "Fisio Red", "Guantes Tramo"],
  ["Vantor", "Nordika Sport", "Kaizen Fightwear", "Zenit Energy"],
];

const NOMBRES = ["Marco","Dani","Iván","Hugo","Rubén","Aitor","Sergio","Nico","Bilal",
  "Tom","Kevin","Luka","Dragan","Pavel","Yusuf","Diego","Pablo","Óscar","Adrián","Mateo"];
const APELLIDOS = ["Ferreira","Kowalski","Prats","Petrov","Mendes","Osei","Varela","Nikolić",
  "Duarte","Bakker","Rossi","Colombo","Navarro","Haddad","Lindgren","Moyano","Esteche",
  "Brito","Fiore","Belk","Vasilev","Okafor"];
function colorDe(semilla) {
  let h = 0; const t = String(semilla || "x");
  for (let i = 0; i < t.length; i++) h = (h * 31 + t.charCodeAt(i)) >>> 0;
  // Apagados a propósito: son chapas de identificación, no caramelos.
  // Con la saturación alta cantaban muchísimo contra el azul de la app.
  return "hsl(" + (h % 360) + " 34% 44%)";
}
// En el cara a cara va el apellido solo, como en los carteles de pelea.
function apellidoDe(nm) {
  const p = String(nm || "").trim().split(/\s+/);
  return (p.length > 1 ? p[p.length - 1] : p[0]) || "?";
}
function iniciales(nm) {
  const p = String(nm || "?").trim().split(/\s+/);
  return ((p[0] || "?")[0] + (p[1] ? p[1][0] : "")).toUpperCase();
}
// El rayo del coste: va pegado al botón que lo gasta, no en una leyenda.
const RAYO_SVG = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M13 2L4.5 13H11l-1 9 8.5-11H12l1-9z"/></svg>';
const rayo = (n, sobre) =>
  '<span class="mgr-rayo' + (sobre ? ' sobre' : '') + '">' + RAYO_SVG + n + '</span>';

// La energía por segmentos: diez trozos que se van apagando.
function segEnergia(v) {
  let h = '<div class="mgr-seg">';
  for (let i = 0; i < 10; i++) {
    const lleno = Math.max(0, Math.min(1, v / 10 - i));
    h += '<i><u style="width:' + Math.round(lleno * 100) + '%"></u></i>';
  }
  return h + '</div>';
}

function barraAt(nom, v, resalta) {
  return '<div class="mgr-a' + (resalta ? ' sube' : '') + '"><div class="t">' +
    '<span>' + nom + '</span><b>' + v + '</b></div>' +
    '<div class="b"><i style="width:' + anchoBarra(v) + '%"></i></div></div>';
}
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
// El "a ojo" se calcula SIEMPRE igual para el mismo rival: si cambiara
// cada vez que se repinta la pantalla, no te podrías fiar de nada.
const BANDAS = [[0, "muy baja"], [52, "baja"], [62, "media"], [72, "media-alta"], [82, "alta"]];
function ruidoFijo(semilla) {
  let h = 2166136261;
  const t = String(semilla);
  for (let i = 0; i < t.length; i++) { h ^= t.charCodeAt(i); h = Math.imul(h, 16777619); }
  return ((h >>> 0) % 7) - 3;            // siempre entre -3 y +3
}
const aOjoV = (r, campo) => Math.max(20, Math.min(95, r[campo] + ruidoFijo(r.nombre + campo)));
// La barra estira el tramo util (30 a 95). Si fuera de 0 a 95, un 60 y un 85
// se verian casi iguales y todos los rivales parecerian el mismo.
const anchoBarra = v => Math.max(6, Math.min(100, Math.round(100 * (v - 28) / 67)));
function aOjo(v) {
  let et = "media";
  for (const [lim, nom] of BANDAS) if (v >= lim) et = nom;
  return et;
}
function fichaRival(r) {
  return '<div style="font-size:13px;color:var(--tx2);line-height:1.6">' +
    '<b style="color:var(--tx1,#e8ecf3);font-size:14.5px">' + esc(r.nombre) + '</b> · ' +
    esc(r.record) + ' · ' + estiloNombre(r.estilo) + '<br>' +
    'Pegada ' + aOjo(aOjoV(r, "pegada")) + ' · técnica ' + aOjo(aOjoV(r, "tecnica")) + '<br>' +
    'Lucha ' + aOjo(aOjoV(r, "lucha")) + ' · suelo ' + aOjo(aOjoV(r, "suelo")) +
    ' · cardio ' + aOjo(aOjoV(r, "cardio")) +
    '</div>';
}


// Lo que suma un peleador, para poder compararlos de un vistazo.
const fuerzaDe = f => f.pegada + f.tecnica + f.lucha + f.suelo + f.cardio + f.menton;

// La etiqueta sale del rival que de verdad ha salido, no de la casilla
// que le tocaba. Así la etiqueta nunca te miente.
function dificultad(rival, p) {
  const d = fuerzaDe(rival) - fuerzaDe(p);
  if (d <= -28) return { et: "ASEQUIBLE", col: "var(--grn,#3ddc84)", d };
  if (d >= 28)  return { et: "PELIGROSO", col: "var(--red,#ff4d5e)", d };
  return { et: "PAREJO", col: "var(--tx2,#99a2b5)", d };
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
  // Una por debajo, una a tu nivel y una por encima. Pero la bolsa la
  // decide lo dura que ha salido de verdad, no la casilla.
  const filas = [-1, 0, 1].map(salto => {
    const niv = Math.max(0, Math.min(5, car.escalon + salto));
    const r = generaRival(niv, p.categoria);
    const d = fuerzaDe(r) - fuerzaDe(p);
    const mult = Math.max(0.6, Math.min(1.8, 1 + d / 170));
    return {
      carrera_id: car.id,
      rival: r,
      bolsa: Math.max(1, Math.round(base * mult * multiplicadorCache(car.cache))),
      categoria: p.categoria,
      asaltos: ESCALERA[car.escalon][4],
      titulo: false,
    };
  }).sort((a, b) => fuerzaDe(a.rival) - fuerzaDe(b.rival));
  S.generando = sb.from("mgr_ofertas").insert(filas).select()
    .then(r => (r.data || []).slice(0, 3));
  const nuevas = await S.generando;
  S.generando = null;
  return nuevas;
}

// --------------------------------------------------- pantalla de carrera
// El récord que toca según dónde estés.
const faseDe = escalon => ESCALERA[escalon][6];
function recordDe(car, fase) {
  const [v, d] = FASES[fase];
  return [car[v] || 0, car[d] || 0];
}
function recordVisible(car) {
  const f = faseDe(car.escalon);
  const [v, d] = recordDe(car, f);
  const et = f === "calle" ? "la calle" : f === "amateur" ? "amateur" : "profesional";
  // La calle no es un récord, es un pasado: desaparece en cuanto sales
  // de ella. El amateur sí te acompaña, porque ya cuenta de verdad.
  const otros = [];
  if (f === "pro" && (car.v_am || car.d_am)) {
    otros.push({ v: (car.v_am || 0) + "-" + (car.d_am || 0), et: "amateur" });
  }
  return { v, d, et, otros };
}

const CAT_LIM = k => (CATEGORIAS.find(x => x[0] === k) || [])[2] || 77;


// Supabase devuelve la carrera como objeto (es una por peleador), pero
// según la versión puede venir como lista. Aceptamos las dos formas.
function carreraDe(p) {
  const c = p && p.mgr_carreras;
  if (!c) return null;
  return Array.isArray(c) ? (c[0] || null) : c;
}

const DIAS = ["LUN", "MAR", "MIÉ", "JUE", "VIE", "SÁB", "DOM"];

// Lo que puedes poner en un día. "va" es a dónde te lleva hacerlo.
const PLANES = {
  tecnica:  { et: "Técnica",     va: "campamento", dice: "Pulir lo que ya sabe" },
  fisico:   { et: "Físico",      va: "campamento", dice: "Correr, pesas y aguantar" },
  sparring: { et: "Sparring",    va: "campamento", dice: "Lo que más sube y lo que más duele" },
  descanso: { et: "Descansar",   va: null,         dice: "Se le quita lo tocado" },
  promotor: { et: "Ver a Paco",  va: "peleas",     dice: "A ver qué carteles hay" },
  tienda:   { et: "Ir a la tienda", va: "gimnasio", dice: "Gastar o seguir ahorrando" },
  // Este no se elige desde la semana: se gasta solo cuando estudias al
  // rival desde su pelea. Por eso va como fijo.
  estudiar: { et: "Verlo pelear",  va: "peleas",   dice: "Mirar cintas del que te toca", fijo: true },
  // Estos dos no los eliges tú: te los pone el calendario cuando
  // aceptas una pelea.
  pesaje:   { et: "Pesaje",      va: null,         dice: "Hay que dar el peso", fijo: true },
  pelea:    { et: "Pelea",       va: "peleas",     dice: "El día", fijo: true },
};
const ELEGIBLES = Object.entries(PLANES).filter(([, P_]) => !P_.fijo);

// El plan puede llegar como lista ya hecha o como texto, según por
// dónde venga. Que aguante las dos.
function planDe(car) {
  let p = car && car.plan;
  if (typeof p === "string") { try { p = JSON.parse(p); } catch (e) { p = []; } }
  return Array.isArray(p) ? p.slice() : [];
}

// El barrio: a dónde puedes ir en cualquier momento, sin gastar nada.
function barraBarrio(activa) {
  const sitios = [["bandeja", "Bandeja"], ["peleas", "El bar"],
                  ["campamento", "El gimnasio"], ["gimnasio", "La tienda"]];
  return '<div class="seg" style="margin-bottom:10px">' + sitios.map(([k, n]) =>
    '<button data-tab="' + k + '" aria-pressed="' + (k === activa) + '"' +
    (k === "bandeja" && S.sinLeer ? ' class="hay"' : '') + '>' + n + '</button>'
  ).join("") + '</div>';
}

function barraPestanas(activa) {
  if (activa === "semana") return "";
  return '<button class="mgr-volver" data-tab="semana" ' +
    'style="margin-bottom:10px">&lsaquo; La semana</button>' + barraBarrio(activa);
}

// La semana: repartes los días y avanzas. Es la pantalla de inicio.
function pintaSemana(p, car, gim, energia) {
  const hoy = car.dia_semana || 0;
  const plan = planDe(car);
  let h = '<div style="display:flex;align-items:baseline;gap:9px;margin:2px 0 12px">' +
    '<span style="font-family:\'Barlow Condensed\',sans-serif;font-size:23px;font-weight:700">' +
    'SEMANA ' + (car.semana || 1) + '</span><span style="flex:1"></span>' +
    '<span style="font-size:12px;color:var(--tx2)">' + DIAS[hoy] + ', hoy</span></div>';

  for (let d = 0; d < 7; d++) {
    const k = plan[d], P_ = k ? PLANES[k] : null;
    const pasado = d < hoy, es = d === hoy;
    h += '<div class="box" data-dia="' + d + '" style="margin-bottom:7px;padding:10px 12px;' +
      'display:flex;align-items:center;gap:11px;cursor:pointer' +
      (pasado ? ';opacity:.5' : '') +
      (es ? ';border-color:var(--acc)' : '') + '">' +
      '<span style="font-family:\'Barlow Condensed\',sans-serif;font-size:' + (es ? 16 : 14) +
      'px;font-weight:700;width:30px;flex:none;color:' + (es ? 'var(--acc)' : 'var(--tx2)') + '">' +
      DIAS[d] + '</span>' +
      '<div style="flex:1;min-width:0">' +
      (P_ ? '<div style="font-size:14px;font-weight:600">' + esc(P_.et) + '</div>' +
            '<div style="font-size:12px;color:var(--tx2);margin-top:1px">' + esc(P_.dice) + '</div>'
          : '<div style="font-size:13.5px;color:var(--tx3,#79828F)">' +
            (pasado ? 'No hiciste nada' : 'Sin plan') + '</div>') +
      '</div>' +
      (es && !pasado
        ? '<span class="mgr-pill" style="background:var(--acc);color:var(--acc-tx);font-weight:700">' +
          (P_ && P_.va ? 'IR' : 'ELEGIR') + '</span>'
        : '') +
      '</div>';
  }

  if (S.eligiendo != null) {
    h += '<div class="box" style="margin:9px 0 2px"><div class="mgr-nota" style="margin-bottom:9px">' +
      '¿Qué hace el ' + DIAS[S.eligiendo] + '?</div><div class="mgr-cat">' +
      ELEGIBLES.map(([k, P_]) =>
        '<button data-plan="' + k + '">' + esc(P_.et) + '</button>').join("") +
      '</div></div>';
  }

  h += '<button class="btn" id="mgAvanza" style="margin-top:12px">' +
    (hoy >= 6 ? 'Acabar la semana' : 'Avanzar al ' + DIAS[hoy + 1]) + '</button>';
  h += '<div class="mgr-nota" style="margin-top:9px">Repartes la semana y avanzas. ' +
    'Pelear y entrenar gastan energía; todo lo demás es gratis.</div>';
  return h;
}

function cableaSemana(p, car, gim) {
  const c = contenedor();
  c.querySelectorAll("[data-dia]").forEach(b => b.onclick = () => {
    const d = Number(b.dataset.dia);
    if (d < (car.dia_semana || 0)) return;
    const k = planDe(car)[d];
    if (k && PLANES[k] && PLANES[k].fijo) {
      if (PLANES[k].va) { S.tab = PLANES[k].va; S.eligiendo = null; pinta(); }
      return;
    }
    if (d === (car.dia_semana || 0) && k && PLANES[k] && PLANES[k].va) {
      S.tab = PLANES[k].va; S.eligiendo = null; pinta(); return;
    }
    S.eligiendo = S.eligiendo === d ? null : d;
    pinta();
  });
  c.querySelectorAll("[data-plan]").forEach(b => b.onclick = async () => {
    const plan = planDe(car);
    while (plan.length < 7) plan.push(null);
    plan[S.eligiendo] = b.dataset.plan;
    S.eligiendo = null;
    await sb.from("mgr_carreras").update({ plan }).eq("id", car.id);
    await cargar(); pinta();
  });
  // El botón de la pelea que tienes firmada. Se pinta en el inicio y se
  // cablea aquí, que es donde vive el inicio.
  const bv = c.querySelector("[data-viene]");
  if (bv) bv.onclick = () => {
    const o = S.firmada;
    if (o) pantallaSemana(o, car, p);
  };

  const av = $("#mgAvanza");
  if (av) av.onclick = async () => {
    av.disabled = true;
    const hoy = planDe(car)[car.dia_semana || 0];

    // Un recado no se hace solo: te lleva allí y el día no corre.
    if (RECADOS.includes(hoy)) {
      S.tab = PLANES[hoy].va;
      S.aviso = "Hoy tocaba " + PLANES[hoy].et.toLowerCase() +
        ". Hazlo y luego pasas el día.";
      av.disabled = false;
      pinta();
      return;
    }

    const parte = await ejecutaDia(car, p, S.gimnasio || gim || {}, hoy);
    if (parte === null) {
      S.aviso = "Hoy es día de " + (PLANES[hoy] || { et: hoy }).et.toLowerCase() +
        ". Eso lo llevas tú.";
      av.disabled = false;
      pinta();
      return;
    }
    const { data } = await sb.rpc("mgr_avanza_dia", { p_carrera: car.id });
    const r = Array.isArray(data) ? data[0] : data;
    S.eligiendo = null;
    if (r && r.nueva_semana) {
      try { await corredCircuito({ ...car, semana: r.semana }); } catch (e) {}
      S.aviso = parte + " Y se acaba la semana: amaneces con la energía llena.";
    } else {
      S.aviso = parte;
    }
    await cargar(); pinta();
  };
}

function cableaPestanas(c) {
  c.querySelectorAll("[data-tab]").forEach(b => b.onclick = () => {
    S.tab = b.dataset.tab;
    S.eligiendo = null;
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
  const { data: energia } = await sb.rpc("mgr_energia", { p_carrera: car.id });
  const restan = Math.floor((energia || 0) / ENERGIA.pelear);
  S.gimnasio = gim;
  refrescaBarra(p, car, gim);

  const hechas = (await sb.rpc("mgr_sesiones_hechas", { p_carrera: car.id })).data || 0;
  // Lo que te espera y lo que has hecho: las dos cosas que te hacen
  // querer abrir la app otra vez.
  const [firmada, ultimas] = await Promise.all([
    car.firmada
      ? sb.from("mgr_ofertas").select("*").eq("id", car.firmada).maybeSingle()
          .then(r => r.data || null).catch(() => null)
      : Promise.resolve(null),
    // Sin ordenar por columna: no todas las instalaciones llaman igual a la
    // fecha, y si fallara el nombre el historial saldría vacío sin avisar.
    // Se ordena aquí con la que haya.
    sb.from("mgr_peleas").select("*").eq("carrera_id", car.id).limit(60)
      .then(r => ordenaPeleas(r.data || []).slice(0, 3)).catch(() => []),
  ]);
  S.firmada = firmada;
  const { count: sinLeer } = await sb.from("mgr_mensajes")
    .select("id", { count: "exact", head: true })
    .eq("carrera_id", car.id).eq("leido", false);
  S.sinLeer = (sinLeer || 0) > 0 ||
    ((car.victorias_escalon || 0) >= ESCALERA[car.escalon][2] && car.escalon < ESCALERA.length - 1);
  S.hechas = hechas;
  const esc_ = ESCALERA[car.escalon];
  S.tab = S.tab || "bandeja";
  let h = cabecera(p.nombre);
  if (S.aviso) {
    h += '<div class="box" style="margin-bottom:10px;border-color:var(--acc,#c3f53c)">' +
      '<div style="font-size:13.5px">' + esc(S.aviso) + '</div></div>';
    S.aviso = null;
  }
  h += barraPestanas(S.tab);

  // La ficha (licencia, lo que viene, historial y ruta) es el INICIO, no el
  // papel pintado de toda la app. Antes se repetía en las cuatro pestañas y
  // había que scrollear pantalla y media de lo mismo para llegar a nada.
  let ficha = "";
  // --- la licencia: lo que un peleador lleva en el bolsillo
  const rec = recordVisible(car);
  const cache = car.cache || 0;
  const mult = multiplicadorCache(cache);
  const lic = String(Math.abs(String(p.id).split("").reduce((x, c) => x * 31 + c.charCodeAt(0), 7)) % 9000 + 1000);

  ficha += '<div class="mgr-hero"><div class="mgr-lic">' +
    '<span class="n">LICENCIA FEDERATIVA · ' + lic + '-B</span></div>' +
    '<div class="mgr-id">' +
    '<div class="mgr-foto">' + iniciales(p.nombre) + '</div>' +
    '<div class="nm"><h3>' + esc(p.nombre) + '</h3><small>' +
    esc((CATEGORIAS.find(x => x[0] === p.categoria) || [])[1] || p.categoria) +
    ' · ' + p.peso_natural + ' kg' + (p.apodo ? ' · «' + esc(p.apodo) + '»' : ' · sin apodo') +
    '</small></div></div>' +
    '<div class="mgr-tira"><div class="pri"><b>' + rec.v + '-' + rec.d + '</b>' +
    '<span>' + esc(rec.et) + '</span></div>' +
    rec.otros.map(o => '<div><b>' + esc(o.v) + '</b><span>' + esc(o.et) + '</span></div>').join("") +
    '</div>' +
    '<div class="mgr-ats">' +
    ATRIB.map(([k, n]) => barraAt(n, p[k], false)).join("") +
    barraAt("Mentón", p.menton, false) + '</div>' +
    '<div class="mgr-medidor"><div class="t"><span>Energía de hoy</span><b>' +
    energia + ' <span style="color:var(--tx3);font-size:13px">/100</span></b></div>' +
    segEnergia(energia) + '</div>' +
    '<div class="mgr-medidor cache"><div class="t"><span>Caché</span>' +
    '<b>' + cache + ' <span style="color:var(--tx3);font-size:13px">bolsa ×' +
    mult.toFixed(2).replace(".", ",") + '</span></b></div>' +
    '<div class="b"><i style="width:' + Math.round(100 * cache / 1000) + '%"></i></div></div>' +
    '</div>';

  // --- lo que viene: lo primero de verdad, pegado a la licencia
  ficha += pintaLoQueViene(car, firmada);
  ficha += pintaUltimas(ultimas);

  // --- la ruta: de dónde vienes, dónde estás y qué te espera.
  //     Lo lejano se intuye, no se lista.
  const esc0 = car.escalon, falta0 = esc_[2] - (car.victorias_escalon || 0);
  ficha += '<div class="mgr-ruta">';
  if (esc0 > 0) {
    ficha += '<div class="atras"><svg viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
      'stroke-width="2.4" stroke-linecap="round" aria-hidden="true"><path d="M20 6L9 17l-5-5"/></svg>' +
      '<span>' + esc(ESCALERA[esc0 - 1][0]) + '</span></div>';
  }
  ficha += '<div class="aqui"><div class="t">' +
    '<b>' + esc(ESCALERA[esc0][0]) + '</b><span>' +
    (falta0 <= 0 ? 'ya está' : falta0 + (falta0 === 1 ? ' victoria' : ' victorias')) + '</span></div>' +
    '<div class="barras">' +
    Array.from({ length: esc_[2] }, (_, i) =>
      '<i' + (i < (car.victorias_escalon || 0) ? ' class="on"' : '') + '></i>').join("") +
    '</div><div class="d">' + esc(ESCALERA[esc0][7]) + '</div></div>';
  if (esc0 < ESCALERA.length - 1) {
    ficha += '<div class="luego"><span class="k">' +
      (falta0 === 1 ? 'UNA VICTORIA MÁS Y TE ESPERA' : 'MÁS ARRIBA TE ESPERA') + '</span>' +
      '<b>' + esc(ESCALERA[esc0 + 1][0]) + '</b>' +
      '<span class="d">' + esc(ESCALERA[esc0 + 1][7]) + '</span></div>';
    const quedan = ESCALERA.length - esc0 - 2;
    if (quedan > 0) {
      ficha += '<div class="resto">Y ' + (quedan === 1 ? 'uno más' : quedan + ' más') +
        ' por encima, hasta <b>' + esc(ESCALERA[ESCALERA.length - 1][0]) + '</b>.</div>';
    }
  }
  ficha += '</div>';

  if (S.tab === "semana") {
    siembraCircuito(car).catch(() => {});   // una vez, y en silencio
    c.innerHTML = h + ficha + pintaSemana(p, car, gim, energia);
    cableaSalir(); cableaPestanas(c); cableaSemana(p, car, gim);
    return;
  }

  if (S.tab === "bandeja") {
    const [{ data: msgs }, { data: patros }, { data: encs }] = await Promise.all([
      sb.from("mgr_mensajes").select("*").eq("carrera_id", car.id)
        .order("fecha", { ascending: false }).limit(30),
      sb.from("mgr_patrocinios").select("*").eq("carrera_id", car.id).eq("estado", "oferta"),
      sb.from("mgr_encargos").select("*").eq("carrera_id", car.id).eq("estado", "abierto"),
    ]);
    S.encargos = encs || [];
    c.innerHTML = h + tiraCorta(car, energia) + pintaBandeja(p, car, msgs || [], patros || [], energia);
    cableaSalir(); cableaPestanas(c); cableaBandeja(p, car, msgs || []);
    return;
  }
  if (S.tab === "campamento") {
    c.innerHTML = h + tiraCorta(car, energia) + pintaCampamento(p, car, gim, hechas);
    cableaSalir(); cableaPestanas(c); cableaCampamento(p, car, gim, hechas);
    return;
  }
  if (S.tab === "gimnasio") {
    c.innerHTML = h + tiraCorta(car, energia) + pintaGimnasio(p, car, gim);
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
    h += '<div class="box"><div style="font-size:15px;font-weight:700;margin-bottom:6px">Sin fuerzas</div>' +
      '<div class="mgr-nota">Te quedan ' + energia + ' puntos de energía y pelear cuesta ' +
      ENERGIA.pelear + '. Mañana amaneces con 100.</div></div>';
  } else {
    h += '<div style="font-size:13px;color:var(--tx2);margin:0 0 8px 2px">' +
      (car.escalon === 0
        ? 'Tres peleas. No hay bolsa: cobras lo que la gente apueste por ti.'
        : 'Tres ofertas. Elige una.') +
      ' Con ' + energia + ' de energía te dan para ' + restan +
      (restan === 1 ? ' pelea.' : ' peleas.') + '</div>';
    h += ofertas.map(o => {
      const r = o.rival;
      const dif = dificultad(r, p);
      const cols = [["PEG", "pegada"], ["TÉC", "tecnica"], ["LUC", "lucha"],
                    ["SUE", "suelo"], ["CAR", "cardio"]];
      return '<div class="mgr-of">' +
        '<div class="ch">' +
        '<div class="mgr-av" style="width:36px;height:36px;border-radius:10px;font-size:15px;background:' +
          colorDe(r.nombre) + '">' + iniciales(r.nombre) + '</div>' +
        '<div class="qn"><h4>' + esc(r.nombre) + '</h4>' +
        '<span class="rc">' + esc(r.record) + ' · ' + estiloNombre(r.estilo) + '</span></div>' +
        '<div class="mgr-dif" style="color:' + dif.col + ';border-color:' + dif.col + '">' +
        dif.et + '</div></div>' +
        '<div class="gr">' + (() => {
          const vals = cols.map(([, k]) => aOjoV(r, k));
          const alto = Math.max(...vals), bajo = Math.min(...vals);
          return cols.map(([n, k], i) => {
            const v = vals[i];
            const cl = (v === alto && alto - bajo >= 12) ? " alto"
                     : (v === bajo && alto - bajo >= 12) ? " bajo" : "";
            return '<div class="' + cl.trim() + '"><small>' + n + '</small><i><u style="width:' +
              anchoBarra(v) + '%"></u></i></div>';
          }).join("");
        })() + '</div>' +
        '<div class="pie"><div class="eur">' + o.bolsa + ' €</div>' +
        '<small>' + (car.escalon === 0 ? 'apuestas · ' : '') +
        o.asaltos + (o.asaltos === 1 ? ' asalto' : ' asaltos') + '</small>' +
        '<button class="btn" data-of="' + o.id + '" style="width:auto;padding:9px 16px">Aceptar' +
        rayo(ENERGIA.pelear, true) + '</button>' +
        '</div></div>';
    }).join("");
  }
  c.innerHTML = h;
  cableaSalir();
  cableaPestanas(c);
  c.querySelectorAll("[data-of]").forEach(b => b.onclick = async () => {
    const o = ofertas.find(x => x.id === b.dataset.of);
    if (!o) return;
    // Aceptar una pelea te la pone en el calendario: pesaje el viernes
    // y pelea el sábado. Esos dos días ya no los mueves.
    const plan = planDe(car);
    while (plan.length < 7) plan.push(null);
    if (plan[4] !== "pesaje" || plan[5] !== "pelea") {
      plan[4] = "pesaje"; plan[5] = "pelea";
      car.plan = plan;
    }
    // Y se guarda cuál es, para que la pantalla de inicio sepa qué te espera.
    car.firmada = o.id;
    try {
      await sb.from("mgr_carreras").update({ plan, firmada: o.id }).eq("id", car.id);
    } catch (e) {}
    pantallaSemana(o, car, p);
  });
}





// =====================================================================
//  PASAR EL DÍA
//  Hasta ahora planificar la semana no servía para nada: el plan no se
//  leía nunca y tenías que ir al campamento a entrenar a mano. Ahora
//  pasar el día EJECUTA lo que pusiste. Lo que planificas, pasa.
//  Los recados (ver a Paco, la tienda) no se hacen solos: te llevan
//  allí y el día no corre hasta que los haces.
// =====================================================================
const RECADOS = ["promotor", "tienda"];

// El entrenador no elige al azar: le mete donde está más flojo.
function atributoDe(tipo, p) {
  const campos = (SESIONES[tipo] || {}).campos || ["tecnica"];
  return campos.slice().sort((a, b) => (p[a] || 50) - (p[b] || 50))[0];
}

// Devuelve el parte del día, o null si el día no puede correr todavía.
async function ejecutaDia(car, p, gim, k) {
  if (!k) return "Día perdido. No habías puesto nada y no se ha hecho nada.";

  if (k === "descanso") {
    if (car.tocado) {
      await sb.from("mgr_carreras").update({ tocado: false }).eq("id", car.id);
      return "Día de descanso. Se le ha quitado lo tocado.";
    }
    return "Día de descanso. No le hacía falta, pero tampoco sobra.";
  }
  if (k === "estudiar") return "Se ha pasado el día viendo cintas del que le toca.";
  if (k === "pesaje" || k === "pelea") return null;     // esos los llevas tú

  if (!SESIONES[k]) return "Día usado.";

  const at = atributoDe(k, p);
  let pr = prepSesion(k, gim, at, car.rel_entrenador);
  if (car.tocado) pr = Math.ceil(pr / 2);
  const lesion = Math.random() < riesgoLesion(k, gim.nivel_instalaciones || 0);

  const queda = (await sb.rpc("mgr_gastar", { p_carrera: car.id, p_cuanto: ENERGIA.sesion })).data;
  if (queda === -1) return "No le quedaba energía. Se ha quedado en casa.";

  await sb.from("mgr_carreras")
    .update({ ["prep_" + at]: Number(car["prep_" + at] || 0) + pr }).eq("id", car.id);
  const { data: subio } = await sb.rpc("mgr_cuaja", { p_carrera: car.id, p_at: at });
  await sb.from("mgr_campamento").insert({
    carrera_id: car.id, tipo: k, atributo: at, puntos: subio || 0, lesion,
  });
  if (lesion) await sb.from("mgr_carreras").update({ tocado: true }).eq("id", car.id);

  const et = (ATRIB.find(x => x[0] === at) || [, at])[1];
  const ses = SESIONES[k].et.toLowerCase();
  return (subio > 0
    ? ses.charAt(0).toUpperCase() + ses.slice(1) + ". " + et + " sube a " + (p[at] + subio) + "."
    : ses.charAt(0).toUpperCase() + ses.slice(1) + " de " + et.toLowerCase() + ". +" + pr + " de preparación.")
    + (lesion ? " Se ha hecho daño." : "");
}

// Fuera del inicio no hace falta la licencia entera: con el récord y la
// energía que te queda ya puedes decidir. El nombre y el dinero ya están
// en la barra de arriba.
function tiraCorta(car, energia) {
  const r = recordVisible(car);
  return '<div class="mgr-tira-c">' +
    '<span class="rc">' + r.v + '-' + r.d + ' <i>' + esc(r.et) + '</i></span>' +
    '<span class="en">' + energia + ' <i>de energía</i></span></div>';
}

// =====================================================================
//  LO QUE VIENE
//  Lo primero que quieres ver al abrir: cuándo peleas, contra quién y
//  qué te juegas. Si no tienes nada firmado, eso también se dice, y
//  con una puerta para ir a buscarlo.
// =====================================================================
const DIAS_LARGO = ["el lunes", "el martes", "el miércoles", "el jueves",
                    "el viernes", "el sábado", "el domingo"];

function pintaLoQueViene(car, firmada) {
  if (!firmada) {
    return '<div class="mgr-viene vacio">' +
      '<div class="k">NO TIENES NADA FIRMADO</div>' +
      '<div class="d">Tu peleador está entrenando para nada. ' +
      'Alguien tiene que buscarle una pelea, y ese alguien eres tú.</div>' +
      '<button class="btn mini" data-tab="peleas" style="margin-top:11px">Ver qué hay</button>' +
      '</div>';
  }
  const r = firmada.rival || {};
  const hoy = car.dia_semana || 0;
  const faltan = 5 - hoy;                       // la pelea cae en sábado
  const cuando = faltan <= 0 ? "hoy" : faltan === 1 ? "mañana" : DIAS_LARGO[5];
  const listo = (firmada.estudio || 0) >= 1 || firmada.careo || firmada.plan_esquina;
  return '<div class="mgr-viene">' +
    '<div class="k">PELEAS ' + cuando.toUpperCase() +
    (faltan > 1 ? ' · FALTAN ' + faltan + ' DÍAS' : '') + '</div>' +
    '<div class="qn"><b>' + esc(r.nombre || "tu rival") + '</b>' +
    '<span>' + esc(r.record || "") + ' · ' + firmada.bolsa + ' €</span></div>' +
    pintaJuegas(car) +
    '<button class="btn" data-viene="1" style="margin-top:12px">' +
    (listo ? "Seguir preparándola" : "Prepararla") + '</button>' +
    '</div>';
}

// De más nueva a más vieja, con la primera columna de fecha que aparezca.
function ordenaPeleas(lista) {
  const campo = ["creado", "created_at", "fecha", "inserted_at"]
    .find(k => lista.some(x => x && x[k] != null));
  if (!campo) return lista.slice().reverse();
  return lista.slice().sort((a, b) => String(b[campo]).localeCompare(String(a[campo])));
}

// Las tres últimas. Un peleador sin historia no te importa.
function pintaUltimas(peleas) {
  if (!peleas || !peleas.length) {
    return '<div class="mgr-nota" style="margin-top:14px">' +
      'Todavía no ha peleado. Su historial está en blanco.</div>';
  }
  return '<div class="mgr-rd" style="text-align:left;margin:18px 0 8px 2px">LO QUE HA HECHO</div>' +
    '<div class="mgr-hist">' + peleas.map(x => {
      const ko = x.metodo !== "Decision";
      return '<div class="f' + (x.gane ? "" : " perdida") + '">' +
        '<span class="r">' + (x.gane ? "G" : "P") + '</span>' +
        '<span class="n">' + esc(apellidoDe((x.rival || {}).nombre || "—")) + '</span>' +
        '<span class="c">' + esc(ko
          ? (x.metodo === "Sumision" ? "Sumisión" : x.metodo) + ", asalto " + x.asalto
          : "a los puntos") + '</span>' +
        '</div>';
    }).join("") + '</div>';
}

// =====================================================================
//  LO QUE TE JUEGAS
//  El miedo a perder ya estaba en el código (dos derrotas seguidas y
//  bajas de escalón, la bolsa se parte por la mitad, el promotor se
//  enfría) pero no se veía por ninguna parte. Aquí se dice en voz alta,
//  antes de firmar y antes de salir al cage.
// =====================================================================
function loQueTeJuegas(car) {
  const bien = [], mal = [];
  const esc_ = ESCALERA[car.escalon];
  const falta = esc_[2] - (car.victorias_escalon || 0);
  const ds = car.derrotas_seguidas || 0;

  if (falta <= 1 && car.escalon < ESCALERA.length - 1) {
    bien.push("Si ganas, te llama " + ESCALERA[car.escalon + 1][0].toLowerCase() + ".");
  } else if (falta <= 2) {
    bien.push("Te quedan " + falta + " victorias para que te vengan a buscar.");
  }
  if (ds >= 1 && car.escalon > 0) {
    mal.push("Vienes de perder. Si pierdes esta, te vuelves a " +
      ESCALERA[car.escalon - 1][0].toLowerCase() + ".");
  } else if (car.escalon > 0) {
    mal.push("Si pierdes, una más y bajas de escalón.");
  }
  mal.push("Perder te deja la mitad de la bolsa y te enfría al promotor.");
  return { bien, mal };
}

function pintaJuegas(car) {
  const j = loQueTeJuegas(car);
  if (!j.bien.length && !j.mal.length) return "";
  return '<div class="mgr-juegas">' +
    j.bien.map(t => '<div class="b">' + esc(t) + '</div>').join("") +
    j.mal.map(t => '<div class="m">' + esc(t) + '</div>').join("") + '</div>';
}

// =====================================================================
//  LA SEMANA DE LA PELEA
//  Aceptar una pelea ya no es darle a un botón y pelear. Hay cuatro
//  días por delante y lo que hagas con ellos cambia la pelea:
//  verle pelear, pedir más dinero, mirarle a la cara y decidir el plan.
//  Nada de esto gasta energía: no es gimnasio, es oficio.
// =====================================================================
const ATRIB_NOM = { pegada: "pegada", tecnica: "técnica", lucha: "lucha",
                    suelo: "suelo", cardio: "cardio", menton: "mentón" };

// Por dónde se rompe. Solo mira lo que un plan puede aprovechar: de nada
// sirve saber que es flojo de técnica si no hay forma de ir a por eso.
// Siempre el mismo rival, siempre la misma respuesta.
const ATACABLES = ["pegada", "cardio", "suelo", "menton"];
function flojoDe(r) {
  let k = ATACABLES[0];
  for (const c of ATACABLES) if ((r[c] || 99) < (r[k] || 99)) k = c;
  return k;
}
function fuertesDe(r) {
  return Object.keys(ATRIB_NOM).sort((a, b) => (r[b] || 0) - (r[a] || 0)).slice(0, 2);
}
// Cómo acaba sus peleas, deducido de lo que es. No hace falta guardarlo.
function comoAcaba(r) {
  if (r.pegada >= 72) return "Casi todas por KO. Pega de verdad.";
  if (r.suelo >= 72) return "Las acaba en el suelo. Si te agarra, te estrangula.";
  if (r.cardio >= 72) return "Le gusta la distancia larga. Suele llegar al final.";
  return "No tiene un arma clara. Gana a los puntos cuando gana.";
}

// Cada plan suma y resta lo mismo: no hay uno que sea mejor siempre.
// Lo que hace bueno a un plan es el rival que tienes delante.
const PLANES_ESQ = {
  presion: { et: "Ir a por él", d: "Buscarle la cara desde el primer minuto.",
             m: { pegada: 10, cardio: -6, menton: -4 }, bate: "menton" },
  boxeo:   { et: "Boxear y moverse", d: "Fuera, tocar y salir. Sin regalar nada.",
             m: { tecnica: 11, cardio: 6, pegada: -9, lucha: -8 }, bate: "cardio", golpe: 22 },
  suelo:   { et: "Llevarlo al suelo", d: "Agarrarlo pronto y no dejarlo respirar.",
             m: { lucha: 10, suelo: 8, pegada: -13, cardio: -13 }, bate: "suelo" },
  aguante: { et: "Dejarle venir", d: "Que se vacíe él y entrar en el tercero.",
             m: { menton: 11, cardio: 11, tecnica: -7, pegada: -8 }, bate: "pegada" },
};

// Aplica el plan a los dos: a ti te cambia lo que haces, y si vas justo
// a por donde él flojea, ahí flojea todavía más, porque le estás
// pegando donde duele toda la pelea. Por eso estudiarlo paga: sin
// estudiar eliges a ciegas y lo normal es quedarte igual o peor.
function aplicaPlan(mio, rival, clave) {
  const P = PLANES_ESQ[clave];
  if (!P) return { mio, suyo: rival };
  const flojo = rival ? flojoDe(rival) : null;
  const acierta = P.bate === flojo;
  const q = { ...mio };
  for (const [k, v] of Object.entries(P.m)) {
    q[k] = Math.max(20, Math.min(TOPE_ATRIB,
      (q[k] || 50) + (v > 0 && acierta ? Math.round(v * 1.5) : v)));
  }
  // Cada plan le quita lo suyo donde flojea. Al que no tiene fondo no se
  // le noquea: se le hace correr toda la noche, y por eso ahí pesa más.
  const suyo = acierta
    ? { ...rival, [flojo]: Math.max(22, (rival[flojo] || 50) - (P.golpe || 11)) }
    : rival;
  return { mio: q, suyo };
}

const COSTE_ESTUDIO = ["Ver sus peleas", "Verlo otra vez", "Mirarlo con lupa"];
function pintaInforme(o) {
  const r = o.rival, n = o.estudio || 0;
  let h = '<div class="mgr-rd" style="text-align:left;margin:0 0 8px 2px">LO QUE SABES DE ÉL</div>';
  h += '<div class="box">' + fichaRival(r);
  if (n >= 1) h += '<div class="cu2" style="margin-top:10px">' + esc(comoAcaba(r)) + '</div>';
  if (n >= 2) {
    const f = fuertesDe(r);
    h += '<div class="cu2" style="margin-top:8px">Lo suyo es <b style="color:var(--tx)">' +
      ATRIB_NOM[f[0]] + ' ' + r[f[0]] + '</b> y <b style="color:var(--tx)">' +
      ATRIB_NOM[f[1]] + ' ' + r[f[1]] + '</b>. Eso no se lo vas a quitar.</div>';
  }
  if (n >= 3) {
    const k = flojoDe(r);
    const cual = Object.keys(PLANES_ESQ).find(c => PLANES_ESQ[c].bate === k);
    h += '<div class="cu2" style="margin-top:8px;color:var(--acc)">Por donde se rompe: <b>' +
      ATRIB_NOM[k] + ' ' + r[k] + '</b>. En la esquina te van a decir «' +
      esc(PLANES_ESQ[cual].et.toLowerCase()) + '».</div>';
  }
  h += '</div>';
  if (n < 3) {
    const libres = diasLibres(o._car);
    h += '<button class="btn" data-estudia="1" style="margin-top:10px"' +
      (libres < 1 ? " disabled" : "") + '>' + COSTE_ESTUDIO[n] + '</button>' +
      '<div class="mgr-nota">' + (libres < 1
        ? 'No te quedan días esta semana. Lo que no estudies, no lo sabes.'
        : 'Te cuesta un día de los ' + libres + ' que te quedan. No cansa: ocupa.') +
      '</div>';
  }
  return h;
}

// Los días de esta semana que todavía no has gastado en nada.
function diasLibres(car) {
  const plan = planDe(car || {});
  let n = 0;
  for (let i = 0; i < 7; i++) if (!plan[i]) n++;
  return n;
}

// ---- el regateo: una vez por pelea, y puede salir mal
const chanceRegateo = car =>
  Math.max(0.12, Math.min(0.85, 0.22 + (car.rel_promotor || 50) / 200 + (car.cache || 0) / 1800));

function pintaRegateo(o, car) {
  let h = '<div class="mgr-rd" style="text-align:left;margin:16px 0 8px 2px">LA BOLSA</div>';
  h += '<div class="box"><div class="mgr-at"><div class="l"><b>' + o.bolsa +
    ' €</b><span>es lo que te ofrecen</span></div></div>';
  if (o.regateo === "ganado") {
    h += '<div class="cu2" style="margin-top:8px;color:var(--grn,#3ddc84)">Le sacaste más. ' +
      'No lo vuelvas a intentar con esta.</div>';
  } else if (o.regateo === "fallado") {
    h += '<div class="cu2" style="margin-top:8px">Lo pediste y te dijo que no. ' +
      'Tampoco le sentó bien.</div>';
  } else {
    h += '<div class="cu2" style="margin-top:8px">Puedes pedirle más. Depende de cómo estéis ' +
      'y de si la gente te conoce: ahora mismo te diría que sí <b style="color:var(--tx)">' +
      Math.round(chanceRegateo(car) * 100) + ' de cada 100 veces</b>.</div>' +
      '<button class="btn mini" data-regatea="1" style="margin-top:10px">Pedir más</button>';
  }
  return h + '</div>';
}

// ---- el careo: lo que digas se paga de una forma o de otra
const CAREOS = {
  respeto: { et: "Darle la mano", d: "Queda bien con todos. Casi nadie se entera.",
             cache: 8, rel: 5, rival: 0,
             dice: "Os dais la mano. Él asiente. Mañana a las nueve, los dos." },
  chulo:   { et: "Calentarlo", d: "La gente lo cuenta. Él también se lo toma a pecho.",
             cache: 38, rel: -3, rival: 16,
             dice: "Le sueltas que no aguanta el segundo. Él no contesta, pero se le queda la cara." },
  callado: { et: "No decir nada", d: "Nadie habla de ti. Él tampoco te toma en serio.",
             cache: 0, rel: 2, rival: -13,
             dice: "No abres la boca. Él sonríe y mira a otro lado. Mejor." },
};
function pintaCareo(o) {
  let h = '<div class="mgr-rd" style="text-align:left;margin:16px 0 8px 2px">EL CAREO</div>';
  if (o.careo) {
    const C = CAREOS[o.careo];
    return h + '<div class="box"><div class="cuerpo">' + esc(C.dice) + '</div></div>';
  }
  h += '<div class="box"><div class="cu2">Mañana os ponéis cara a cara delante de cuatro fotos. ' +
    'Lo que hagas ahí lo lleva él al cage.</div>';
  for (const [k, C] of Object.entries(CAREOS)) {
    h += '<button class="mgr-opc" data-careo="' + k + '"><b>' + C.et + '</b>' +
      '<span>' + esc(C.d) + '</span></button>';
  }
  return h + '</div>';
}

function pantallaSemana(o, car, p) {
  const c = contenedor();
  o._car = car;            // para contar los días que te quedan
  c.innerHTML = cabecera("La semana de la pelea") +
    '<div class="mgr-nota" style="margin:0 0 14px">Nada de esto cansa. Verle pelear sí te ocupa un día.</div>' +
    pintaInforme(o) + pintaRegateo(o, car) + pintaCareo(o) +
    '<div class="mgr-rd" style="text-align:left;margin:16px 0 8px 2px">LO QUE TE JUEGAS</div>' +
    '<div class="box">' + pintaJuegas(car).replace('style="margin-top:10px"', '') + '</div>' +
    '<button class="btn" id="mgAlPesaje" style="margin-top:18px">Ir al pesaje</button>' +
    '<button class="mgr-volver" id="mgAtras" style="width:100%;margin-top:9px;padding:10px">Dejarlo para luego</button>';
  cableaSalir();
  const refresca = () => pantallaSemana(o, car, p);

  const be = c.querySelector("[data-estudia]");
  if (be) be.onclick = async () => {
    be.disabled = true;
    const plan = planDe(car);
    const hueco = plan.findIndex((d, i) => !d && i < 7);
    if (hueco < 0) { refresca(); return; }
    plan[hueco] = "estudiar";
    car.plan = plan;
    o.estudio = Math.min(3, (o.estudio || 0) + 1);
    try {
      await sb.from("mgr_ofertas").update({ estudio: o.estudio }).eq("id", o.id);
      await sb.from("mgr_carreras").update({ plan }).eq("id", car.id);
    } catch (e) {}
    refresca();
  };

  const br = c.querySelector("[data-regatea]");
  if (br) br.onclick = async () => {
    br.disabled = true;
    const gana = Math.random() < chanceRegateo(car);
    const quien = PROMOTORES[car.escalon].n;
    if (gana) {
      o.bolsa = Math.round(o.bolsa * (1.15 + Math.random() * 0.25));
      o.regateo = "ganado";
      await escribe(car.id, quien, "promotor", "La bolsa",
        "Está bien, te subo. Pero no me lo hagas cada vez.");
    } else {
      o.regateo = "fallado";
      car.rel_promotor = Math.max(0, (car.rel_promotor || 50) - 6);
      await sb.from("mgr_carreras").update({ rel_promotor: car.rel_promotor }).eq("id", car.id);
      await escribe(car.id, quien, "promotor", "La bolsa",
        "Es lo que hay. Y mira, cóbralo antes de pedir.");
    }
    try {
      await sb.from("mgr_ofertas").update({ bolsa: o.bolsa, regateo: o.regateo }).eq("id", o.id);
    } catch (e) {}
    refresca();
  };

  c.querySelectorAll("[data-careo]").forEach(b => b.onclick = async () => {
    b.disabled = true;
    const k = b.dataset.careo, C = CAREOS[k];
    o.careo = k;
    // Lo que le dices se le queda al RIVAL en el cuerpo: si lo calientas,
    // sale más entero; si te callas, sale confiado.
    if (C.rival) {
      const r = { ...o.rival };
      for (const a of Object.keys(ATRIB_NOM)) {
        r[a] = Math.max(25, Math.min(95, (r[a] || 50) + Math.round(C.rival / 3)));
      }
      o.rival = r;
    }
    car.cache = Math.min(1000, (car.cache || 0) + C.cache);
    car.rel_promotor = Math.max(0, Math.min(100, (car.rel_promotor || 50) + C.rel));
    try {
      await sb.from("mgr_ofertas").update({ careo: k, rival: o.rival }).eq("id", o.id);
      await sb.from("mgr_carreras")
        .update({ cache: car.cache, rel_promotor: car.rel_promotor }).eq("id", car.id);
    } catch (e) {}
    refresca();
  });

  $("#mgAtras").onclick = () => pinta();
  $("#mgAlPesaje").onclick = () => pantallaCorte(o, car, p);
}

// --------------------------------------------------- corte de peso
function pantallaCorte(oferta, car, p) {
  const c = contenedor();
  const lim = CAT_LIM(oferta.categoria);
  const maxCorte = Math.max(0, Math.round(Number(p.peso_natural) - lim));
  let kg = Math.min(maxCorte, 2);

  const pinta2 = () => {
    const tras = aplicarCorte(paraPelear(p, car), kg, true);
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

  // El plan se elige aquí, con el rival delante y el corte ya decidido.
  let plan = oferta.plan_esquina || null;
  const sabeFlojo = (oferta.estudio || 0) >= 3;
  const kFlojo = flojoDe(oferta.rival);
  const opciones = Object.entries(PLANES_ESQ).map(([k, P]) =>
    '<button class="mgr-opc' + (plan === k ? " sel" : "") + '" data-plan="' + k + '">' +
    '<b>' + P.et + (sabeFlojo && P.bate === kFlojo ? ' · lo que dijo tu esquina' : '') + '</b>' +
    '<span>' + esc(P.d) + '</span></button>').join("");

  c.innerHTML = cabecera("El pesaje") +
    '<div class="box" style="margin-bottom:12px">' + fichaRival(oferta.rival) + '</div>' +
    '<div class="mgr-rd" style="text-align:left;margin:0 0 8px 2px">EL PLAN</div>' +
    '<div class="box" style="margin-bottom:12px">' +
    '<div class="cu2">' + (sabeFlojo
      ? 'Lo has estudiado. Sabes por dónde se rompe.'
      : 'No lo has visto pelear lo suficiente. Elige a ciegas.') + '</div>' +
    opciones + '</div>' +
    '<div class="box"><div id="mgCorteBox"></div>' +
    '<button class="btn" id="mgPelear" style="margin-top:14px">Al cage' +
    rayo(ENERGIA.pelear, true) + '</button>' +
    pintaJuegas(car) +
    '<div class="mgr-nota" id="mgSinPlan">Tu esquina no sale al cage sin un plan.</div>' +
    '<button class="mgr-volver" id="mgAtras" style="width:100%;margin-top:9px;padding:10px">Pensármelo</button>' +
    '</div>';
  cableaSalir();
  pinta2();
  $("#mgAtras").onclick = () => pantallaSemana(oferta, car, p);
  c.querySelectorAll("[data-plan]").forEach(b => b.onclick = async () => {
    plan = b.dataset.plan;
    oferta.plan_esquina = plan;
    c.querySelectorAll("[data-plan]").forEach(x => x.classList.toggle("sel", x === b));
    puertaPlan();
    try { await sb.from("mgr_ofertas").update({ plan_esquina: plan }).eq("id", oferta.id); } catch (e) {}
  });
  const bPelear = $("#mgPelear");
  const puertaPlan = () => {
    bPelear.disabled = !plan;
    const n_ = $("#mgSinPlan");
    if (n_) n_.style.display = plan ? "none" : "block";
  };
  puertaPlan();
  bPelear.onclick = () => plan && arrancaPelea(oferta, car, p, kg);
}

// --------------------------------------------------- la pelea
function arrancaPelea(oferta, car, p, kg) {
  const dioPeso = Math.random() >= riesgoPesaje(p, kg);
  const plan = aplicaPlan(aplicarCorte(paraPelear(p, car), kg, dioPeso),
                          oferta.rival, oferta.plan_esquina);
  const mio = { ...plan.mio, nombre: p.nombre, estilo: Number(p.estilo) };
  const suyo = { ...plan.suyo, nombre: oferta.rival.nombre };
  S.pelea = {
    oferta, car, p, kg, dioPeso, mio, suyo,
    motor: new Pelea(mio, suyo, oferta.asaltos),
    fase: "aviso", vistos: 0, resumen: null, momento: null, guardada: false,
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

function hp(v, max) {
  const pc = Math.max(0, Math.min(100, Math.round(100 * v / max)));
  const cls = pc <= 25 ? " critico" : pc <= 55 ? " bajo" : "";
  return '<div class="mgr-hp' + cls + '"><i style="width:' + pc + '%"></i></div>';
}

function ladoYo(F) { return F.mio.nombre === F.motor.a.p.nombre; }

function caraACara(F, estado) {
  const m = F.motor, soyA = ladoYo(F);
  const yo = soyA ? m.a : m.b, el = soyA ? m.b : m.a;
  const q = (e, der) =>
    '<div class="q' + (der ? ' der' : '') + '">' +
    '<h4>' + esc(apellidoDe(e.p.nombre)) + '</h4>' + hp(e.stam, 100) +
    '<small>entero ' + Math.max(0, Math.round(100 - 100 * e.dano / e.umbral())) + '%</small></div>';
  return '<div class="mgr-cage" id="mgCage"><div class="mgr-vs">' +
    q(yo, false) + '<div class="vs">VS</div>' + q(el, true) + '</div>' +
    '<div class="mgr-rd" id="mgRd">' + estado + '</div>' +
    '<div class="mgr-play" id="mgRelato"></div></div><div id="mgDecide"></div>';
}

// Refresca las barras sin volver a dibujar la pantalla entera.
function refrescaCage(F) {
  const m = F.motor, soyA = ladoYo(F);
  const yo = soyA ? m.a : m.b, el = soyA ? m.b : m.a;
  const cage = $("#mgCage");
  if (!cage) return;
  const qs = cage.querySelectorAll(".q");
  [[qs[0], yo], [qs[1], el]].forEach(([q, e]) => {
    if (!q) return;
    const barra = q.querySelector(".mgr-hp");
    const pc = Math.max(0, Math.min(100, Math.round(e.stam)));
    barra.className = "mgr-hp" + (pc <= 25 ? " critico" : pc <= 55 ? " bajo" : "");
    barra.querySelector("i").style.width = pc + "%";
    q.querySelector("small").textContent =
      "entero " + Math.max(0, Math.round(100 - 100 * e.dano / e.umbral())) + "%";
  });
}

function suelta(txt, clase) {
  const caja = $("#mgRelato");
  if (!caja || !txt) return;
  const d = document.createElement("div");
  d.textContent = txt;
  if (clase) d.className = clase;
  caja.appendChild(d);
  requestAnimationFrame(() => d.classList.add("ok"));
  while (caja.children.length > 14) caja.removeChild(caja.firstChild);
  caja.parentElement.scrollIntoView({ block: "nearest", behavior: "smooth" });
}

// Vuelca a la pantalla los eventos que el motor ha generado y aún no se han visto.
function vuelca(F) {
  const evs = F.motor.eventos;
  while (F.vistos < evs.length) {
    const e = evs[F.vistos++];
    if (e.tipo === "fin_asalto") continue;
    const t = e.tipo === "momento" ? e.txt : frase(e);
    if (!t) continue;
    const cl = (e.tipo === "ko" || e.tipo === "sumision") ? "fin"
             : (e.tipo === "momento") ? "mom"
             : (e.tipo === "contra" || (e.tipo === "golpe" && e.dano >= 8)) ? "fuerte" : "";
    suelta(t, cl);
  }
  refrescaCage(F);
}

const RITMO = 520;

function corre(F) {
  const m = F.motor;
  const r = m.paso();
  vuelca(F);
  if (r && r.momento) { F.fase = "momento"; F.momento = r.momento; return pintaDecide(F); }
  if (r && r.fin)     { return acaba(F); }
  if (r && r.finAsalto) {
    if (m.fin) return acaba(F);
    F.resumen = r.finAsalto; F.fase = "esquina"; return pintaDecide(F);
  }
  S.timer = setTimeout(() => corre(F), RITMO);
}

function acaba(F) {
  F.fase = "final";
  if (!F.guardada) { F.guardada = true; guardaPelea(); }
  S.timer = setTimeout(() => { F.verdicto = true; pinta(); }, 900);
}

function pintaPelea(c) {
  const F = S.pelea, m = F.motor;

  if (F.fase === "aviso") {
    c.innerHTML =
      '<div class="mgr-hero" style="text-align:center;padding:30px 16px">' +
      (F.dioPeso
        ? '<h2 style="font-size:34px;color:var(--grn,#3ddc84)">PESO DADO</h2>' +
          '<p style="font-size:13.5px;color:var(--tx2);margin:8px 0 0">' +
          (F.kg > 0 ? 'Bajaste ' + F.kg + ' kg y los diste.' : 'Sin cortar nada.') + '</p>'
        : '<h2 style="font-size:34px;color:var(--red,#ff4d5e)">NO DA EL PESO</h2>' +
          '<p style="font-size:13.5px;color:var(--tx2);margin:8px 0 0">' +
          'Te quedas por encima. Un tercio de la bolsa fuera y entras vacío.</p>') +
      '</div><button class="btn" id="mgSigue">Al cage</button>';
    cableaSalir();
    $("#mgSigue").onclick = () => {
      F.fase = "asalto"; F.vistos = 0;
      m.abreAsalto(null, null);
      pinta();
    };
    return;
  }

  if (F.fase === "final" && F.verdicto) return pintaVeredicto(c);

  c.innerHTML = caraACara(F, "ASALTO " + m.asalto);
  cableaSalir();
  vuelca(F);

  if (F.fase === "asalto") { clearTimeout(S.timer); S.timer = setTimeout(() => corre(F), RITMO); }
  else pintaDecide(F);
}

// Lo que va debajo del cage: el momento, la esquina o nada.
function pintaDecide(F) {
  const caja = $("#mgDecide");
  if (!caja) return;
  const m = F.motor;

  if (F.fase === "momento") {
    const mo = F.momento;
    $("#mgRd").textContent = "AHORA DECIDES TÚ";
    $("#mgRd").classList.add("alerta");
    caja.innerHTML = '<div class="mgr-momento"><h4>' + esc(mo.titulo) + '</h4>' +
      mo.opciones.map(o =>
        '<button class="mgr-esq" data-mom="' + o.k + '"><b>' + esc(o.et) +
        '<small>' + esc(o.dice) + '</small></b></button>').join("") + '</div>';
    caja.querySelectorAll("[data-mom]").forEach(b => b.onclick = () => {
      caja.innerHTML = "";
      $("#mgRd").classList.remove("alerta");
      $("#mgRd").textContent = "ASALTO " + m.asalto;
      const r = m.pasoConRespuesta(b.dataset.mom);
      vuelca(F);
      if (r && r.fin) return acaba(F);
      if (r && r.finAsalto) {
        if (m.fin) return acaba(F);
        F.resumen = r.finAsalto; F.fase = "esquina"; return pintaDecide(F);
      }
      F.fase = "asalto";
      S.timer = setTimeout(() => corre(F), RITMO);
    });
    return;
  }

  if (F.fase === "esquina") {
    const r = F.resumen, soyA = ladoYo(F);
    const puedeRematar = soyA ? r.remateA : r.remateB;
    $("#mgRd").textContent = "FIN DEL ASALTO " + r.asalto;
    const txt = {
      suelo: "Más derribos. Si tu lucha es buena, ahí mandas.",
      pie: "Más intercambios. Más KO, para los dos.",
      aguanta: "Bajas el ritmo y recuperas. Pierdes el asalto.",
      remate: "Está tocado. O lo acabas, o te abres entero.",
    };
    caja.innerHTML = '<div class="mgr-rd" style="text-align:left;margin:14px 0 8px 2px">LA ESQUINA</div>' +
      ["suelo", "pie", "aguanta"].concat(puedeRematar ? ["remate"] : []).map(k =>
        '<button class="mgr-esq' + (k === "remate" ? " rem" : "") + '" data-ins="' + k + '">' +
        '<b>' + ESQUINAS[k].etiqueta + '<small>' + txt[k] + '</small></b></button>').join("");
    caja.querySelectorAll("[data-ins]").forEach(b => b.onclick = () => {
      caja.innerHTML = "";
      F.vistos = m.eventos.length;
      $("#mgRelato").innerHTML = "";
      m.abreAsalto(b.dataset.ins, esquinaRival(m));
      $("#mgRd").textContent = "ASALTO " + m.asalto;
      F.fase = "asalto";
      S.timer = setTimeout(() => corre(F), RITMO);
    });
  }
}

function pintaVeredicto(c) {
  const F = S.pelea, m = F.motor;
  const gana = m.fin.gana, gane = !!(gana && gana.nombre === F.mio.nombre);
  c.innerHTML = '<div class="mgr-hero mgr-ver">' +
    '<h2 class="' + (gana ? (gane ? "g" : "l") : "") + '">' +
    (gana ? (gane ? "VICTORIA" : "DERROTA") : "EMPATE") + '</h2>' +
    '<p>' + m.fin.metodo + ' · asalto ' + m.fin.asalto + '</p>' +
    '<div class="eur" id="mgPago">—</div>' +
    '<div class="mgr-nota" id="mgSube"></div></div>' +
    '<button class="btn" id="mgFin">Seguir</button>';
  cableaSalir();
  pintaPago();
  $("#mgFin").onclick = async () => {
    clearTimeout(S.timer); S.pelea = null; S.tab = "peleas";
    await cargar(); pinta();
  };
}

// El rival también tiene esquina: no es un saco.
function esquinaRival(m) {
  const b = m.b;
  if (b.stam < 35) return "aguanta";
  if (m.a.dano / m.a.umbral() >= 0.36) return "remate";
  return Math.random() < 0.5 ? "pie" : "suelo";
}



// =====================================================================
//  LA BANDEJA DE ENTRADA
//  Lo que pasa te lo cuenta alguien, no un cartelito.
// =====================================================================
// Quien te escribe se identifica como en la licencia: sus iniciales en
// un cuadrado de su color. Nada de emojis: esto no es una app de niños.
function chapa(nombre) {
  return '<span class="mgr-ini" style="background:' + colorDe(nombre) + '">' +
    esc(iniciales(nombre)) + '</span>';
}

async function escribe(carreraId, de, tipo, titulo, cuerpo, accion) {
  try {
    await sb.from("mgr_mensajes").insert({
      carrera_id: carreraId, de, tipo, titulo, cuerpo, accion: accion || null,
    });
  } catch (e) { /* un mensaje perdido no rompe nada */ }
}

function cuandoFue(f) {
  const min = Math.round((Date.now() - new Date(f).getTime()) / 60000);
  if (min < 2) return "ahora";
  if (min < 60) return "hace " + min + " min";
  const h = Math.round(min / 60);
  if (h < 24) return "hace " + h + " h";
  return "hace " + Math.round(h / 24) + " d";
}

function pintaBandeja(p, car, msgs, patros, energia) {
  let h = "";

  // ---- ¿te están fichando? eso va primero
  const esc_ = ESCALERA[car.escalon];
  if ((car.victorias_escalon || 0) >= esc_[2] && car.escalon < ESCALERA.length - 1) {
    const pr = PROMOTORES[car.escalon + 1];
    h += '<div class="mgr-ficha"><div class="ch">' +
      '<div class="mgr-av" style="width:40px;height:40px;border-radius:11px;font-size:16px;background:' +
      colorDe(pr.n) + '">' + iniciales(pr.n) + '</div>' +
      '<div class="qn"><h4>' + esc(pr.n) + '</h4>' +
      '<span class="rc">' + esc(pr.g || ESCALERA[car.escalon + 1][0]) + '</span></div></div>' +
      '<p>«' + esc(pr.d) + '»</p>' +
      '<button class="btn" data-firma="1">Firmar y subir a ' +
      esc(ESCALERA[car.escalon + 1][0]) + '</button>' +
      '<div class="mgr-nota">Puedes seguir peleando aquí si quieres, pero la oferta no va a mejorar.</div>' +
      '</div>';
  }

  // ---- lo que te han pedido y sigue abierto
  for (const e of (S.encargos || [])) {
    h += '<div class="mgr-msg" style="border-color:var(--acc)"><div class="cab">' +
      chapa(e.de) +
      '<span style="min-width:0"><b>' + esc(e.de) + '</b>' +
      '<span class="rol" style="display:block">te ha pedido una cosa</span></span>' +
      '<span style="flex:1"></span></div>' +
      '<div class="cuerpo" style="margin-top:7px">' + esc(e.texto) + '</div>' +
      '<div class="cu2" style="margin-top:8px"><b style="color:var(--tx)">' +
      esc(diceEncargo(e)) + '</b> · ' + esc(pagaEncargo(e.recompensa || {})) + '</div></div>';
  }

  // ---- ofertas de patrocinio
  for (const pt of patros) {
    h += '<div class="mgr-msg marca"><div class="cab">' +
      chapa(pt.marca) + '<b>' + esc(pt.marca) + '</b>' +
      '<span class="cu">oferta</span></div>' +
      '<div class="cu2">' + pt.por_pelea + ' € por pelea durante ' + pt.peleas + ' peleas' +
      (pt.min_vict ? ', ganando al menos ' + pt.min_vict : '') +
      (pt.exige_peso ? '. Se cancela si fallas el peso' : '') + '.</div>' +
      '<div class="acc"><button class="btn mini" data-pat="' + pt.id + '">Aceptar</button>' +
      '<button class="mgr-volver" data-nopat="' + pt.id + '">Paso</button></div></div>';
  }

  // ---- tu gente
  h += '<div class="mgr-rd" style="text-align:left;margin:16px 0 8px 2px">TU GENTE</div>';
  // Tienen nombre, igual que en los mensajes. "Tu entrenador" no es nadie.
  const gente = [
    ["entrenador", "rel_entrenador", entrenadorDe(p), "tu entrenador",
     "Cuanto mejor estéis, más rinde cada sesión."],
    ["promotor", "rel_promotor", PROMOTORES[car.escalon].n, "tu promotor",
     "Si te tiene ley, te saca mejores peleas y mejor pagadas."],
  ];
  for (const [k, col, et, oficio, dice] of gente) {
    const v = car[col] == null ? 50 : car[col];
    h += '<div class="mgr-msg"><div class="cab">' + chapa(et) +
      '<span style="min-width:0"><b>' + esc(et) + '</b>' +
      '<span class="rol" style="display:block">' + oficio + '</span></span>' +
      '<span style="flex:1"></span><span class="cu">' + v + '/100</span></div>' +
      '<div class="mgr-medidor" style="margin:6px 0 8px"><div class="b"><i style="width:' + v +
      '%;background:' + (v < 35 ? "var(--red,#ff4d5e)" : v > 70 ? "var(--grn,#3ddc84)" : "var(--blu,#5aa9ff)") +
      '"></i></div></div>' +
      '<div class="cu2">' + dice + '</div>' +
      '<div class="acc"><button class="btn mini" data-rel="' + col + '"' +
      (energia < ENERGIA.relacion || v >= 100 ? " disabled" : "") +
      '>Dedicarle un rato</button></div></div>';
  }
  // la afición no se cuida con ratos: se gana peleando
  const cache = car.cache || 0;
  h += '<div class="mgr-msg"><div class="cab">' + chapa("La afición") + '<b>La afición</b>' +
    '<span class="cu">' + cache + '/1000</span></div>' +
    '<div class="mgr-medidor" style="margin:6px 0 8px"><div class="b">' +
    '<i style="width:' + Math.round(cache / 10) + '%;background:var(--amb,#ffb340)"></i></div></div>' +
    '<div class="cu2">Esta no se cuida hablando. Se gana acabando peleas.</div></div>';

  // ---- los mensajes
  h += '<div class="mgr-rd" style="text-align:left;margin:16px 0 8px 2px">MENSAJES</div>';
  if (!msgs.length) {
    h += '<div class="box"><div class="mgr-nota">Todavía no te escribe nadie. Normal: ' +
      'acabas de empezar y no te conoce ni tu barrio.</div></div>';
  } else {
    // El circuito no lleva oficio: el nombre ya lo dice.
    const OFICIO = { entrenador: "tu entrenador", promotor: "tu promotor", marca: "marca" };
    h += msgs.map(m =>
      '<div class="mgr-msg' + (m.leido ? " leido" : "") + '"><div class="cab">' +
      chapa(m.de) +
      '<span style="min-width:0"><b>' + esc(m.de) + '</b>' +
      (OFICIO[m.tipo] ? '<span class="rol" style="display:block">' + OFICIO[m.tipo] + '</span>' : '') +
      '</span><span style="flex:1"></span>' +
      '<span class="cu">' + cuandoFue(m.fecha) + '</span></div>' +
      (m.titulo ? '<div class="ti">' + esc(m.titulo) + '</div>' : '') +
      '<div class="cuerpo">' + esc(m.cuerpo) + '</div></div>').join("");
  }
  return h;
}

function cableaBandeja(p, car, msgs) {
  const c = contenedor();

  const b = c.querySelector("[data-firma]");
  if (b) b.onclick = async () => {
    b.disabled = true;
    const nuevo = car.escalon + 1;
    await sb.from("mgr_carreras")
      .update({ escalon: nuevo, victorias_escalon: 0, derrotas_seguidas: 0 })
      .eq("id", car.id);
    await escribe(car.id, PROMOTORES[nuevo].n, "promotor", "Bienvenido a " + ESCALERA[nuevo][0],
      ESCALERA[nuevo][7]);
    S.aviso = "Has firmado. Ahora peleas en " + ESCALERA[nuevo][0] + ".";
    await cargar(); pinta();
  };

  c.querySelectorAll("[data-rel]").forEach(x => x.onclick = async () => {
    c.querySelectorAll("button").forEach(y => y.disabled = true);
    const col = x.dataset.rel;
    const queda = (await sb.rpc("mgr_gastar", { p_carrera: car.id, p_cuanto: ENERGIA.relacion })).data;
    if (queda === -1) { S.aviso = "No te queda energía."; await cargar(); return pinta(); }
    const v = Math.min(100, (car[col] == null ? 50 : car[col]) + 8 + Math.floor(Math.random() * 7));
    await sb.from("mgr_carreras").update({ [col]: v }).eq("id", car.id);
    S.aviso = col === "rel_entrenador"
      ? "Te has quedado a limpiar el gimnasio con él. Esas cosas se recuerdan."
      : "Un café con el promotor. Ahora sabe quién eres.";
    await cargar(); pinta();
  });

  c.querySelectorAll("[data-pat]").forEach(x => x.onclick = async () => {
    c.querySelectorAll("button").forEach(y => y.disabled = true);
    await sb.from("mgr_patrocinios").update({ estado: "activo" }).eq("id", x.dataset.pat);
    S.aviso = "Patrocinio firmado.";
    await cargar(); pinta();
  });
  c.querySelectorAll("[data-nopat]").forEach(x => x.onclick = async () => {
    await sb.from("mgr_patrocinios").delete().eq("id", x.dataset.nopat);
    await cargar(); pinta();
  });

  // marcar leídos los que se han visto
  const sinLeer = msgs.filter(m => !m.leido).map(m => m.id);
  if (sinLeer.length) sb.from("mgr_mensajes").update({ leido: true }).in("id", sinLeer);
}

// =====================================================================
//  EL CAMPAMENTO
// =====================================================================
function barraPrep(p, car, gim, at) {
  const v = p[at], pr = precioPunto(v);
  const tiene = Number(car["prep_" + at] || 0);
  const pct = Math.max(0, Math.min(100, Math.round(100 * tiene / pr)));
  const bono = bonoEq(car, at, v);
  const et = (ATRIB.find(x => x[0] === at) || [, at])[1];
  const ng = gim["gim_" + at] || 0;
  return '<div style="margin-bottom:9px">' +
    '<div style="display:flex;align-items:baseline;gap:6px;font-size:13px">' +
    '<span style="flex:1;color:var(--tx2)">' + et + '</span>' +
    '<b style="font-size:15px">' + v + '</b>' +
    (bono ? '<span style="color:var(--acc,#c3f53c);font-weight:700">+' + bono + '</span>' : '') +
    (ng ? '<span class="mgr-pill" style="font-size:10px">gim ' + ng + '</span>' : '') +
    '</div>' +
    '<div style="height:6px;border-radius:3px;background:rgba(255,255,255,.09);overflow:hidden;margin-top:3px">' +
    '<div style="height:100%;width:' + pct + '%;background:var(--acc,#c3f53c)"></div></div>' +
    '<div style="font-size:11px;color:var(--tx2);margin-top:2px">' +
    Math.round(tiene) + ' / ' + pr + ' para el punto ' + (v + 1) + '</div></div>';
}

function pintaCampamento(p, car, gim, hechas) {
  if (!ESCALERA[car.escalon][5]) {
    return '<div class="box"><div style="font-size:15px;font-weight:700;margin-bottom:6px">' +
      'Aquí nadie entrena</div><div class="mgr-nota">En la calle no hay gimnasio, ni entrenador, ' +
      'ni saco. Peleas con lo que eres. Gana un par y alguien se fijará en ti.</div></div>';
  }
  const total = sesionesDe(gim);
  const quedan = Math.max(0, total - hechas);
  const nivelIns = gim.nivel_instalaciones || 0;

  let h = '';
  if (car.tocado) {
    h += '<div class="box" style="margin-bottom:10px;border-color:var(--amb,#f59e0b)">' +
      '<b style="color:var(--amb,#f59e0b)">Vienes tocado</b>' +
      '<div class="mgr-nota">Entrenar así cunde la mitad. Pásate por el gimnasio a por fisio, ' +
      'o descansa hasta mañana.</div></div>';
  }

  h += '<div class="box" style="margin-bottom:12px">' +
    '<div style="display:flex;align-items:baseline;gap:8px;margin-bottom:10px">' +
    '<div style="font-size:15px;font-weight:700;flex:1">Cómo lo lleva</div>' +
    '<div style="text-align:right"><div style="font-size:19px;font-weight:800;color:var(--acc,#c3f53c);line-height:1">' +
    quedan + ' / ' + total + '</div>' +
    '<div style="font-size:11px;color:var(--tx2)">sesiones hoy</div></div></div>' +
    ATRIB.map(([k]) => barraPrep(p, car, gim, k)).join("") +
    '<div class="mgr-nota">Entrenar da preparación. Cuando la barra se llena, sube el punto. ' +
    'Cuanto más alto esté el atributo, más preparación pide el siguiente.</div></div>';

  if (quedan <= 0) {
    h += '<div class="box"><div class="mgr-nota">No te quedan sesiones. ' +
      'Acepta una pelea y vuelve a tener ' + total + '.</div></div>';
    return h;
  }

  h += '<div style="font-size:13px;color:var(--tx2);margin:0 0 8px 2px">¿Qué toca hoy?</div>';
  for (const [k, S_] of Object.entries(SESIONES)) {
    const rg = Math.round(100 * riesgoLesion(k, nivelIns));
    h += '<div class="box" style="margin-bottom:10px">' +
      '<div style="display:flex;align-items:baseline;gap:8px;margin-bottom:3px">' +
      '<b style="font-size:15px">' + S_.et + '</b>' + rayo(ENERGIA.sesion) +
      '<span style="flex:1"></span>' +
      (rg ? '<span class="mgr-pill" style="color:var(--amb,#f59e0b)">' + rg + '% lesión</span>' : '') +
      '</div><div class="mgr-nota" style="margin-bottom:9px">' + S_.dice +
      '. Da preparación, no puntos sueltos.</div>' +
      '<div class="mgr-cat">' + S_.campos.map(a => {
        const pr = prepSesion(k, gim, a, car.rel_entrenador);
        return '<button data-ses="' + k + '" data-at="' + a + '"' +
          (p[a] >= TOPE_ATRIB ? ' disabled style="opacity:.35"' : '') + '>' +
          (ATRIB.find(x => x[0] === a) || [, a])[1] + ' +' +
          (car.tocado ? Math.ceil(pr / 2) : pr) + ' prep</button>';
      }).join("") +
      '</div></div>';
  }
  return h;
}

function cableaCampamento(p, car, gim, hechas) {
  const c = contenedor();
  c.querySelectorAll("[data-ses]").forEach(b => b.onclick = async () => {
    c.querySelectorAll("[data-ses]").forEach(x => x.disabled = true);
    const tipo = b.dataset.ses, at = b.dataset.at;
    let pr = prepSesion(tipo, gim, at, car.rel_entrenador);
    if (car.tocado) pr = Math.ceil(pr / 2);
    const lesion = Math.random() < riesgoLesion(tipo, gim.nivel_instalaciones || 0);

    const queda = (await sb.rpc("mgr_gastar", { p_carrera: car.id, p_cuanto: ENERGIA.sesion })).data;
    if (queda === -1) {
      S.aviso = "No te queda energía para entrenar hoy.";
      await cargar(); pinta(); return;
    }

    // la preparación entra en la bolsa de ESE atributo...
    await sb.from("mgr_carreras")
      .update({ ["prep_" + at]: Number(car["prep_" + at] || 0) + pr })
      .eq("id", car.id);
    // ...y el servidor la cuaja en puntos al precio que toque
    const { data: subio } = await sb.rpc("mgr_cuaja", { p_carrera: car.id, p_at: at });

    await sb.from("mgr_campamento").insert({
      carrera_id: car.id, tipo, atributo: at, puntos: subio || 0, lesion,
    });
    if (lesion) await sb.from("mgr_carreras").update({ tocado: true }).eq("id", car.id);

    const et = (ATRIB.find(x => x[0] === at) || [, at])[1];
    S.aviso = subio > 0
      ? et + " sube a " + (p[at] + subio) + (lesion ? ". Pero te has hecho daño." : ".")
      : et + ": +" + pr + " de preparación" + (lesion ? ", y te has hecho daño en el sparring." : ".");
    await cargar();
    pinta();
  });
}

// =====================================================================
//  EL GIMNASIO
// =====================================================================
function filaTienda(et, nota, boton) {
  return '<div class="box" style="margin-bottom:8px">' +
    '<div style="display:flex;align-items:center;gap:10px">' +
    '<div style="flex:1;min-width:0"><b style="font-size:15px">' + et + '</b>' +
    '<div class="mgr-nota">' + nota + '</div></div>' + boton + '</div></div>';
}

const btnPrecio = (attr, precio, puede) =>
  '<button class="btn" ' + attr + ' style="width:auto;padding:9px 14px;white-space:nowrap"' +
  (puede ? '' : ' disabled style="width:auto;padding:9px 14px;opacity:.35"') + '>' +
  precio.toLocaleString("es-ES") + ' €</button>';

function pintaGimnasio(p, car, gim) {
  const dinero = gim.dinero || 0;
  let h = '<div class="box" style="margin-bottom:14px">' +
    '<div style="display:flex;align-items:baseline;gap:8px">' +
    '<div style="font-size:15px;font-weight:700;flex:1">Caja</div>' +
    '<div style="font-size:21px;font-weight:800;color:var(--acc,#c3f53c)">' +
    dinero.toLocaleString("es-ES") + ' €</div></div>' +
    '<div class="mgr-nota">Esto es tuyo, no de tu peleador. Se queda cuando él se retire.</div></div>';

  const titulo = (t, sub) =>
    '<div style="margin:0 2px 8px">' +
    '<div style="font-size:14px;font-weight:800;letter-spacing:.04em;text-transform:uppercase">' + t + '</div>' +
    '<div style="font-size:12px;color:var(--tx2);margin-top:1px">' + sub + '</div></div>';

  // ---------------- ESTANTE 1: lo de hoy
  h += titulo("Hoy", "Se gasta al usarlo");
  const C = CONSUMIBLES;
  h += filaTienda(C.energia.et, C.energia.dice,
            btnPrecio('data-con="energia"', C.energia.precio, dinero >= C.energia.precio));
  if (car.tocado) {
    h += filaTienda(C.fisio.et, C.fisio.dice,
              btnPrecio('data-con="fisio"', C.fisio.precio, dinero >= C.fisio.precio));
  }
  if (ESCALERA[car.escalon][5]) {
    h += filaTienda(C.sparring.et,
              car.plus_prox ? "Ya lo tienes contratado para la próxima." : C.sparring.dice,
              car.plus_prox ? '<span class="mgr-pill">contratado</span>'
                : btnPrecio('data-con="sparring"', C.sparring.precio, dinero >= C.sparring.precio));
  }

  // ---------------- ESTANTE 2: el equipo del peleador
  h += '<div style="height:14px"></div>' +
       titulo("Su equipo", "Es suyo. Se va con él cuando se retire");
  for (const [k, et] of Object.entries(EQUIPO)) {
    const n = car["eq_" + k] || 0, tope = n >= EQ_MAX, precio = costeEq(n);
    const nom = (ATRIB.find(x => x[0] === k) || [, k])[1];
    const nota = tope
      ? "Al máximo. " + nom + " +" + bonoEq(car, k, p[k]) + "."
      : nom + " +5%" + (n ? " más (ahora le da +" + bonoEq(car, k, p[k]) + ")" : "") + ".";
    h += filaTienda(et + ' <span class="mgr-pill">nivel ' + n + '</span>', nota,
              tope ? '' : btnPrecio('data-eq="' + k + '"', precio, dinero >= precio));
  }

  // ---------------- ESTANTE 3: el gimnasio
  h += '<div style="height:14px"></div>' +
       titulo("El gimnasio", "Se queda para el que venga detrás");
  for (const [k, et] of Object.entries(GIMNASIO)) {
    const n = gim["gim_" + k] || 0, tope = n >= GIM_MAX, precio = costeGim(n);
    const nom = (ATRIB.find(x => x[0] === k) || [, k])[1];
    const pct = Math.round(100 * (produce(gim, k) - 1));
    const nota = tope
      ? "Al máximo. Entrenar " + nom.toLowerCase() + " produce un " + pct + "% más."
      : "Entrenar " + nom.toLowerCase() + " produce un 22% más" + (n ? " (ahora va un " + pct + "% por encima)" : "") + ".";
    h += filaTienda(et + ' <span class="mgr-pill">nivel ' + n + '</span>', nota,
              tope ? '' : btnPrecio('data-gim="' + k + '"', precio, dinero >= precio));
  }
  const ni = gim.nivel_instalaciones || 0;
  h += filaTienda('Instalaciones <span class="mgr-pill">nivel ' + ni + '</span>',
    ni >= INSTAL_MAX ? "Al máximo." :
      "Menos lesiones en el sparring" + (ni + 1 >= 3 && ni < 3 ? ", y una sesión más al día" : "") + ".",
    ni >= INSTAL_MAX ? '' : btnPrecio('data-ins="1"', costeInstal(ni), dinero >= costeInstal(ni)));

  // ---------------- puntos sueltos
  const quedan = TOPE_COMPRA - (car.comprados || 0);
  h += '<div style="height:14px"></div>' +
       titulo("Entrenador personal", "Un punto ya, sin esperar a entrenarlo");
  h += '<div class="box"><div class="mgr-nota" style="margin-bottom:9px">' +
    'Cada punto que compras encarece el siguiente un 35%, y se reinicia con cada peleador. ' +
    'Máximo ' + TOPE_COMPRA + ' entre pelea y pelea; te quedan ' + quedan + '.</div>' +
    (quedan <= 0
      ? '<div class="mgr-nota">Ya has comprado los de esta pelea.</div>'
      : '<div class="mgr-cat">' + ATRIB.map(([k, n]) => {
          const pr = costePunto(p[k], car.pts_comprados);
          return '<button data-pun="' + k + '"' +
            (dinero < pr || p[k] >= TOPE_ATRIB ? ' disabled style="opacity:.35"' : '') +
            '>' + n + ' ' + pr.toLocaleString("es-ES") + ' €</button>';
        }).join("") + '</div>') +
    '</div>';
  return h;
}

function cableaGimnasio(p, car, gim) {
  const c = contenedor();
  const dinero = gim.dinero || 0;
  const paga = async (precio, cambiosGim, cambiosCar, aviso) => {
    c.querySelectorAll("button").forEach(x => x.disabled = true);
    await sb.from("mgr_gimnasio")
      .update({ dinero: dinero - precio, ...(cambiosGim || {}) }).eq("usuario_id", S.uid);
    if (cambiosCar) await sb.from("mgr_carreras").update(cambiosCar).eq("id", car.id);
    S.aviso = aviso;
    await cargar();
    pinta();
  };

  // ---- consumibles
  c.querySelectorAll("[data-con]").forEach(b => b.onclick = async () => {
    const k = b.dataset.con, pr = CONSUMIBLES[k].precio;
    if (k === "fisio") return paga(pr, null, { tocado: false }, "Como nuevo.");
    if (k === "sparring") return paga(pr, null, { plus_prox: 4 },
      "Sparring contratado. Entras un poco más fino a la próxima.");
    // energía: la recarga la hace el servidor
    c.querySelectorAll("button").forEach(x => x.disabled = true);
    await sb.from("mgr_gimnasio").update({ dinero: dinero - pr }).eq("usuario_id", S.uid);
    await sb.rpc("mgr_recargar", { p_carrera: car.id, p_cuanto: 40 });
    S.aviso = "Recuperas 40 de energía.";
    await cargar();
    pinta();
  });

  // ---- equipo del peleador
  c.querySelectorAll("[data-eq]").forEach(b => b.onclick = () => {
    const k = b.dataset.eq, n = car["eq_" + k] || 0;
    paga(costeEq(n), null, { ["eq_" + k]: n + 1 },
      EQUIPO[k] + " al nivel " + (n + 1) + ". Se le nota ya.");
  });

  // ---- gimnasio
  c.querySelectorAll("[data-gim]").forEach(b => b.onclick = () => {
    const k = b.dataset.gim, n = gim["gim_" + k] || 0;
    paga(costeGim(n), { ["gim_" + k]: n + 1 }, null,
      GIMNASIO[k] + " al nivel " + (n + 1) + ". Esto ya no se pierde.");
  });

  c.querySelectorAll("[data-ins]").forEach(b => b.onclick = () => {
    const n = gim.nivel_instalaciones || 0;
    paga(costeInstal(n), { nivel_instalaciones: n + 1, sesiones: sesionesDe({ nivel_instalaciones: n + 1 }) },
      null, "Instalaciones al nivel " + (n + 1) + ".");
  });

  // ---- puntos sueltos
  c.querySelectorAll("[data-pun]").forEach(b => b.onclick = async () => {
    c.querySelectorAll("button").forEach(x => x.disabled = true);
    const at = b.dataset.pun, pr = costePunto(p[at], car.pts_comprados);
    await sb.from("mgr_peleadores").update({ [at]: p[at] + 1 }).eq("id", p.id);
    await sb.from("mgr_carreras").update({
      comprados: (car.comprados || 0) + 1,
      pts_comprados: (car.pts_comprados || 0) + 1,
    }).eq("id", car.id);
    await sb.from("mgr_gimnasio").update({ dinero: dinero - pr }).eq("usuario_id", S.uid);
    S.aviso = (ATRIB.find(x => x[0] === at) || [, at])[1] + " sube a " + (p[at] + 1) + ".";
    await cargar();
    pinta();
  });
}


// =====================================================================
//  LOS ENCARGOS · lo que te pide la gente
//  No son tareas de una lista: son cosas que te piden Paco y Quique,
//  y cambian CÓMO peleas, no lo que haces.
// =====================================================================
const RETOS = [
  { t: "Esta vez quiero verlo acabado. Nada de dejarlo en manos de los jueces.",
    c: { acaba: true },      r: { rel_entrenador: 12 } },
  { t: "Acábalo antes del segundo. Si tardas más es que no has entendido nada.",
    c: { antes_de: 2 },      r: { rel_entrenador: 16, cache: 30 } },
  { t: "Gánale a los puntos. Quiero ver si sabes pelear sin un nocaut de por medio.",
    c: { a_puntos: true },   r: { rel_entrenador: 13 } },
  { t: "Tres seguidas y no te pido nada más en un mes.",
    c: { seguidas: 3 },      r: { rel_entrenador: 20, cache: 45 } },
];
const FAVORES = [
  { t: "Cógela aunque no te convenga. Me están haciendo un favor y yo se lo debo a ellos.",
    c: { gana: true }, r: { rel_promotor: 15, dinero: 60 } },
  { t: "Gana esta y te meto en el cartel de arriba. Pierde y me haces quedar de tonto.",
    c: { gana: true }, r: { rel_promotor: 18 } },
];

const CONDICION = {
  gana:     (e, f) => f.gane,
  acaba:    (e, f) => f.gane && f.metodo !== "Decision",
  a_puntos: (e, f) => f.gane && f.metodo === "Decision",
  antes_de: (e, f) => f.gane && f.metodo !== "Decision" && f.asalto <= e.condicion.antes_de,
  seguidas: (e, f) => f.gane && (f.racha || 0) >= e.condicion.seguidas,
};
const cumpleEncargo = (e, f) => Object.keys(e.condicion || {}).every(k =>
  CONDICION[k] ? CONDICION[k](e, f) : true);

function diceEncargo(e) {
  const c = e.condicion || {};
  if (c.antes_de) return "Acabarla antes del asalto " + (c.antes_de + 1);
  if (c.acaba) return "Ganar sin llegar a los jueces";
  if (c.a_puntos) return "Ganar a los puntos";
  if (c.seguidas) return c.seguidas + " victorias seguidas";
  return "Ganar la próxima";
}
function pagaEncargo(r) {
  const p = [];
  if (r.rel_entrenador) p.push("+" + r.rel_entrenador + " con tu entrenador");
  if (r.rel_promotor) p.push("+" + r.rel_promotor + " con tu promotor");
  if (r.dinero) p.push(r.dinero + " €");
  if (r.cache) p.push("+" + r.cache + " de caché");
  return p.join(" · ");
}

// Después de una pelea: se miran los encargos abiertos y se cobra o se falla.
async function revisaEncargos(car, p, f) {
  const { data: abiertos } = await sb.from("mgr_encargos")
    .select("*").eq("carrera_id", car.id).eq("estado", "abierto");
  const salidas = [];
  for (const e of abiertos || []) {
    const ok = cumpleEncargo(e, f);
    const vence = e.caduca_semana != null && (car.semana || 1) >= e.caduca_semana;
    if (!ok && !vence) continue;
    await sb.from("mgr_encargos").update({ estado: ok ? "cumplido" : "fallado" }).eq("id", e.id);
    if (ok) {
      const r = e.recompensa || {};
      const cam = {};
      if (r.rel_entrenador) cam.rel_entrenador = Math.min(100, (car.rel_entrenador || 50) + r.rel_entrenador);
      if (r.rel_promotor)  cam.rel_promotor  = Math.min(100, (car.rel_promotor  || 50) + r.rel_promotor);
      if (r.cache)         cam.cache         = Math.min(1000, (car.cache || 0) + r.cache);
      if (Object.keys(cam).length) await sb.from("mgr_carreras").update(cam).eq("id", car.id);
      if (r.dinero) {
        const { data: g } = await sb.rpc("mgr_mi_gimnasio");
        const actual = (Array.isArray(g) ? g[0] : g) || {};
        await sb.from("mgr_gimnasio")
          .update({ dinero: (actual.dinero || 0) + r.dinero }).eq("usuario_id", S.uid);
      }
      await escribe(car.id, e.de, e.tipo, "Lo que te pedí · hecho",
        "Lo has cumplido. " + pagaEncargo(r) + ".");
    } else {
      await escribe(car.id, e.de, e.tipo, "Lo que te pedí · no",
        "No era eso lo que te pedí. Otra vez será.");
    }
    salidas.push(ok);
  }
  return salidas;
}

// Quique reta de vez en cuando; Paco pide favores menos.
async function quizaEncargo(car, p) {
  const { count } = await sb.from("mgr_encargos")
    .select("id", { count: "exact", head: true })
    .eq("carrera_id", car.id).eq("estado", "abierto");
  if ((count || 0) >= 2) return;
  if (!ESCALERA[car.escalon][5]) return;          // en la calle nadie te pide nada
  const deQuique = Math.random() < 0.62;
  const base = deQuique ? elige(RETOS) : elige(FAVORES);
  const quien = deQuique ? entrenadorDe(p) : PROMOTORES[car.escalon].n;
  await sb.from("mgr_encargos").insert({
    carrera_id: car.id, tipo: deQuique ? "entrenador" : "promotor",
    de: quien, texto: base.t, condicion: base.c, recompensa: base.r,
    caduca_semana: (car.semana || 1) + 4,
  });
  await escribe(car.id, quien, deQuique ? "entrenador" : "promotor",
    deQuique ? "Te voy a pedir una cosa" : "Necesito que me hagas un favor", base.t);
}

// =====================================================================
//  EL CIRCUITO · los rivales siguen peleando sin ti
// =====================================================================
async function siembraCircuito(car) {
  const { count } = await sb.from("mgr_circuito")
    .select("id", { count: "exact", head: true }).eq("carrera_id", car.id);
  if ((count || 0) > 0) return;
  const filas = [];
  for (let i = 0; i < 6; i++) {
    const e = Math.max(0, Math.min(ESCALERA.length - 1, car.escalon + (i < 4 ? 0 : 1)));
    filas.push({
      carrera_id: car.id, nombre: elige(NOMBRES) + " " + elige(APELLIDOS),
      escalon: e, victorias: 2 + rnd(9), derrotas: rnd(5),
      racha: rnd(3), fuerza: ESCALERA[e][1] + rnd(50) - 25,
      semana: car.semana || 1,
    });
  }
  await sb.from("mgr_circuito").insert(filas);
}

// Una semana del circuito: pelean, cambian de récord y lo que destaque
// te llega a la bandeja. Cuesta cero energía leerlo.
async function corredCircuito(car) {
  const { data: gente } = await sb.from("mgr_circuito")
    .select("*").eq("carrera_id", car.id);
  if (!gente || !gente.length) return;
  const titulares = [];
  for (const r of gente) {
    if (Math.random() < 0.45) continue;                 // no todos pelean
    const gana = Math.random() < 0.5 + (r.fuerza - ESCALERA[r.escalon][1]) / 400;
    const cam = {
      victorias: r.victorias + (gana ? 1 : 0),
      derrotas: r.derrotas + (gana ? 0 : 1),
      racha: gana ? (r.racha || 0) + 1 : 0,
      semana: car.semana || 1,
      nota: gana ? "Ganó. Lleva " + ((r.racha || 0) + 1) + "." : "Perdió.",
    };
    if (gana && cam.racha >= 3 && r.escalon <= car.escalon) {
      cam.escalon = Math.min(ESCALERA.length - 1, r.escalon + 1);
      cam.racha = 0;
      titulares.push(r.nombre + " sube a " + ESCALERA[cam.escalon][0].toLowerCase() + ".");
    } else if (gana && cam.racha === 3) {
      titulares.push(r.nombre + " lleva tres seguidas.");
    } else if (!gana && r.racha >= 3) {
      titulares.push("A " + r.nombre + " le han cortado la racha.");
    }
    await sb.from("mgr_circuito").update(cam).eq("id", r.id);
  }
  if (titulares.length) {
    await escribe(car.id, "El circuito", "circuito", "Lo que pasó el fin de semana",
      titulares.slice(0, 3).join(" "));
  }
}

// --------------------------------------------------- guardar el resultado
async function guardaPelea() {
  const F = S.pelea, m = F.motor, { oferta, car, p } = F;
  const gana = m.fin.gana;
  const empate = !gana;
  const gane = !!(gana && gana.nombre === F.mio.nombre);
  const fase = faseDe(car.escalon);

  const favor = 0.85 + 0.3 * ((car.rel_promotor == null ? 50 : car.rel_promotor) / 100);
  let bolsa = Math.round(((gane || empate) ? oferta.bolsa : oferta.bolsa / 2) * favor);
  if (!F.dioPeso) bolsa = Math.floor(bolsa * 2 / 3);

  // lo que mueve el caché: ganar suma, acabarla suma mucho más, perder resta
  const dif = dificultad(oferta.rival, p).et;
  const mov = empate ? 0 : cacheDeLaPelea(gane, m.fin.metodo, m.fin.asalto, car.escalon, dif);
  const cache = Math.max(0, Math.min(1000, (car.cache || 0) + mov));

  await sb.from("mgr_peleas").insert({
    carrera_id: car.id, rival: oferta.rival, escalon: car.escalon,
    categoria: oferta.categoria, corte: F.kg, dio_peso: F.dioPeso,
    gane, metodo: m.fin.metodo, asalto: m.fin.asalto, bolsa,
    fase, cache_mov: mov, relato: m.eventos.slice(0, 400),
  });

  // el récord que toca según dónde estés
  const esc_ = ESCALERA[car.escalon];
  const [colV, colD] = FASES[fase];
  const cambios = { cache, firmada: null };
  let { escalon, victorias_escalon: ve, derrotas_seguidas: ds } = car;
  let subio = false;

  if (empate) {
    ds = 0;
  } else if (gane) {
    cambios[colV] = (car[colV] || 0) + 1;
    ve++; ds = 0;
    // No subes solo: cuando llegas a las victorias que hacen falta,
    // te escribe el promotor del escalón siguiente y tú decides si firmas.
    if (ve === esc_[2] && escalon < ESCALERA.length - 1) subio = true;
  } else {
    cambios[colD] = (car[colD] || 0) + 1;
    ve = 0; ds++;
    if (ds >= 2 && escalon > 0) { escalon--; ds = 0; }
  }
  // Las relaciones se enfrían con el tiempo. Ganar las calienta, perder las enfría más.
  const roce = gane ? 2 : -5;
  cambios.rel_entrenador = Math.max(0, Math.min(100,
    (car.rel_entrenador == null ? 50 : car.rel_entrenador) - 3 + roce));
  cambios.rel_promotor = Math.max(0, Math.min(100,
    (car.rel_promotor == null ? 50 : car.rel_promotor) - 3 + roce +
    (m.fin.metodo !== "Decision" && gane ? 4 : 0)));

  Object.assign(cambios, {
    escalon, victorias_escalon: ve, derrotas_seguidas: ds,
    comprados: 0, tocado: false,
    plus_prox: 0,              // el sparring de nivel valía solo para esta
  });
  // Si todavía no has pasado 23_firmada.sql, la columna no existe y este
  // update falla entero: perderías el récord, el escalón y el caché de la
  // pelea sin enterarte. Así que si falla, se reintenta sin esa columna.
  {
    const r = await sb.from("mgr_carreras").update(cambios).eq("id", car.id);
    if (r && r.error) {
      const { firmada, ...resto } = cambios;
      await sb.from("mgr_carreras").update(resto).eq("id", car.id);
    }
  }

  await sb.rpc("mgr_gastar", { p_carrera: car.id, p_cuanto: ENERGIA.pelear });

  // ---- los patrocinadores cobran (o te dejan tirado)
  let dePatros = 0, rotos = [];
  const { data: activos } = await sb.from("mgr_patrocinios")
    .select("*").eq("carrera_id", car.id).eq("estado", "activo");
  for (const pt of (activos || [])) {
    if (pt.exige_peso && !F.dioPeso) {
      await sb.from("mgr_patrocinios").update({ estado: "roto" }).eq("id", pt.id);
      rotos.push(pt.marca);
      await escribe(car.id, pt.marca, "marca", "Cancelamos la campaña",
        "No diste el peso. Te lo pusimos por escrito. Lo dejamos aquí.");
      continue;
    }
    dePatros += pt.por_pelea;
    const hechas = pt.cumplidas + 1;
    if (hechas >= pt.peleas) {
      const ok = (cambios[colV] || car[colV] || 0) >= pt.min_vict;
      await sb.from("mgr_patrocinios").update({ estado: "cumplido", cumplidas: hechas }).eq("id", pt.id);
      await escribe(car.id, pt.marca, "marca",
        ok ? "Campaña cumplida" : "Hasta aquí",
        ok ? "Ha ido bien. Hablamos para la siguiente." : "No ha salido como esperábamos. Suerte.");
    } else {
      await sb.from("mgr_patrocinios").update({ cumplidas: hechas }).eq("id", pt.id);
    }
  }

  await sb.from("mgr_gimnasio")
    .update({ dinero: (S.gimnasio.dinero || 0) + bolsa + dePatros })
    .eq("usuario_id", S.uid);
  await sb.from("mgr_ofertas").delete().eq("carrera_id", car.id);

  // ---- que alguien te lo cuente
  const quien = gane ? "entrenador" : "entrenador";
  const linea = empate
    ? ["Empate. De esos no se saca nada: ni te suben ni te bajan, y el sábado perdido."]
    : gane
      ? (m.fin.metodo === "Decision"
          ? ["Has ganado y has aburrido. El que paga la entrada quiere sangre, acuérdate.",
             "Tres asaltos para ese. A los jueces les has gustado, a mí no tanto.",
             "Ganada y fea. Bien el trabajo, mal el espectáculo."]
          : m.fin.asalto <= 1
            ? ["Minuto y medio. Bien. Pero arriba nadie se cae tan pronto, no te acostumbres.",
               "Lo has quitado de en medio enseguida. Que no se te suba."]
            : ["Lo has acabado. De esto se habla mañana en el gimnasio.",
               "Así. Lo has ido rompiendo y ha caído. Eso es un plan."])
      : (m.fin.metodo === "Decision"
          ? ["Te han ganado los jueces, que es la peor manera. Faltó apretar.",
             "Tres asaltos y ni uno tuyo. El lunes lo vemos en vídeo."]
          : ["Te ha cogido y no has sabido salir. A las siete, como siempre.",
             "A levantarse. Esto pasa, pero no dos veces por lo mismo."]);
  // El título lleva el contexto; el cuerpo, la voz.
  const comoAcabo = m.fin.metodo === "Decision"
    ? "decisión, " + m.asalto + (m.asalto === 1 ? " asalto" : " asaltos")
    : m.fin.metodo + ", asalto " + m.fin.asalto;
  await escribe(car.id, entrenadorDe(p), quien,
    oferta.rival.nombre.split(" ").slice(-1)[0] + " · " +
      (empate ? "empate, " + m.asalto + " asaltos" : comoAcabo),
    linea[Math.floor(Math.random() * linea.length)]);

  // ---- ¿alguna marca se fija en ti?
  const antes = car.cache || 0;
  const UMBRALES = [[90, 1], [320, 2], [620, 3]];
  for (const [u, nivel] of UMBRALES) {
    if (antes < u && cache >= u) {
      const marca = MARCAS[nivel][Math.floor(Math.random() * MARCAS[nivel].length)];
      await sb.from("mgr_patrocinios").insert({
        carrera_id: car.id, marca, nivel,
        por_pelea: [0, 20, 70, 220][nivel] + Math.floor(Math.random() * 15) * nivel,
        peleas: 3 + Math.floor(Math.random() * 3),
        min_vict: nivel,
        exige_peso: nivel >= 2,
        energia: 12 + 6 * nivel,
      });
      await escribe(car.id, marca, "marca", "Nos gustaría contar contigo",
        "Hemos visto lo que estás haciendo. Tenemos una propuesta en la bandeja.");
    }
  }

  if (subio) {
    const pr = PROMOTORES[escalon + 1];
    await escribe(car.id, pr.n, "promotor", "Te he estado viendo", pr.d);
  }

  // ---- lo que te habían pedido
  try {
    await revisaEncargos(car, p, {
      gane, metodo: m.fin.metodo, asalto: m.fin.asalto,
      racha: (car.victorias_escalon || 0) + (gane ? 1 : 0),
    });
    if (Math.random() < 0.55) await quizaEncargo({ ...car, escalon }, p);
  } catch (e) { /* un encargo perdido no estropea la pelea */ }

  F.pago = { bolsa: bolsa + dePatros, subio, escalon, mov, patros: dePatros, rotos };
  pintaPago();
}

// Los números suben, no aparecen. Es la mitad de la gracia.
function cuentaHasta(el, fin, sufijo) {
  if (!el) return;
  const ini = 0, t0 = performance.now(), dur = 850;
  const paso = (t) => {
    const k = Math.min(1, (t - t0) / dur);
    const suave = 1 - Math.pow(1 - k, 3);
    el.textContent = "+" + Math.round(ini + (fin - ini) * suave) + (sufijo || "");
    if (k < 1) requestAnimationFrame(paso);
  };
  requestAnimationFrame(paso);
}

function pintaPago() {
  const F = S.pelea, caja = $("#mgPago"), sube = $("#mgSube");
  if (!caja || !F || !F.pago) return;
  cuentaHasta(caja, F.pago.bolsa, " €");
  if (sube) {
    const mov = F.pago.mov || 0;
    sube.innerHTML =
      (mov ? '<b style="color:' + (mov > 0 ? "var(--amb,#ffb340)" : "var(--red,#ff4d5e)") +
             '">' + (mov > 0 ? "+" : "") + mov + ' de caché</b><br>' : "") +
      (F.dioPeso ? "" : "Un tercio menos por no dar el peso.<br>") +
      (F.pago.patros ? "Incluye " + F.pago.patros + " € de patrocinio.<br>" : "") +
      ((F.pago.rotos || []).length ? '<b style="color:var(--red,#ff4d5e)">' +
        esc(F.pago.rotos.join(", ")) + ' te deja tirado.</b><br>' : "") +
      (F.pago.subio
        ? '<b style="color:var(--acc,#c9fa4b);font-size:14px">ALGUIEN QUIERE FICHARTE</b>' +
          '<br><span style="font-size:12px">Lo tienes en la bandeja.</span>'
        : "");
  }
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
