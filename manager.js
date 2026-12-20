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
const CREDITOS = 350;   // se reparten entre los cinco que se compran
const PRECIO = { tecnica: 1.40, lucha: 1.10, pegada: 1.10, menton: 1.00, suelo: 0.70, cardio: 0.70 };
const ATRIB = [
  ["pegada",  "Pegada",  "Cuánto daño hace cuando conecta"],
  ["menton",  "Mentón",  "Lo que aguanta antes de caer. Con los años se va, y es el que te retira"],
  ["tecnica", "Técnica", "Acierta más y le aciertan menos"],
  ["lucha",   "Lucha",   "Derriba y evita que le derriben"],
  ["suelo",   "Suelo",   "Controla y somete en el suelo"],
  ["cardio",  "Cardio",  "Aguanta el ritmo hasta el final"],
];
// Los que se reparten al crear el peleador. El mentón no: ese viene
// rodado. Si entra aquí, el reparto de créditos da NaN.
const ATRIB_COMPRA = ATRIB.filter(([k]) => k !== "menton");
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
const coste = a => ATRIB_COMPRA.reduce((t, [k]) => t + PRECIO[k] * (a[k] || 0), 0);

// ---------------------------------------------------------------- estilos CSS
function meteEstilos() {
  if ($("#mgrCss")) return;
  const st = document.createElement("style");
  st.id = "mgrCss";
  st.textContent = `
/* =====================================================================
   EL LENGUAJE VISUAL
   Cortes en diagonal, titulares enormes, cromos de color, avisos en
   palabras y cosas que se mueven. Todo lo que hace que una pantalla
   parezca un juego y no una lista de cajas.
   ===================================================================== */

/* --- cabecera de estado: el bloque de color con la media, quién eres,
       y dónde peleas. Lo primero que se ve al abrir. */
.mg-est{position:relative;display:flex;background:var(--card);border:1px solid var(--line);
  border-radius:0;overflow:hidden;margin-bottom:9px}
.mg-est{border-top:2px solid var(--acc)}
.mg-est .media{position:relative;flex:none;width:86px;background:var(--acc);color:var(--acc-tx);
  display:flex;flex-direction:column;align-items:center;justify-content:center;
  clip-path:polygon(0 0,100% 0,78% 100%,0 100%);padding:13px 14px 13px 0}
.mg-est .media b{font-family:'Barlow Condensed',sans-serif;font-size:36px;line-height:.9}
.mg-est .media span{font-size:9px;font-weight:700;letter-spacing:.14em;text-transform:uppercase;
  opacity:.7;margin-top:3px}
.mg-est .qn{flex:1;min-width:0;padding:11px 12px 11px 2px}
.mg-est .qn h3{font-family:'Barlow Condensed',sans-serif;font-size:23px;line-height:1.02;
  text-transform:uppercase;margin:0;color:var(--tx)}
.mg-est .qn small{display:block;font-size:11.5px;color:var(--tx2);margin-top:2px}
.mg-est .qn .ed{color:var(--tx3);font-weight:600;letter-spacing:.03em}
.mg-est .dnd{flex:none;padding:11px 13px;text-align:right;display:flex;flex-direction:column;
  justify-content:center;border-left:1px solid var(--line)}
.mg-est .dnd b{font-family:'Barlow Condensed',sans-serif;font-size:14px;line-height:1.1;
  text-transform:uppercase;color:var(--tx2);max-width:92px}
.mg-est .dnd span{font-size:13px;font-weight:700;margin-top:3px;color:var(--tx)}

/* --- el legado, por tramos, con lo siguiente a la vista */
.mg-leg{background:var(--card);border:1px solid var(--line);
  border-top:2px solid var(--acc);border-radius:0;
  padding:10px 13px;margin-bottom:9px}
.mg-leg .t{display:flex;align-items:baseline;gap:8px;white-space:nowrap}
.mg-leg .t b{font-family:'Barlow Condensed',sans-serif;font-size:18px;text-transform:uppercase;
  color:var(--tx);overflow:hidden;text-overflow:ellipsis}
.mg-leg .t span{margin-left:auto;flex:none;font-size:10.5px;color:var(--tx3);font-weight:600}
.mg-tramos{display:flex;gap:3px;margin:8px 0 6px}
.mg-tramos i{flex:1;height:8px;border-radius:0;background:#1C232D;overflow:hidden;
  position:relative;transform:skewX(var(--sk))}
.mg-tramos i u{position:absolute;inset:0;background:var(--acc);transform-origin:left;
  transform:scaleX(0);animation:mgLlena .5s cubic-bezier(.3,1,.5,1) forwards}
@keyframes mgLlena{to{transform:scaleX(var(--p,1))}}
.mg-leg .d{font-size:12px;color:var(--tx2)}

/* --- filas de cajas, con flecha si subió o bajó este año */
.mg-cifras{display:flex;gap:6px;margin-bottom:9px;flex-wrap:wrap}
/* etiqueta arriba y número abajo, con el borde de arriba del color que
   dice si la cifra es buena, regular o mala */
.mg-cifras .cj{flex:1;min-width:0;background:var(--card);border:1px solid var(--line);
  border-top:2px solid #3C4553;border-radius:0;padding:9px 4px 11px;text-align:center;
  display:flex;flex-direction:column-reverse;justify-content:flex-end}
.mg-cifras .cj b{display:block;font-family:'Barlow Condensed',sans-serif;font-size:24px;
  line-height:1;color:var(--tx);letter-spacing:.3px;margin-top:5px}
.mg-cifras .cj b i{font-style:normal;font-size:11px;vertical-align:3px;margin-left:1px}
.mg-cifras .cj span{display:block;font-size:8.5px;color:var(--tx3);margin:0;
  text-transform:uppercase;letter-spacing:.14em;font-weight:700}
.mg-cifras .cj.si{border-top-color:var(--grn,#4fc98a)} .mg-cifras .cj.si b{color:var(--grn,#4fc98a)}
.mg-cifras .cj.amb{border-top-color:var(--amb,#e3a857)} .mg-cifras .cj.amb b{color:var(--amb,#e3a857)}
.mg-cifras .cj.no{border-top-color:var(--red,#e8705f)} .mg-cifras .cj.no b{color:var(--red,#e8705f)}
.mg-cifras .cj.azul{border-top-color:var(--acc)} .mg-cifras .cj.azul b{color:var(--acc)}
.mg-cifras.at .cj{flex:0 0 calc(33.33% - 4px)} .mg-cifras.at .cj b{font-size:26px}
/* Un rótulo encima de cada bloque: antes las tres filas se mezclaban
   y no se sabía dónde acababan los atributos y empezaba el dinero. */
/* La barra de abajo: fija, con icono y nombre. Siempre a mano. */
.mg-nav{position:fixed;left:0;right:0;bottom:0;z-index:40;display:flex;
  background:rgba(17,21,28,.94);backdrop-filter:blur(10px);
  border-top:1px solid var(--line);padding:6px 4px calc(6px + env(safe-area-inset-bottom))}
.mg-nav button{flex:1;background:none;border:0;color:var(--tx3);padding:5px 2px;
  display:flex;flex-direction:column;align-items:center;gap:3px;cursor:pointer;
  font:inherit;border-radius:9px;position:relative}
.mg-nav button svg{width:21px;height:21px}
.mg-nav button span{font-size:9.5px;font-weight:700;letter-spacing:.03em;text-transform:uppercase}
.mg-nav button[aria-pressed="true"]{color:var(--acc)}
.mg-nav button[aria-pressed="true"]::before{content:"";position:absolute;top:-6px;
  width:26px;height:2.5px;border-radius:2px;background:var(--acc)}
.mg-nav button.hay::after{content:"";position:absolute;top:4px;right:calc(50% - 16px);
  width:7px;height:7px;border-radius:50%;background:var(--red,#e8705f)}
body.mgr{padding-bottom:74px}
/* Lo que llevas hacia el punto siguiente, dentro de la propia caja. */
.mg-prep{display:block;height:3px;border-radius:2px;background:rgba(255,255,255,.09);
  margin:5px 6px 0;overflow:hidden}
.mg-prep i{display:block;height:100%;background:currentColor;opacity:.55;
  border-radius:2px;transition:width .5s ease}
/* El rótulo de sección: una barra inclinada de color y las letras muy
   separadas. Es lo que más marca el estilo. */
.mg-rot{font-size:10.5px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;
  color:var(--tx2);margin:19px 0 9px 0;display:flex;align-items:center;gap:9px}
.mg-rot::before{content:"";flex:none;width:4px;height:15px;background:var(--acc);
  transform:skewX(var(--sk))}
/* El dinero no es una habilidad: va hundido, no en tarjeta. */
.mg-cifras.dinero .cj b{font-size:23px}
/* Las filas de la tienda: nombre, qué hace, y el precio a la derecha. */
.mg-fila{display:flex;align-items:center;gap:11px;background:var(--card);
  border:1px solid var(--line);border-left:2px solid var(--acc);padding:12px 13px;margin-bottom:7px}
.mg-fila .tx{flex:1;min-width:0}
.mg-fila .tx b{display:block;font-size:15px;font-weight:700;color:var(--tx)}
.mg-fila .tx span{display:block;font-size:12.5px;color:var(--tx2);margin-top:3px;line-height:1.4}
.mg-precio{flex:none;background:none;border:0;cursor:pointer;padding:4px 2px;
  font-family:'Barlow Condensed',sans-serif;font-size:21px;font-weight:700;
  letter-spacing:.04em;color:var(--acc);white-space:nowrap}
.mg-precio:active{opacity:.6}
.mg-precio.pobre{color:var(--tx3);cursor:default;text-decoration:line-through;opacity:.65}
/* El sello del KO: cae de golpe, como un cuño. */
/* La semana que acabas de pasar: lo que has hecho y lo que ha movido. */
.mg-sem{background:var(--card);border:1px solid var(--line);border-top:2px solid var(--acc);
  padding:15px 14px 14px;margin-top:10px;animation:mgEntra .34s ease both}
.mg-sem .k{font-size:10px;font-weight:700;letter-spacing:.2em;text-transform:uppercase;color:var(--acc)}
.mg-sem .ti{font-family:'Barlow Condensed',sans-serif;font-size:31px;line-height:1;
  text-transform:uppercase;letter-spacing:.04em;margin:5px 0 8px}
.mg-sem p{font-size:13.5px;color:var(--tx2);line-height:1.45}
/* Lo que ha subido, en grande: es el premio de la semana. */
.mg-subida{display:flex;gap:8px;margin-top:13px;flex-wrap:wrap}
.mg-subida .s{flex:1;min-width:92px;background:rgba(46,224,90,.1);
  border:1px solid rgba(46,224,90,.3);padding:9px 10px;position:relative}
.mg-subida.mala .s{background:rgba(239,106,99,.1);border-color:rgba(239,106,99,.3)}
.mg-subida .s span{display:block;font-size:8.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--tx3)}
.mg-subida .s b{display:block;font-family:'Barlow Condensed',sans-serif;font-size:33px;
  line-height:1;color:var(--grn);margin-top:3px;transition:transform .2s}
.mg-subida.mala .s b{color:var(--red)}
.mg-subida .s b.ya{animation:mgLate .45s ease}
.mg-subida .s i{position:absolute;right:9px;top:9px;font-style:normal;
  font-family:'Barlow Condensed',sans-serif;font-size:17px;color:var(--grn)}
.mg-subida.mala .s i{color:var(--red)}
/* La puesta a punto, con la barra moviéndose de donde estaba a donde está. */
.mg-punto{margin-top:13px}
.mg-punto .t{display:flex;align-items:baseline;gap:8px;margin-bottom:6px}
.mg-punto .t span{font-size:8.5px;letter-spacing:.14em;text-transform:uppercase;color:var(--tx3);flex:1}
.mg-punto .t b{font-family:'Barlow Condensed',sans-serif;font-size:23px;line-height:1}
.mg-punto .t i{font-style:normal;font-family:'Barlow Condensed',sans-serif;font-size:17px}
.mg-punto .t i.si{color:var(--grn)} .mg-punto .t i.no{color:var(--red)}
.mg-punto .ba{height:9px;background:#1C232D;overflow:hidden;transform:skewX(var(--sk))}
.mg-punto .ba u{display:block;height:100%;background:var(--acc)}
.mg-punto.prep .ba u{background:var(--grn)}
.mg-punto.prep .t b{color:var(--grn)}
.mg-cuenta{margin-top:12px;text-align:center;font-family:'Barlow Condensed',sans-serif;
  font-size:19px;letter-spacing:.1em;text-transform:uppercase;color:var(--amb)}
.mg-sello{display:inline-block;margin-top:8px;padding:5px 14px;background:var(--grn);
  color:#032B11;font-family:'Barlow Condensed',sans-serif;font-size:15px;font-weight:700;
  letter-spacing:.14em;text-transform:uppercase;transform:skewX(var(--sk)) scale(2.4);
  opacity:0;animation:mgSello .45s cubic-bezier(.2,1.4,.5,1) .25s forwards}
@keyframes mgSello{to{transform:skewX(var(--sk)) scale(1);opacity:1}}
.mgr-ver{position:relative;overflow:hidden}
/* Cada cifra que cambia da un salto corto: se nota que ha pasado algo. */
@keyframes mgLate{0%{transform:scale(1)}40%{transform:scale(1.22)}100%{transform:scale(1)}}
.mg-cifras .cj.late b{animation:mgLate .5s ease}
/* La semana entra deslizándose, no aparece de golpe. */
@keyframes mgEntra{from{opacity:0;transform:translateY(9px)}to{opacity:1;transform:none}}
.mg-ent{animation:mgEntra .34s ease both}
/* Los deslizadores: carril oscuro y tirador del color de marca. El
   carril claro de serie cantaba mucho sobre el fondo casi negro. */
body.mgr input[type=range]{-webkit-appearance:none;appearance:none;width:100%;height:6px;
  background:#1C232D;border-radius:3px;outline:0;margin:7px 0}
body.mgr input[type=range]::-webkit-slider-thumb{-webkit-appearance:none;appearance:none;
  width:20px;height:20px;border-radius:50%;background:var(--acc);cursor:pointer;
  border:3px solid #0E1319;box-shadow:0 0 0 1px var(--acc)}
body.mgr input[type=range]::-moz-range-thumb{width:20px;height:20px;border-radius:50%;
  background:var(--acc);cursor:pointer;border:3px solid #0E1319}
body.mgr input[type=range]::-moz-range-track{height:6px;background:#1C232D;border-radius:3px}
.mg-sube{color:var(--grn,#4fc98a)} .mg-baja{color:var(--red,#e8705f)}

/* --- tarjeta con titular, cuña de color y letra gigante de fondo */
.mg-tj{position:relative;background:var(--card);border:1px solid var(--line);
  border-top:2px solid var(--cu,var(--acc));border-radius:0;overflow:hidden;margin-bottom:10px}
.mg-tj .cab{position:relative;padding:13px 15px 15px;overflow:hidden}
.mg-tj .cab::after{content:"";position:absolute;top:-20%;right:-14px;width:86px;height:150%;
  background:var(--cu,var(--acc));clip-path:polygon(44% 0,100% 0,100% 100%,0 100%)}
.mg-tj .k{font-size:10.5px;letter-spacing:.13em;text-transform:uppercase;color:var(--cu,var(--acc));
  font-weight:700;position:relative}
.mg-tj .ti{font-family:'Barlow Condensed',sans-serif;font-size:27px;line-height:1.04;
  text-transform:uppercase;margin:5px 0 0;color:var(--tx);position:relative}
.mg-tj .sub{font-size:11px;font-weight:600;letter-spacing:.12em;text-transform:uppercase;
  color:var(--tx3);margin-top:3px;position:relative}
.mg-tj .barra{height:3px;background:var(--cu,var(--acc))}
.mg-tj .cuerpo{position:relative;padding:13px 15px 15px}
.mg-tj .fondo{position:absolute;right:6px;bottom:-16px;font-family:'Barlow Condensed',sans-serif;
  font-size:86px;line-height:1;color:#fff;opacity:.028;letter-spacing:-.04em;
  pointer-events:none;user-select:none}
.mg-tj p{margin:0 0 10px;font-size:14px;color:var(--tx2);line-height:1.5}
.mg-tj p b{color:var(--tx)}

/* --- bandera de esquina */
.mg-bandera{position:absolute;top:0;right:0;padding:7px 16px 7px 26px;font-size:11px;
  font-weight:700;letter-spacing:.1em;text-transform:uppercase;color:var(--acc-tx);
  background:var(--grn,#4fc98a);clip-path:polygon(18% 0,100% 0,100% 100%,0 100%);z-index:2}
.mg-bandera.mala{background:var(--red,#e8705f);color:#fff}
.mg-bandera.ojo{background:var(--amb,#e3a857)}

/* --- salida: nombre, por qué, precio y aviso */
.mg-opc{display:block;width:100%;text-align:left;margin-top:8px;padding:12px 13px;
  background:var(--card);border:1px solid var(--line);border-top:2px solid var(--acc);
  border-radius:0;cursor:pointer;
  font-family:inherit;position:relative;overflow:hidden;
  transition:border-color .14s,transform .12s,background .14s}
.mg-opc:active{transform:scale(.985)}
.mg-opc.sel{border-color:var(--grn);border-top-color:var(--grn);
  background:rgba(46,224,90,.08);box-shadow:0 0 0 1px var(--grn) inset}
.mg-opc.gris{opacity:.42}
.mg-opc:disabled{cursor:default}
.mg-opc b{display:block;font-family:'Barlow Condensed',sans-serif;font-size:22px;
  font-weight:700;line-height:1;margin-bottom:4px;color:var(--tx);
  text-transform:uppercase;letter-spacing:.06em}
.mg-opc .d{display:block;font-size:12.5px;color:var(--tx2);line-height:1.45}
.mg-opc .dado{float:right;font-size:13px;opacity:.5}
.mg-opc .tic{position:absolute;right:11px;top:50%;transform:translateY(-50%) scale(0);
  width:26px;height:26px;border-radius:50%;background:var(--grn,#4fc98a);color:var(--acc-tx);
  display:flex;align-items:center;justify-content:center;font-weight:700;font-size:14px}
.mg-opc.sel .tic{animation:mgPop .32s cubic-bezier(.2,1.4,.4,1) forwards}
@keyframes mgPop{to{transform:translateY(-50%) scale(1)}}
.mg-cromos{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;width:auto}
/* Las chapas van en diagonal y con el color lleno, no en pastel: es lo
   que hace que un +28 o un -24 se lean de un vistazo. */
.mg-cro{display:inline-flex;align-items:baseline;gap:4px;padding:5px 11px;border-radius:0;
  font-family:'Barlow Condensed',sans-serif;font-size:14px;font-weight:700;line-height:1.1;
  letter-spacing:.07em;text-transform:uppercase;width:auto;transform:skewX(var(--sk));
  background:var(--line);color:var(--tx)}
.mg-cro>*{display:inline-block;transform:skewX(calc(var(--sk) * -1))}
.mg-cro i{font-style:normal;font-size:12px;font-weight:700;opacity:.78;
  text-transform:uppercase;letter-spacing:.07em}
.mg-cro.si{background:var(--grn);color:#032B11}
.mg-cro.no{background:var(--red);color:#2A0605}
.mg-cro.neutro{background:#2B3341;color:var(--tx2)}
.mg-aviso{display:block;width:auto;margin-top:7px;font-size:12px;color:var(--amb,#e3a857);
  font-weight:600;line-height:1.4}
.mg-aviso::before{content:"▲ ";font-size:9px;vertical-align:1px}

/* --- botón gordo con bisel */
.mg-gordo{display:block;width:100%;margin-top:14px;padding:16px;border:0;cursor:pointer;
  background:var(--acc);color:var(--acc-tx);font-family:'Barlow Condensed',sans-serif;
  font-size:17px;letter-spacing:.09em;text-transform:uppercase;font-weight:700;
  clip-path:polygon(3.5% 0,100% 0,96.5% 100%,0 100%);
  transition:box-shadow .3s,transform .12s,opacity .2s}
.mg-gordo:active{transform:translateY(1px)}
.mg-gordo.brilla{box-shadow:0 0 26px rgba(47,116,212,.5)}
.mg-gordo:disabled{opacity:.4;cursor:default;box-shadow:none}

/* --- la firma: rayos, confeti y rúbrica */
.mg-firma{position:relative;text-align:center;padding:30px 18px 26px;border-radius:13px;
  overflow:hidden;background:radial-gradient(70% 60% at 50% 38%,rgba(102,152,224,.22),transparent 70%),var(--card)}
.mg-rayos{position:absolute;left:50%;top:38%;width:300px;height:300px;transform:translate(-50%,-50%);
  background:conic-gradient(from 0deg,transparent 0 8deg,rgba(102,152,224,.14) 8deg 16deg);
  animation:mgGira 22s linear infinite}
@keyframes mgGira{to{transform:translate(-50%,-50%) rotate(360deg)}}
.mg-firma .esc{position:relative;width:74px;height:74px;margin:0 auto 14px;border-radius:17px;
  background:var(--acc);color:var(--acc-tx);display:flex;align-items:center;justify-content:center;
  font-family:'Barlow Condensed',sans-serif;font-size:27px;font-weight:700;
  box-shadow:0 0 34px rgba(102,152,224,.5)}
.mg-firma .of{position:relative;font-family:'Barlow Condensed',sans-serif;font-size:34px;
  line-height:1;text-transform:uppercase;font-style:italic;font-weight:700;color:var(--tx)}
.mg-firma .q{position:relative;font-size:13.5px;color:var(--tx2);margin-top:7px}
.mg-firma .rub{position:relative;margin-top:14px;font-family:'Snell Roundhand','Brush Script MT',cursive;
  font-size:36px;line-height:1;color:#fff;opacity:.95}
.mg-firma .rub::after{content:"";display:block;width:150px;height:1px;background:var(--line);margin:11px auto 0}
.mg-conf{position:absolute;width:7px;height:11px;opacity:0;animation:mgCae 2.6s ease-in forwards}
@keyframes mgCae{0%{opacity:1;transform:translateY(-30px) rotate(0)}
  100%{opacity:0;transform:translateY(300px) rotate(540deg)}}

/* --- la jaula del minijuego */
.mg-jaula{position:relative;height:205px;border-radius:11px;margin:12px 0;overflow:hidden;
  background:radial-gradient(120% 90% at 50% 0,#28313d 0,#1c222b 70%);border:1px solid var(--line)}
.mg-jaula::before{content:"";position:absolute;inset:0;
  background-image:linear-gradient(var(--line) 1px,transparent 1px),
    linear-gradient(90deg,var(--line) 1px,transparent 1px);
  background-size:26px 26px;opacity:.22}
.mg-jaula.sacude{animation:mgSacude .4s}
@keyframes mgSacude{10%,90%{transform:translateX(-3px)}30%,70%{transform:translateX(5px)}
  50%{transform:translateX(-6px)}}
.mg-yo,.mg-el{position:absolute;width:34px;height:34px;border-radius:50%;display:flex;
  align-items:center;justify-content:center;font-size:12px;font-weight:700;
  transition:all .45s cubic-bezier(.3,1,.4,1)}
.mg-yo{background:var(--acc);color:var(--acc-tx);bottom:16px;left:50%;transform:translateX(-50%)}
.mg-el{background:var(--card2,#2b323d);color:var(--tx2);border:2px solid var(--line);
  top:48px;left:50%;transform:translateX(-50%)}
.mg-el.caido{transform:translateX(-50%) rotate(78deg) translateY(44px)!important;opacity:.3!important}
.mg-el.tocado{animation:mgRetro .4s}
@keyframes mgRetro{40%{transform:translateX(-50%) translateY(-13px) scale(.9)}}
.mg-yo.lanza{animation:mgLanza .42s cubic-bezier(.3,1.5,.5,1)}
@keyframes mgLanza{45%{transform:translateX(-50%) translateY(-46px) scale(1.14)}}
.mg-flash{position:absolute;inset:0;opacity:0;pointer-events:none}
.mg-flash.on{animation:mgFog .36s ease-out}
@keyframes mgFog{0%{opacity:.85}100%{opacity:0}}
.mg-flota{position:absolute;left:50%;top:48%;transform:translateX(-50%);
  font-family:'Barlow Condensed',sans-serif;font-size:30px;font-weight:700;
  pointer-events:none;opacity:0;animation:mgFlota .9s cubic-bezier(.2,1,.4,1) forwards}
@keyframes mgFlota{0%{opacity:1;transform:translate(-50%,0) scale(.7)}
  25%{transform:translate(-50%,-14px) scale(1.25)}
  100%{opacity:0;transform:translate(-50%,-56px) scale(1)}}
.mg-aro{position:absolute;left:50%;top:26%;width:34px;height:34px;margin-left:-17px;
  border-radius:50%;border:2px solid var(--grn,#4fc98a);opacity:0;
  animation:mgOnda .55s ease-out forwards;pointer-events:none}
@keyframes mgOnda{0%{opacity:.9;transform:scale(.5)}100%{opacity:0;transform:scale(3.2)}}
/* El chivato va arriba a la izquierda: abajo se comía a tu peleador. */
.mg-guardia{position:absolute;left:10px;top:10px;right:10px;padding:5px 11px;border-radius:7px;
  font-size:10.5px;font-weight:700;letter-spacing:.07em;text-transform:uppercase;
  text-align:center;backdrop-filter:blur(2px)}
.mg-guardia.alta{background:rgba(232,112,95,.2);color:#f08d7d}
.mg-guardia.baja{background:rgba(79,201,138,.2);color:#6ddba4}
.mg-dos{display:flex;gap:7px;margin-top:10px}
.mg-dos.col{flex-direction:column}
.mg-dos.col button{text-align:left;padding:12px 13px}
.mg-dos button{flex:1;padding:13px 8px;background:var(--card);border:1px solid var(--line);
  border-radius:10px;color:var(--tx);font-family:inherit;cursor:pointer;transition:border-color .14s}
.mg-dos button:active{border-color:var(--acc)}
.mg-dos button:disabled{opacity:.45}
.mg-dos button b{display:block;font-size:14px;font-weight:700}
.mg-dos button span{display:block;font-size:11.5px;color:var(--tx3);margin-top:3px}

/* --- aparecer */
.mg-ent{opacity:0;transform:translateY(14px);animation:mgSube .45s cubic-bezier(.25,1,.4,1) forwards}
@keyframes mgSube{to{opacity:1;transform:none}}

/* ---------- tema del modo manager: pizarra y azul ----------
   Fondo oscuro pero desaturado (nunca negro puro) y el acento solo
   en las piezas que mandan. El resto lo hace el blanco sobre pizarra. */
/* Fondo casi negro y el azul oscuro de marca, como en las capturas que
   me pasó: el color manda solo donde hay que mirar. El verde y el rojo
   siguen significando bien y mal, nunca decoran. */
body.mgr{--bg:#090C10;--bg2:#0E1319;--card:#141920;--card2:#1A2029;--line:#232A35;
  --tx:#F0F3F7;--tx2:#8C97A7;--tx3:#616D7E;
  --acc:#2F74D4;--acc-tx:#F0F6FF;--red:#EF6A63;--grn:#2EE05A;--amb:#D9A441;--blu:#2F74D4;
  --sk:-14deg;                       /* la inclinación de todo lo que va en diagonal */
  background:#090C10}
/* La barra de arriba: el nombre a la izquierda y la pasta en una chapa
   inclinada a la derecha, pegada al borde. */
body.mgr #mgrTop{background:#0E1319;border-bottom:0;border-top:2px solid var(--acc)}
body.mgr #mgrTop .top-in{display:flex;flex-wrap:nowrap;align-items:stretch;
  padding:0 0 0 12px;gap:8px;min-height:50px}
body.mgr #mgrTop .logo{flex:1 1 auto;min-width:0;align-items:center}
body.mgr #mgrTop .logo span{min-width:0;overflow:hidden}
body.mgr #mgrTop .purse{flex:0 0 auto}
body.mgr #mgrTop .logo b{display:block;font-family:'Barlow Condensed',sans-serif;font-size:19px;
  white-space:nowrap;overflow:hidden;text-overflow:ellipsis;
  letter-spacing:.07em;text-transform:uppercase;line-height:1.05}
body.mgr #mgrTop .logo small{font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;
  color:var(--tx3);font-weight:700}
body.mgr #mgrTop .purse{background:var(--acc);color:var(--acc-tx);display:flex;
  flex-direction:column;justify-content:center;align-items:center;
  padding:0 12px 0 20px;margin-right:-8px;transform:skewX(var(--sk))}
body.mgr #mgrTop .purse>*{transform:skewX(calc(var(--sk) * -1))}
/* Con color explícito: la hoja base ya pinta .v y .l, y heredar del
   padre pierde contra cualquier regla propia. Por eso no se leía. */
body.mgr #mgrTop .purse .v{font-family:'Barlow Condensed',sans-serif;font-size:23px;
  font-weight:700;line-height:1;letter-spacing:.03em;color:#FFFFFF}
body.mgr #mgrTop .purse .l{font-size:8px;letter-spacing:.14em;text-transform:uppercase;
  margin-top:2px;color:rgba(255,255,255,.8);opacity:1}
body.mgr #mgrTop .mgr-salir{font-family:'Barlow Condensed',sans-serif;font-size:11px;
  letter-spacing:.08em;line-height:1.05;flex:0 0 auto;margin-right:10px;align-self:center}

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
/* Un suceso para la cara, como lo que viene, pero en ambar: no es tu
   plan, es lo que te ha caido encima. */
.mgr-suceso{background:var(--card);border:1px solid var(--amb,#e3a857);border-radius:13px;
  padding:14px 15px;margin-bottom:12px}
.mgr-suceso .k{font-size:10.5px;letter-spacing:.11em;font-weight:700;color:var(--amb,#e3a857)}
.mgr-suceso .ti{font-family:'Barlow Condensed',sans-serif;font-size:23px;line-height:1.08;
  text-transform:uppercase;color:var(--tx);margin:6px 0 5px}
.mgr-suceso .cuerpo{font-size:13.5px;color:var(--tx2);line-height:1.5;margin-bottom:4px}
/* La cabecera de estado. El bloque de color a la izquierda con la media,
   quien eres en medio y donde peleas a la derecha. Copiado en espiritu de
   los juegos de carrera que funcionan: lo primero que ves es QUE ERES. */
.mgr-estado{display:flex;align-items:stretch;gap:0;background:var(--card);
  border:1px solid var(--line);border-radius:13px;overflow:hidden;margin-bottom:9px}
.mgr-estado .media{flex:none;width:74px;background:var(--acc);color:var(--acc-tx,#101319);
  display:flex;flex-direction:column;align-items:center;justify-content:center;padding:12px 0}
.mgr-estado .media b{font-family:'Barlow Condensed',sans-serif;font-size:34px;line-height:.92}
.mgr-estado .media span{font-size:9.5px;font-weight:700;letter-spacing:.12em;text-transform:uppercase;
  opacity:.72;margin-top:2px}
.mgr-estado .qn{flex:1;min-width:0;padding:11px 13px}
.mgr-estado .qn h3{font-family:'Barlow Condensed',sans-serif;font-size:23px;line-height:1.02;
  text-transform:uppercase;color:var(--tx);margin:0}
.mgr-estado .qn small{display:block;font-size:11.5px;color:var(--tx2);margin-top:2px}
.mgr-estado .qn small.ed{color:var(--tx3);font-weight:600;letter-spacing:.03em}
.mgr-estado .dnd{flex:none;padding:11px 13px;text-align:right;border-left:1px solid var(--line);
  display:flex;flex-direction:column;justify-content:center}
.mgr-estado .dnd b{font-family:'Barlow Condensed',sans-serif;font-size:15px;line-height:1.1;
  text-transform:uppercase;color:var(--tx2);display:block;max-width:96px}
.mgr-estado .dnd span{font-size:13px;font-weight:700;color:var(--tx);margin-top:3px}

/* Lo que eres, y lo que serias con un poco mas. */
.mgr-legado{background:var(--card);border:1px solid var(--line);border-radius:11px;
  padding:10px 13px;margin-bottom:9px}
.mgr-legado .t{display:flex;align-items:baseline;gap:8px;white-space:nowrap}
.mgr-legado .t b{font-family:'Barlow Condensed',sans-serif;font-size:18px;text-transform:uppercase;
  color:var(--tx);overflow:hidden;text-overflow:ellipsis}
.mgr-legado .t span{margin-left:auto;flex:none;font-size:10.5px;color:var(--tx3);font-weight:600}
.mgr-legado .b{height:7px;border-radius:4px;background:var(--bg);overflow:hidden;margin:7px 0 6px}
.mgr-legado .b i{display:block;height:100%;background:var(--acc);border-radius:4px}
.mgr-legado .d{font-size:12px;color:var(--tx2)}

/* Filas de cajas. Cada dato en su caja, con el borde de arriba en color
   segun si es bueno, regular o malo. Se leen de un vistazo. */
.mgr-cifras{display:flex;gap:5px;margin-bottom:9px}
.mgr-cifras .cj{flex:1;min-width:0;background:var(--card);border:1px solid var(--line);
  border-top:2px solid var(--line);border-radius:9px;padding:8px 4px;text-align:center}
.mgr-cifras .cj b{display:block;font-family:'Barlow Condensed',sans-serif;font-size:21px;
  line-height:1;color:var(--tx)}
.mgr-cifras .cj span{display:block;font-size:9.5px;color:var(--tx3);margin-top:3px;
  text-transform:uppercase;letter-spacing:.05em;font-weight:600}
.mgr-cifras .cj.si{border-top-color:var(--grn,#4fc98a)}
.mgr-cifras .cj.si b{color:var(--grn,#4fc98a)}
.mgr-cifras .cj.amb{border-top-color:var(--amb,#e3a857)}
.mgr-cifras .cj.amb b{color:var(--amb,#e3a857)}
.mgr-cifras .cj.no{border-top-color:var(--red,#e8705f)}
.mgr-cifras .cj.azul{border-top-color:var(--blu,#6698e0)}
.mgr-cifras .cj.azul b{color:var(--blu,#6698e0)}
.mgr-cifras.at{flex-wrap:wrap}
.mgr-cifras.at .cj{flex:0 0 calc(33.33% - 4px)}
.mgr-cifras.at .cj b{font-size:18px}
.mgr-cifras.tres .cj b{font-size:17px}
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
/* El precio de cada salida, a la vista y en color. Verde lo que suma,
   rojo lo que resta. Se lee de un vistazo, sin leerse la frase. */
/* Ojo: .mgr-opc span los pone en bloque y a todo lo ancho, asi que aqui
   hay que ganarle en especificidad o los cromos salen como barras. */
.mgr-opc .mgr-cromos,.mgr-cromos{display:flex;flex-wrap:wrap;gap:5px;margin-top:8px;width:auto}
.mgr-opc .mgr-cromo,.mgr-cromo{display:inline-flex;align-items:baseline;gap:4px;
  padding:3px 8px;border-radius:6px;width:auto;
  font-size:12px;font-weight:700;letter-spacing:.01em;line-height:1.35}
.mgr-opc .mgr-cromo i,.mgr-cromo i{display:inline;font-style:normal;font-size:10.5px;
  font-weight:600;opacity:.82;text-transform:uppercase;letter-spacing:.04em}
.mgr-cromo.si{background:rgba(79,201,138,.17);color:#6ddba4}
.mgr-cromo.no{background:rgba(232,112,95,.17);color:#f08d7d}
.mgr-cromo.neutro{background:var(--bg);color:var(--tx3)}
/* El aviso en palabras. Los numeros te dicen cuanto; esto te dice que
   va a pasar, que es lo que te hace dudar de verdad. */
.mgr-opc .mgr-aviso,.mgr-aviso{display:block;width:auto;margin-top:7px;font-size:12px;
  color:var(--amb,#e3a857);font-weight:600;line-height:1.4}
.mgr-opc .mgr-aviso::before{content:"▲ ";font-size:9px;vertical-align:1px;opacity:.9}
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
  if (esMgr) { window.scrollTo(0, 0); pinta(); } else { escondeNav(); }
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
  if (!S.peleador) { escondeNav(); refrescaBarra(null, null, S.gimnasio); return pintaCreacion(c); }
  pintaNav(S.tab || "semana");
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
    '<div class="fld"><label>De dónde es</label><select id="mgPais">' +
      PAISES.map(x => '<option' + (x === "España" ? " selected" : "") + '>' + x + '</option>').join("") +
      '</select></div>' +
    '<div class="fld"><label>Años al empezar</label><select id="mgEdad">' +
      [19, 21, 23, 25, 27, 29].map(x => '<option value="' + x + '"' + (x === 23 ? " selected" : "") +
        '>' + x + ' años' + (x <= 21 ? " · carrera larga, empiezas verde"
          : x >= 27 ? " · empiezas hecho, te queda menos" : "") + '</option>').join("") +
      '</select></div>' +
    '</div>';

  // --- cómo está hecho: esto sí pesa en el cage
  h += '<div class="box" style="margin-bottom:12px">' +
    '<div class="mgr-rd" style="text-align:left;margin-bottom:8px">CÓMO ESTÁ HECHO</div>' +
    '<div class="fld"><label>Altura</label>' +
    '<input type="range" id="mgAlt" min="158" max="200" value="177">' +
    '<div class="mgr-nota" id="mgAltTx" style="margin-top:2px">177 cm</div></div>' +
    '<div class="mgr-nota" style="margin-top:8px">De dónde es y cuánto mide no le suman ni le ' +
    'restan nada. Son suyos. Los atributos los repartes tú, enteros.</div>' +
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
    '<button class="mg-gordo brilla" id="mgCrear">Empezar la carrera</button>' +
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
    $("#mgAtribs").innerHTML = ATRIB_COMPRA.map(([k, nom, desc]) =>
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

  // La altura, y nada más. Los brazos eran una pregunta que no cambiaba
  // nada, así que sobraba.
  const pintaAltura = () => {
    $("#mgAltTx").textContent = Number($("#mgAlt").value) + " cm";
  };
  pintaAltura();
  $("#mgAlt").oninput = pintaAltura;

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
    nacionalidad: String($("#mgPais").value || "España"),
    edad: Number($("#mgEdad").value || 23),
    altura: Number($("#mgAlt").value || 177),
    alcance: Number($("#mgAlt").value || 177),
    estilo: Math.round(estiloDe(a) * 100) / 100,
  };
  let { data: p, error } = await sb.from("mgr_peleadores").insert(fila).select().single();

  // Si la base de datos todavía no tiene las columnas de identidad
  // (nacionalidad, altura, alcance, edad), se crea sin ellas en vez de
  // dejarte tirado, y se avisa de qué falta por pasar.
  if (error && /column|schema cache/i.test(error.message || "")) {
    const basico = { ...fila };
    const sueltas = [];
    for (const k of ["nacionalidad", "edad", "altura", "alcance"]) {
      if (new RegExp("'" + k + "'").test(error.message)) sueltas.push(k);
    }
    for (const k of ["nacionalidad", "edad", "altura", "alcance"]) delete basico[k];
    const r2 = await sb.from("mgr_peleadores").insert(basico).select().single();
    if (!r2.error) {
      p = r2.data; error = null;
      S.aviso = "Se creó, pero tu base de datos aún no guarda la nacionalidad " +
        "ni la altura. Pasa el SQL 30_nuevo.sql en Supabase para que se guarden.";
    }
  }
  if (error) {
    btn.disabled = false;
    const falta = /column|schema cache/i.test(error.message || "");
    return di(falta
      ? "Falta pasar el SQL en Supabase. Abre tu proyecto → SQL Editor → pega " +
        "30_nuevo.sql → Run. (" + error.message + ")"
      : "No se pudo crear: " + error.message);
  }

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
// La energía diaria se fue. Ahora es PUESTA A PUNTO y vive en la carrera
// (car.forma), se gasta entrenando y se recupera descansando. Pelear
// también cuesta: sales del cage peor de lo que entraste.
const CUESTA_PELEAR = 22;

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
  pegada: "Saco pesado", menton: "Banco de cuello", tecnica: "Ring", lucha: "Jaula",
  suelo: "Tatami", cardio: "Zona de físico",
};
const costeGim = n => Math.round(400 * Math.pow(3, n));
const produce = (gim, at) => Math.pow(1.22, gim["gim_" + at] || 0);

// ---------- ESTANTE 2: el equipo (del peleador, muere con él)
// Cada nivel le da un 5% más de ese atributo, y se nota en la barra ya.
const EQ_MAX = 5;
const EQUIPO = {
  pegada: "Guantillas", menton: "Protector bucal a medida", tecnica: "Manoplas",
  lucha: "Muñeco de agarre", suelo: "Quimono de rodaje", cardio: "Cuerda",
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
// En amateur no hay bolsa: poner "1 €" era mentir con cara de verdad.
const diceBolsa = b => (b || 0) <= 1 ? "sin bolsa" : b + " €";

const costePunto = (v, comprados) =>
  Math.round(precioPunto(v) * 1.2 * Math.pow(1.35, comprados || 0));

// ---------- PISO 1: la gente que te rodea
// Toca los sistemas nuevos: cuánto riesgo tienes de romperte, cómo de
// rápido se te va el cuerpo con los años, y lo a punto que llegas.
const STAFF = {
  preparador: { et: "Preparador físico", precio: 900, col: "si",
                dice: "Te rompes bastante menos entrenando",
                nota: "-35% de riesgo de lesión, para siempre" },
  nutri:      { et: "Nutricionista", precio: 750, col: "si",
                dice: "Llegas mejor y el peso deja de ser un problema",
                nota: "La puesta a punto te cuesta 3 menos cada semana" },
  medico:     { et: "Médico deportivo", precio: 1400, col: "amb",
                dice: "El cuerpo aguanta más años",
                nota: "El declive de la edad va un 40% más despacio" },
  cirugia:    { et: "Cirugía reparadora", precio: 2200, col: "amb",
                dice: "Arregla una secuela vieja",
                nota: "Te devuelve 2 puntos de lo que perdiste por lesión" },
};

// ---------- PISO 2: consumibles, se gastan en un campamento
const CONSUMIBLES = {
  energia:  { et: "Bebida de recuperación", precio: 60,
              dice: "Te devuelve 40 de puesta a punto, ahora mismo" },
  fisio:    { et: "Fisioterapia", precio: 40,
              dice: "Te quita lo de venir tocado" },
  sparring: { et: "Sparring de nivel", precio: 120,
              dice: "Un compañero bueno para preparar la próxima: +4 a todo, solo esa pelea" },
  asesor:   { et: "Asesor de prensa", precio: 180,
              dice: "La próxima rueda de prensa, con las respuestas sopladas" },
  altura:   { et: "Campamento en altura", precio: 320,
              dice: "Dos semanas arriba: +25 de puesta a punto y aguantas más" },
};

// ---------- PISO 3: caprichos. No dan ni un punto. Dan caché.
// Es lo único que compras porque sí, y por eso es lo más caro.
const CAPRICHOS = {
  coche:  { et: "El coche", precio: 2600, cache: 22,
            dice: "Para que te vean llegar" },
  cadena: { et: "La cadena", precio: 1100, cache: 10,
            dice: "Se ve desde el otro lado del cage" },
  reloj:  { et: "El reloj", precio: 1800, cache: 15,
            dice: "No da la hora mejor que el tuyo" },
  casa:   { et: "La casa de tu madre", precio: 6000, cache: 40,
            dice: "Esto no es caché. Esto es otra cosa." },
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

// En la calle no hay promotor: PROMOTORES[0] es null a propósito. Pedirle
// el nombre reventaba la bandeja entera y dejaba dos cajas vacías.
const promotorDe = car => PROMOTORES[(car && car.escalon) || 0] ||
  { n: "Nadie, todavía", g: "La calle",
    d: "Aquí no hay promotor. Pelea, gana, y alguien se fijará." };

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
    // los rivales también miden: sin esto el alcance no significaría nada
    alcance: (ALTURA_BASE[categoria] || 177) + rnd(17) - 8,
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
  // La pelea que ya has firmado NO se toca nunca. Si se borra, el
  // campamento se queda contando para una pelea que no existe.
  const salva = o => String(o.id) === String(car.firmada);
  if (data && data.length >= 3) {
    if (data.length > 3) {   // si alguna vez sobran, fuera (menos la firmada)
      const sobran = data.slice(3).filter(o => !salva(o)).map(o => o.id);
      if (sobran.length) await sb.from("mgr_ofertas").delete().in("id", sobran);
    }
    return data.slice(0, 3);
  }
  if (data && data.length) {   // quedaron sueltas: empezamos limpio
    const fuera = data.filter(o => !salva(o)).map(o => o.id);
    if (fuera.length) await sb.from("mgr_ofertas").delete().in("id", fuera);
  }
  // Y si hay una firmada, no se generan otras: estás en campamento.
  if (car.firmada) {
    const quedan = (data || []).filter(salva);
    if (quedan.length) return quedan;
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

// El barrio: a dónde puedes ir, siempre. Antes estaba escondido detrás
// de "Ver qué hay" y había que entrar para poder salir a otro sitio.
// Ahora va fija abajo, como en cualquier app: se ve desde todas partes.
const SITIOS = [
  ["semana",   "Semana",  "M4 7h16M4 12h16M4 17h10"],
  ["peleas",   "El bar",  "M5 4h14l-2 7a5 5 0 0 1-10 0zM12 11v7M8 21h8"],
  ["bandeja",  "Bandeja", "M3 7l9 6 9-6M3 7v10h18V7"],
  ["gimnasio", "Tienda",  "M4 8h16l-1 12H5zM9 8V6a3 3 0 0 1 6 0v2"],
];
// Vive fuera del contenedor que se repinta, pegada abajo. Se crea una
// vez y solo se le cambia cuál está encendida.
function pintaNav(activa) {
  let nav = document.getElementById("mgNav");
  if (!nav) {
    nav = document.createElement("nav");
    nav.id = "mgNav"; nav.className = "mg-nav";
    document.body.appendChild(nav);
    nav.addEventListener("click", e => {
      const b = e.target.closest("[data-tab]");
      if (!b) return;
      S.tab = b.dataset.tab; S.eligiendo = null; pinta();
      window.scrollTo({ top: 0, behavior: "instant" });
    });
  }
  nav.innerHTML = SITIOS.map(([k, n_, d]) =>
    '<button data-tab="' + k + '" aria-pressed="' + (k === activa) + '"' +
    (k === "bandeja" && S.sinLeer ? ' class="hay"' : '') + '>' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>' +
    '<span>' + n_ + '</span></button>').join("");
  nav.style.display = "";
  return nav;
}
function escondeNav() {
  const nav = document.getElementById("mgNav");
  if (nav) nav.style.display = "none";
}

function barraBarrio(activa) {
  return '<nav class="mg-nav">' + SITIOS.map(([k, n_, d]) =>
    '<button data-tab="' + k + '" aria-pressed="' + (k === activa) + '"' +
    (k === "bandeja" && S.sinLeer ? ' class="hay"' : '') + '>' +
    '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="' + d + '"/></svg>' +
    '<span>' + n_ + '</span></button>'
  ).join("") + '</nav>';
}

// Ya no hace falta un "volver": la barra de abajo te lleva a todo.
function barraPestanas(activa) { return ""; }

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
    // La RPC puede devolver la fila o un array de una fila: las dos valen.
    sb.rpc("mgr_mi_gimnasio")
      .then(r => (Array.isArray(r.data) ? r.data[0] : r.data) || {})
      .catch(() => ({})),
  ]);
  const energia = car.forma == null ? 100 : car.forma;   // puesta a punto
  const restan = car.cuerpo === "lesionado" ? 0 : 3;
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
    sb.from("mgr_peleas").select("*").eq("carrera_id", car.id).limit(200)
      .then(r => {
        const todas = ordenaPeleas(r.data || []);
        // Una sola fuente para las cuatro cifras: las peleas que de verdad
        // están guardadas. Así no pueden contradecirse entre ellas.
        S.kosTotal = todas.filter(x => x.gane && x.metodo !== "Decision").length;
        S.peleasTotal = todas.length;
        S.ganadasTotal = todas.filter(x => x.gane).length;
        return todas.slice(0, 3);
      }).catch(() => { S.kosTotal = 0; S.peleasTotal = 0; S.ganadasTotal = 0; return []; }),
  ]);
  S.firmada = firmada;

  // El suceso que tengas abierto. Esto faltaba: se guardaban en la base y
  // no los leía nadie, así que no te pasaba nada en toda la carrera.
  const { data: sucAb } = await sb.from("mgr_sucesos")
    .select("*").eq("carrera_id", car.id).eq("estado", "abierto")
    .order("creado", { ascending: false }).limit(1);
  S.suceso = (sucAb || [])[0] || null;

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
  let ficha = pintaEstado(p, car, gim, energia, ultimas);
  // La licencia entera (foto, barras de atributos, medidores) la sustituye
  // la cabecera de estado: decía lo mismo ocupando tres veces más.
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

    // ¿se le acabó la carrera? eso manda sobre todo lo demás
    const fin = motivoDeRetiro(p, car);
    if (fin && !car.retirado) { await pantallaRetiro(p, car, gim, fin); return; }

    // Lo que acaba de pasar, antes que nada: se ve, se lee, y sigues tú.
    if (S.hecho) {
      const r = S.hecho;
      c.innerHTML = h + ficha + pintaSemanaHecha(p, car, r);
      cableaSalir(); cableaPestanas(c);
      animaSemana(r);
      const sig = document.getElementById("mgSigue");
      if (sig) sig.onclick = () => { S.hecho = null; pinta(); };
      return;
    }

    // Si te ha pasado algo, eso manda: se contesta antes de seguir.
    if (S.suceso) {
      c.innerHTML = h + ficha +
        (S.cumple ? pintaCumple(S.cumple, p) : "") +
        pintaSuceso(S.suceso);
      S.cumple = null;
      cableaSalir(); cableaPestanas(c); cableaSucesoAqui(p, car);
      return;
    }
    c.innerHTML = h + ficha +
      (S.cumple ? pintaCumple(S.cumple, p) : "") +
      pintaCamp(p, car, firmada);
    S.cumple = null; S.subio = null; S.trabajado = null;
    cableaSalir(); cableaPestanas(c); cableaCamp(p, car, gim);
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
  if (S.tab === "campamento") {       // sitio viejo: ya no existe, al inicio
    S.tab = "semana"; return pintaCarrera(c);
  }
  if (false) {
    c.innerHTML = h + tiraCorta(car, energia) + pintaCampamento(p, car, gim, hechas);
    cableaSalir(); cableaPestanas(c); cableaCampamento(p, car, gim, hechas);
    return;
  }
  if (S.tab === "gimnasio") {
    c.innerHTML = h + tiraCorta(car, energia) + pintaGimnasio(p, car, gim);
    cableaSalir(); cableaPestanas(c); cableaGimnasio(p, car, gim);
    cableaDejar(p, car);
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
      '<div class="mgr-nota">Está lesionado. Hasta que no le den el alta no pelea.</div></div>';
  } else {
    h += '<div style="font-size:13px;color:var(--tx2);margin:0 0 8px 2px">' +
      (car.escalon === 0
        ? 'Tres peleas. No hay bolsa: cobras lo que la gente apueste por ti.'
        : 'Tres ofertas. Elige una.') +
      ' Llegas con ' + energia + ' de puesta a punto' +
      (energia < 50 ? ', que es poco.' : '.') + '</div>';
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
        '<div class="pie"><div class="eur">' + diceBolsa(o.bolsa) + '</div>' +
        '<small>' + (car.escalon === 0 ? 'apuestas · ' : '') +
        o.asaltos + (o.asaltos === 1 ? ' asalto' : ' asaltos') + '</small>' +
        '<button class="btn" data-of="' + o.id + '" style="width:auto;padding:9px 16px">Aceptar' +
        rayo(CUESTA_PELEAR, true) + '</button>' +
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
    // Firmar abre el campamento: ocho semanas hasta la fecha.
    car.firmada = o.id;
    car.camp = CAMP_SEMANAS;
    // Si esto no se guarda, el campamento no arranca y te quedas
    // entrenando para una pelea que nunca llega. Antes fallaba callado.
    const rf = await sb.from("mgr_carreras")
      .update({ firmada: o.id, camp: CAMP_SEMANAS }).eq("id", car.id);
    if (rf && rf.error) {
      car.firmada = null; car.camp = 0;
      S.aviso = "No se pudo firmar: a tu base de datos le faltan columnas. " +
        "Pasa 30_nuevo.sql en Supabase (SQL Editor → pegar → Run) y vuelve a intentarlo.";
      await cargar(); return pinta();
    }
    await pantallaFirma(o, car, p);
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

  const queda = (car.forma == null ? 100 : car.forma) - 14;
  if (queda >= 0) await sb.from("mgr_carreras").update({ forma: queda }).eq("id", car.id);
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
    '<span class="en">' + energia + ' <i>a punto</i></span></div>';
}


// =====================================================================
//  QUIÉN ERES AHORA MISMO
//  La edad y el legado son lo primero que tiene que ver alguien que abre
//  la app. No "qué escalón": QUÉ ERES, y qué serías con un poco más.
// =====================================================================
// El reloj vive ahora en EL RELOJ, más abajo. Antes estaba aquí duplicado.

// Lo que eres para la gente. No se compra: se hace peleando.
const LEGADOS = [
  [0,   "Uno más",          "Nadie sabe cómo te llamas."],
  [25,  "Te suena",         "En el gimnasio ya te saludan."],
  [50,  "Cabeza de cartel", "Tu nombre vende entradas."],
  [75,  "Ídolo",            "Hay críos que quieren ser tú."],
  [100, "Leyenda",          "Ya no hace falta que ganes nada."],
];
function legadoDe(car) {
  const n = Math.max(0, Math.min(100,
    Math.round((car.victorias || 0) * 2.5) + (car.escalon || 0) * 7 +
    Math.floor((car.cache || 0) / 25)));
  let i = 0;
  while (i + 1 < LEGADOS.length && n >= LEGADOS[i + 1][0]) i++;
  const sig = LEGADOS[i + 1] || null;
  return { n, et: LEGADOS[i][1], dice: LEGADOS[i][2], sig: sig && sig[1], falta: sig && sig[0] };
}

// Guarda cómo estaba cada atributo al empezar el año, para poder
// pintar la flecha de si subió o bajó.
function flechaDe(p, k) {
  const ref = (S.foto || {})[k];
  if (ref == null || ref === p[k]) return "";
  return p[k] > ref ? '<i class="mg-sube">▲</i>' : '<i class="mg-baja">▼</i>';
}

function pintaEstado(p, car, gim, energia, ultimas) {
  const L = legadoDe(car), r = recordVisible(car);
  const media = Math.round(ATRIB.reduce((a, x) => a + (p[x[0]] || 0), 0) / ATRIB.length);
  // de toda la carrera: contarlos solo sobre las tres últimas daba un
  // número que no cuadraba con el récord de al lado
  const kos = S.kosTotal != null
    ? S.kosTotal
    : (ultimas || []).filter(x => x.gane && x.metodo !== "Decision").length;

  let h = '<div class="mg-est mg-ent">' +
    '<div class="media"><b>' + media + '</b><span>media</span></div>' +
    '<div class="qn"><h3>' + esc(p.nombre) + '</h3>' +
    '<small>' + esc((CATEGORIAS.find(x => x[0] === p.categoria) || [])[1] || p.categoria) +
      (p.nacionalidad ? ' · ' + esc(p.nacionalidad) : '') + '</small>' +
    '<small class="ed">' + añoDe(car) + ' · ' + edadDe(p, car) + ' años</small></div>' +
    '<div class="dnd"><b>' + esc(ESCALERA[car.escalon][0]) + '</b>' +
    '<span>' + r.v + '-' + r.d + '</span></div></div>';

  // el legado, con lo siguiente a la vista
  const pct = L.falta ? Math.round(100 * (L.n - 0) / L.falta) : 100;
  h += '<div class="mg-leg mg-ent" style="animation-delay:.05s"><div class="t"><b>' + esc(L.et) + '</b>' +
    '<span>' + L.n + ' de ' + (L.falta || 100) + '</span></div>' +
    '<div class="mg-tramos">' + [0,1,2,3,4].map(i => {
      const d = Math.max(0, Math.min(1, (L.n / (L.falta || 100) * 5) - i));
      return '<i><u style="--p:' + d + ';animation-delay:' + (0.25 + i * 0.07) + 's"></u></i>';
    }).join("") + '</div>' +
    '<div class="d">' + esc(L.dice) +
    (L.sig ? ' <b style="color:var(--tx2)">Luego, ' + esc(L.sig.toLowerCase()) + '.</b>' : '') +
    '</div></div>';

  // las cuatro cifras que importan
  const nT = S.peleasTotal != null ? S.peleasTotal : r.v + r.d;
  const vT = S.ganadasTotal != null ? S.ganadasTotal : r.v;
  const dT = Math.max(0, nT - vT);
  h += '<div class="mg-rot">Su récord</div>' +
    '<div class="mg-cifras mg-ent" style="animation-delay:.1s">' +
    caja(nT, "peleas", "") + caja(vT, "ganadas", "si") +
    caja(kos, "por KO", kos ? "si" : "") +
    caja(dT, "perdidas", dT ? "no" : "") + '</div>';

  // los atributos, con flecha de si subió o bajó este año
  h += '<div class="mg-rot">Lo que sabe hacer</div>' +
    '<div class="mg-cifras at mg-ent" style="animation-delay:.15s">' + ATRIB.map(([k, et]) => {
      const v_ = p[k] || 0;
      const pct = Math.max(0, Math.min(100,
        Math.round(100 * Number(car["prep_" + k] || 0) / precioPunto(v_))));
      let cls = v_ >= 75 ? "si" : v_ >= 65 ? "amb" : "";
      if (S.subio === k) cls += " late";   // el que acaba de subir, da un salto
      // la barrita de abajo es lo que llevas hacia el punto siguiente
      return caja(v_ + flechaDe(p, k), et, cls,
        '<u class="mg-prep"><i style="width:' + pct + '%"></i></u>');
    }).join("") + '</div>';

  // tres monedas que no son lo mismo, y por eso van en colores distintos
  h += '<div class="mg-rot">Lo que tiene</div>' +
    '<div class="mg-cifras dinero mg-ent" style="animation-delay:.2s">' +
    caja((gim.dinero || 0) + " €", "en caja", "azul") +
    caja((car.cache || 0), "caché", "amb") +
    caja(L.n, "legado", "si") + '</div>';
  return h;
}

const caja = (v, et, cls, extra) =>
  '<div class="cj ' + (cls || "") + '"><b>' + v + '</b><span>' + et + '</span>' +
  (extra || "") + '</div>';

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
      '<button class="btn mini" data-tab="peleas" style="margin-top:11px">Buscarle pelea</button>' +
      '</div>';
  }
  const r = firmada.rival || {};
  const faltan = car.camp || 0;
  const cuando = faltan <= 0 ? "ya" : faltan === 1 ? "la semana que viene" : "en " + faltan + " semanas";
  const listo = (firmada.estudio || 0) >= 1 || firmada.careo || firmada.plan_esquina;
  return '<div class="mgr-viene">' +
    '<div class="k">PELEAS ' + cuando.toUpperCase() + '</div>' +
    '<div class="qn"><b>' + esc(r.nombre || "tu rival") + '</b>' +
    '<span>' + esc(r.record || "") + ' · ' + diceBolsa(firmada.bolsa) + '</span></div>' +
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
//  EL RELOJ
//  Una carrera ya no es infinita. El peleador cumple años, crece, llega
//  a su techo y empieza a bajar. Lo que no haga antes de los 32 no lo
//  va a hacer nunca, y eso es lo que hace que una semana valga algo.
// =====================================================================
const SEMANAS_AÑO = 52, AÑO_CERO = 2026;
const añoDe  = car => AÑO_CERO + Math.floor(((car.semana || 1) - 1) / SEMANAS_AÑO);
const edadDe = (p, car) => (p.edad || 23) + Math.floor(((car.semana || 1) - 1) / SEMANAS_AÑO);

// Cómo le sienta la edad a cada cosa. Hasta los 27 crece, hasta los 31
// se mantiene, y a partir de ahí se le va: primero el cardio y el
// mentón, que son los que más corren. La técnica y el suelo aguantan
// casi hasta el final, y por eso un viejo acaba siendo luchador.
const SE_VA = { cardio: 1.6, menton: 1.4, pegada: 1.0, lucha: 0.7, tecnica: 0.3, suelo: 0.3 };

function declivePorAño(p, car) {
  // el médico deportivo no para el reloj, pero lo frena
  const kMed = car.st_medico ? 0.6 : 1;
  const e = edadDe(p, car);
  if (e <= 31) return null;
  const dureza = (e - 31) / 2.6;            // a los 34 ya se nota, a los 38 duele
  const cam = {};
  for (const [k, peso] of Object.entries(SE_VA)) {
    const baja = Math.round(dureza * kMed * peso + (Math.random() < 0.4 ? 1 : 0));
    if (baja > 0) cam[k] = Math.max(22, (p[k] || 50) - baja);
  }
  return Object.keys(cam).length ? cam : null;
}

// Cuándo se acaba. Tres formas: los años, el mentón roto de tanto KO
// encajado, o que ya no te llame nadie.
function motivoDeRetiro(p, car) {
  const e = edadDe(p, car);
  if (e >= 42) return { k: "edad", t: "Se acabó el tiempo",
    x: e + " años. El cuerpo ya no se entera de lo que le pides." };
  if ((p.menton || 60) <= 30 && (car.derrotas_seguidas || 0) >= 2)
    return { k: "menton", t: "El médico ha dicho que no",
      x: "Demasiados golpes en la cabeza. Te retiran la licencia por tu bien, aunque hoy no lo veas." };
  if (e >= 36 && car.escalon <= 1 && (car.victorias || 0) < 6)
    return { k: "nadie", t: "Dejó de sonar el teléfono",
      x: "Treinta y seis años peleando en polideportivos. Ya no viene nadie a buscarte." };
  return null;
}
const puedeRetirarse = (p, car) => edadDe(p, car) >= 33 || (car.victorias || 0) >= 12;

// =====================================================================
//  EL CUERPO
//  La energía diaria se acabó. Ahora hay PUESTA A PUNTO dentro del
//  campamento: cada sesión te la baja, descansar te la sube, y llegas a
//  la pelea con la que tengas. Entrenar más te hace mejor y te hace
//  llegar peor, y esa es la decisión de verdad de un campamento.
// =====================================================================
const ESTADOS = {
  entero:    { et: "Entero",    d: "Todo bien.", cls: "si" },
  tocado:    { et: "Tocado",    d: "Entrena a la mitad y pelea mermado.", cls: "amb" },
  lesionado: { et: "Lesionado", d: "Ni pelear ni entrenar fuerte.", cls: "no" },
};

// El riesgo de romperte sube cuanto peor llegues. Por debajo de 30 y
// apretando, se dispara.
function riesgoDeLesion(car, gim, duro) {
  // el preparador físico se nota aquí, que es donde duele
  const f = car.forma == null ? 100 : car.forma;
  // Entrenando a punto casi no te rompes. Machacándote por debajo de 45,
  // sí: eso era lo que él quería, que el castigo venga de apretar de más
  // y no de la mala suerte.
  let r = 0.015 + Math.max(0, (45 - f)) * 0.006;    // a 100 es 1,5%; a 20, un 17%
  if (car.cuerpo === "tocado") r *= 2.2;
  if (duro) r *= 1.5;
  r *= Math.max(0.5, 1 - (gim.nivel_instalaciones || 0) * 0.11);
  const kStaff = car.st_preparador ? 0.65 : 1;
  return (Math.min(0.45, r)) * kStaff;
}

// Lo que te cuesta romperte. De joven son semanas; de viejo son semanas
// Y un trozo de ti que no vuelve.
function lesionaA(p, car) {
  const e = edadDe(p, car);
  const base = 3 + rnd(5);
  const semanas = e >= 34 ? base + 2 + rnd(4) : base;
  const deja = e >= 34 && Math.random() < 0.55;
  const donde = deja ? elige(["cardio", "menton", "lucha"]) : null;
  return { semanas, donde, e };
}

// =====================================================================
//  EL CAMPAMENTO
//  La unidad del juego deja de ser el día y pasa a ser la semana, y las
//  semanas se cuentan hacia una fecha. Lo que planificas, pasa.
// =====================================================================
const CAMP_SEMANAS = 8;
const TRABAJOS = {
  tecnica:  { et: "Técnica",  d: "Pulir lo que ya sabe.",        cuesta: 14, campos: ["tecnica", "suelo"] },
  fisico:   { et: "Físico",   d: "Correr, pesas y aguantar.",    cuesta: 16, campos: ["cardio", "lucha"] },
  sparring: { et: "Sparring", d: "Lo que más sube y lo que más duele.", cuesta: 24, campos: ["pegada", "menton", "tecnica"] },
  descanso: { et: "Descansar", d: "Se recupera y se le quita lo tocado.", cuesta: -28, campos: [] },
  estudiar: { et: "Ver cintas", d: "Mirar al que te toca.",      cuesta: 0,  campos: [] },
};


// =====================================================================
//  PASAR LA SEMANA
//  Lo que elijas para esta semana, pasa. Entrena solo, te cuesta puesta
//  a punto, y te cuenta qué ha salido. Si te rompes, te rompes.
// =====================================================================
async function pasaSemana(p, car, gim, k) {
  const T = TRABAJOS[k] || TRABAJOS.descanso;
  const partes = [];
  let forma = car.forma == null ? 100 : car.forma;
  const cam = {};
  // Lo de antes, para poder enseñar qué ha cambiado y no dejarte con la
  // sensación de que no ha pasado nada.
  const antes = { forma, cuerpo: car.cuerpo || "entero", camp: car.camp || 0 };
  for (const [a] of ATRIB) antes[a] = p[a] || 0;

  // --- lesionado: la semana se va en recuperarse y no hay más
  if (car.cuerpo === "lesionado") {
    const quedan = Math.max(0, (car.semanas_baja || 1) - 1);
    cam.semanas_baja = quedan;
    cam.forma = Math.min(100, forma + 9);
    if (quedan === 0) {
      cam.cuerpo = "entero";
      partes.push("Alta médica. Ya puedes volver al gimnasio.");
    } else {
      partes.push("Semana de recuperación. Te quedan " + quedan +
        (quedan === 1 ? " semana." : " semanas."));
    }
  } else if (k === "descanso") {
    cam.forma = Math.min(100, forma - T.cuesta);
    if (car.cuerpo === "tocado" && Math.random() < 0.65) {
      cam.cuerpo = "entero";
      partes.push("Descanso. Se le ha quitado lo tocado y llega más entero.");
    } else {
      partes.push("Descanso. Recupera " + Math.min(100 - forma, -T.cuesta) + " de puesta a punto.");
    }
  } else if (k === "estudiar") {
    partes.push("Semana viendo cintas del que le toca.");
  } else if (!T.campos.length) {
    partes.push("Semana perdida. No habías puesto nada.");
  } else {
    // --- entrenar de verdad
    const duro = k === "sparring";
    const riesgo = riesgoDeLesion(car, gim, duro);
    if (Math.random() < riesgo) {
      const L = lesionaA(p, car);
      cam.cuerpo = "lesionado"; cam.semanas_baja = L.semanas;
      cam.forma = Math.max(10, forma - 20);
      let t = "Se ha roto entrenando. " + L.semanas + " semanas fuera.";
      if (L.donde) {
        const nuevo = Math.max(22, (p[L.donde] || 50) - 1);
        await sb.from("mgr_peleadores").update({ [L.donde]: nuevo }).eq("id", p.id);
        p[L.donde] = nuevo;
        cam.secuelas = (car.secuelas || 0) + 1;
        t += " A su edad esto deja huella: un punto menos de " +
          (ATRIB_NOM[L.donde] || L.donde) + ", y no vuelve.";
      }
      partes.push(t);
      if (car.firmada) {
        cam.firmada = null; cam.camp = 0;
        cam.rel_promotor = Math.max(0, (car.rel_promotor || 50) - 14);
        partes.push("Se cae la pelea. Al promotor no le ha hecho ninguna gracia.");
        await escribe(car.id, promotorDe(car).n, "promotor", "La pelea se cae",
          "Me dejas con el cartel hecho. Cúrate, pero esto me cuesta dinero.");
      }
    } else {
      // entrena donde esté más flojo, como haría su entrenador
      const at = T.campos.slice().sort((a, b) => (p[a] || 50) - (p[b] || 50))[0];
      let pr = prepSesion(k, gim, at, car.rel_entrenador);
      if (car.cuerpo === "tocado") pr = Math.ceil(pr / 2);
      if (forma < 40) pr = Math.ceil(pr * 0.6);      // a medio gas rinde a medio gas
      await sb.from("mgr_carreras")
        .update({ ["prep_" + at]: Number(car["prep_" + at] || 0) + pr }).eq("id", car.id);
      const { data: subio } = await sb.rpc("mgr_cuaja", { p_carrera: car.id, p_at: at });
      const et = ATRIB_NOM[at] || at;
      cam.forma = Math.max(0, forma - Math.max(0, T.cuesta - (car.st_nutri ? 3 : 0)));
      if (subio > 0) S.subio = at;      // para que la caja dé un salto al pintarse
      // para poder enseñar el avance aunque todavía no haya subido punto
      cam["prep_" + at] = subio > 0 ? 0 : Number(car["prep_" + at] || 0) + pr;
      S.trabajado = { at, de: Number(car["prep_" + at] || 0),
                      a: cam["prep_" + at], subio, tope: precioPunto(p[at] || 50) };
      partes.push(subio > 0
        ? T.et + ". " + et.charAt(0).toUpperCase() + et.slice(1) + " sube a " + ((p[at] || 50) + subio) + "."
        : T.et + " de " + et + ". +" + pr + " de preparación.");
      if (cam.forma < 30) partes.push("Está llegando al límite. Un día más así y se parte.");
    }
  }

  // --- corre el reloj
  const semanaVieja = car.semana || 1;
  cam.semana = semanaVieja + 1;
  if (car.camp > 0 && car.cuerpo !== "lesionado") cam.camp = Math.max(0, car.camp - 1);

  // --- ¿ha cumplido años? entonces le pasa factura
  const añoViejo = Math.floor((semanaVieja - 1) / SEMANAS_AÑO);
  const añoNuevo = Math.floor((cam.semana - 1) / SEMANAS_AÑO);
  let cumple = null;
  if (añoNuevo > añoViejo) {
    const car2 = { ...car, semana: cam.semana };
    const baja = declivePorAño(p, car2);
    if (baja) {
      await sb.from("mgr_peleadores").update(baja).eq("id", p.id);
      const antes = {};
      for (const k2 of Object.keys(baja)) antes[k2] = p[k2];
      Object.assign(p, baja);
      cumple = { edad: edadDe(p, car2), baja, antes };
    } else {
      cumple = { edad: edadDe(p, car2), baja: null };
    }
    try { await corredCircuito({ ...car, semana: cam.semana }); } catch (e) {}
  }

  let r = await sb.from("mgr_carreras").update(cam).eq("id", car.id);

  // Si la base no tiene alguna columna nueva, el update entero se cae y
  // la semana no avanza: ni baja la puesta a punto, ni corre el
  // campamento. Antes pasaba en silencio y parecía que el juego iba.
  let aviso = null;
  if (r && r.error) {
    const CORE = ["semana", "forma", "cuerpo", "semanas_baja", "camp", "firmada"];
    const minimo = {};
    for (const k of CORE) if (k in cam) minimo[k] = cam[k];
    const r2 = await sb.from("mgr_carreras").update(minimo).eq("id", car.id);
    if (r2 && r2.error) {
      const faltan = {};
      for (const k of Object.keys(minimo)) {
        const una = await sb.from("mgr_carreras")
          .update({ [k]: minimo[k] }).eq("id", car.id);
        if (una && una.error) faltan[k] = true; else delete cam[k];
      }
      aviso = "Tu base de datos no tiene " + Object.keys(faltan).join(", ") +
        ". Pasa 30_nuevo.sql en Supabase o la semana no avanza.";
      for (const k of Object.keys(faltan)) delete cam[k];
    } else {
      for (const k of Object.keys(cam)) if (!(k in minimo)) delete cam[k];
      aviso = "Guardado a medias: falta pasar 30_nuevo.sql en Supabase.";
    }
  }
  Object.assign(car, cam);
  const despues = { forma: car.forma == null ? 100 : car.forma,
                    cuerpo: car.cuerpo || "entero", camp: car.camp || 0 };
  for (const [a] of ATRIB) despues[a] = p[a] || 0;
  return { parte: partes.join(" "), cumple, aviso, antes, despues, trabajo: k };
}

// =====================================================================
//  LO QUE HA PASADO ESTA SEMANA
//  Entre elegir y la semana siguiente hace falta un momento. Si no, le
//  das a entrenar, se recarga la pantalla y parece que no ha pasado nada.
// =====================================================================
function pintaSemanaHecha(p, car, r) {
  const T = TRABAJOS[r.trabajo] || { et: "La semana" };
  const dForma = r.despues.forma - r.antes.forma;
  const subidos = ATRIB.filter(([a]) => r.despues[a] > r.antes[a]);
  const bajados = ATRIB.filter(([a]) => r.despues[a] < r.antes[a]);
  const roto = r.despues.cuerpo === "lesionado" && r.antes.cuerpo !== "lesionado";

  let h = '<div class="mg-sem" id="mgSem">' +
    '<div class="k">Semana ' + ((car.semana || 2) - 1) + '</div>' +
    '<div class="ti">' + esc(T.et) + '</div>' +
    '<p>' + esc(r.parte) + '</p>';

  // lo que ha subido, en grande: es la recompensa de la semana
  if (subidos.length) {
    h += '<div class="mg-subida">' + subidos.map(([a, et]) =>
      '<div class="s"><span>' + esc(et) + '</span>' +
      '<b data-de="' + r.antes[a] + '" data-a="' + r.despues[a] + '">' + r.antes[a] + '</b>' +
      '<i>+' + (r.despues[a] - r.antes[a]) + '</i></div>').join("") + '</div>';
  }
  if (bajados.length) {
    h += '<div class="mg-subida mala">' + bajados.map(([a, et]) =>
      '<div class="s"><span>' + esc(et) + '</span>' +
      '<b data-de="' + r.antes[a] + '" data-a="' + r.despues[a] + '">' + r.antes[a] + '</b>' +
      '<i>' + (r.despues[a] - r.antes[a]) + '</i></div>').join("") + '</div>';
  }

  // El avance hacia el punto siguiente. Esto es lo que faltaba: en las
  // semanas que no sube nada, antes no se veía absolutamente nada.
  const tr = S.trabajado;
  if (tr && !subidos.length) {
    const nom = (ATRIB.find(x => x[0] === tr.at) || [, tr.at])[1];
    const p0 = Math.min(100, Math.round(100 * tr.de / tr.tope));
    const p1 = Math.min(100, Math.round(100 * tr.a / tr.tope));
    // Se enseñan los puntos de preparación de verdad, no el porcentaje:
    // el tope que uso aquí para pintar la barra no tiene por qué ser
    // exactamente el que usa el servidor, y mentir con un "+100" es peor
    // que no decir nada.
    h += '<div class="mg-punto prep"><div class="t"><span>' + esc(nom) + ' · hacia el punto siguiente</span>' +
      '<b id="mgPrN">' + p0 + '%</b><i class="si">+' + Math.max(0, tr.a - tr.de) + ' prep</i></div>' +
      '<div class="ba"><u id="mgPrB" style="width:' + p0 + '%" data-a="' + p1 + '"></u></div></div>';
  }

  // la puesta a punto, con la barra moviéndose de donde estaba a donde está
  h += '<div class="mg-punto"><div class="t"><span>Puesta a punto</span>' +
    '<b id="mgPt">' + r.antes.forma + '</b>' +
    (dForma ? '<i class="' + (dForma > 0 ? "si" : "no") + '">' +
      (dForma > 0 ? "+" : "") + dForma + '</i>' : '') + '</div>' +
    '<div class="ba"><u id="mgPtB" style="width:' + r.antes.forma + '%"></u></div></div>';

  if (roto) h += '<div class="mg-aviso" style="margin-top:10px">Se ha roto. ' +
    car.semanas_baja + ' semanas fuera.</div>';
  if (r.despues.camp > 0 && r.despues.camp < r.antes.camp) {
    h += '<div class="mg-cuenta">' + r.despues.camp +
      (r.despues.camp === 1 ? ' semana para la pelea' : ' semanas para la pelea') + '</div>';
  }
  return h + '<button class="mg-gordo" id="mgSigue">Siguiente semana</button></div>';
}

// Los números se mueven solos: ver el 54 convertirse en 55 es la mitad
// de la gracia de haber entrenado.
function animaSemana(r) {
  document.querySelectorAll("#mgSem .mg-subida b").forEach(b => {
    const de = Number(b.dataset.de), a = Number(b.dataset.a);
    const t0 = performance.now(), dur = 700;
    const paso = t => {
      const k = Math.min(1, (t - t0) / dur);
      b.textContent = Math.round(de + (a - de) * (1 - Math.pow(1 - k, 3)));
      if (k < 1) requestAnimationFrame(paso); else b.classList.add("ya");
    };
    requestAnimationFrame(paso);
  });
  // la barra de preparación sube sola, igual que la de puesta a punto
  const prB = document.getElementById("mgPrB"), prN = document.getElementById("mgPrN");
  if (prB && prN) {
    const de = parseFloat(prB.style.width) || 0, a = Number(prB.dataset.a) || 0;
    const t0 = performance.now(), dur = 800;
    const paso = t => {
      const k = Math.min(1, (t - t0) / dur);
      const v = de + (a - de) * (1 - Math.pow(1 - k, 3));
      prB.style.width = v + "%"; prN.textContent = Math.round(v) + "%";
      if (k < 1) requestAnimationFrame(paso);
    };
    setTimeout(() => requestAnimationFrame(paso), 200);
  }

  const pt = document.getElementById("mgPt"), ba = document.getElementById("mgPtB");
  if (pt && ba && r) {
    const de = r.antes.forma, a = r.despues.forma;
    const t0 = performance.now(), dur = 750;
    const paso = t => {
      const k = Math.min(1, (t - t0) / dur);
      const v = de + (a - de) * (1 - Math.pow(1 - k, 3));
      pt.textContent = Math.round(v);
      ba.style.width = Math.max(0, v) + "%";
      if (k < 1) requestAnimationFrame(paso);
    };
    setTimeout(() => requestAnimationFrame(paso), 260);
  }
}


// =====================================================================
//  LA PANTALLA DEL CAMPAMENTO
//  Lo que te queda, cómo llegas, y qué haces esta semana.
// =====================================================================
function pintaCamp(p, car, firmada) {
  const forma = car.forma == null ? 100 : car.forma;
  const E = ESTADOS[car.cuerpo] || ESTADOS.entero;
  const lesion = car.cuerpo === "lesionado";
  const camp = car.camp || 0;

  let h = '<div class="mg-tj mg-ent" style="--cu:' +
    (lesion ? "var(--red,#e8705f)" : camp ? "var(--acc)" : "var(--tx3)") + '">' +
    '<div class="cab"><div class="k">' +
      (lesion ? "Fuera de combate" : camp ? "Campamento"
      : (firmada && firmada.rival ? "Llegó el día" : "Entre peleas")) + '</div>' +
    '<div class="ti">' + (lesion
      ? car.semanas_baja + (car.semanas_baja === 1 ? " semana fuera" : " semanas fuera")
      : camp
        ? camp + (camp === 1 ? " semana para la pelea" : " semanas para la pelea")
        : (firmada && firmada.rival ? "Es esta semana" : "Sin fecha")) + '</div>' +
    (firmada && firmada.rival
      ? '<div class="sub">' + esc(firmada.rival.nombre) + '</div>' : '') +
    '</div><div class="barra"></div><div class="cuerpo">';

  // cómo llega
  h += '<div class="mg-cifras" style="margin-bottom:11px">' +
    caja(forma, "puesta a punto", forma >= 70 ? "si" : forma >= 40 ? "amb" : "no") +
    caja(E.et, "cómo está", E.cls) + '</div>';
  h += '<div class="mgr-nota" style="margin:-4px 0 4px">' + esc(E.d) + '</div>';

  if (lesion) {
    h += '<p style="margin-top:10px">No puede entrenar ni pelear. Cada semana que pasa le queda ' +
      'una menos, pero el calendario no espera a nadie.</p>' +
      '<button class="mg-gordo" data-sem="descanso">Pasar la semana</button></div></div>';
    return h;
  }

  // Llegó el día. Esto es lo que el campamento estaba esperando.
  if (camp === 0 && firmada && firmada.rival) {
    h += '<p style="margin:12px 0 4px">Se acabó el campamento. ' +
      esc(firmada.rival.nombre) + ' te espera el sábado.</p>' +
      '<button class="mg-gordo brilla" data-sem="pelear">Ir al pesaje</button>' +
      '</div></div>';
    return h;
  }

  h += '<div class="mgr-rd" style="text-align:left;margin:14px 0 2px 2px">ESTA SEMANA</div>';
  for (const [k, T] of Object.entries(TRABAJOS)) {
    if (k === "estudiar" && !firmada) continue;
    const ef = T.cuesta > 0 ? { energia: -T.cuesta } : T.cuesta < 0 ? { energia: -T.cuesta } : {};
    const sube = T.campos.length
      ? T.campos.slice().sort((a, b) => (p[a] || 50) - (p[b] || 50))[0] : null;
    h += '<button class="mg-opc" data-sem="' + k + '"><b>' + T.et + '</b>' +
      '<span class="d">' + esc(T.d) +
      (sube ? ' Le tocaría ' + (ATRIB_NOM[sube] || sube) + '.' : '') + '</span>' +
      '<span class="mg-cromos">' +
      (T.cuesta > 0 ? '<span class="mg-cro no">-' + T.cuesta + ' <i>a punto</i></span>' : '') +
      (T.cuesta < 0 ? '<span class="mg-cro si">+' + (-T.cuesta) + ' <i>a punto</i></span>' : '') +
      (k === "sparring" ? '<span class="mg-cro no">más riesgo</span>' : '') +
      '</span>' +
      (k === "sparring" && forma < 45
        ? '<span class="mg-aviso">Como estás, el sparring te parte.</span>'
        : (T.cuesta > 0 && forma - T.cuesta < 30
          ? '<span class="mg-aviso">Te deja por debajo de 30. Ahí es donde te rompes.</span>' : '')) +
      '</button>';
  }
  return h + '</div></div>';
}



function cableaCamp(p, car, gim) {
  document.querySelectorAll("[data-sem]").forEach(b => b.onclick = async () => {
    document.querySelectorAll("[data-sem]").forEach(x => x.disabled = true);
    const k = b.dataset.sem;

    // el sábado: al pesaje y a pelear
    if (k === "pelear") {
      const { data: of } = await sb.from("mgr_ofertas")
        .select("*").eq("id", car.firmada).maybeSingle();
      if (of && of.rival) return pantallaSemana(of, car, p);
      S.aviso = "No encuentro la pelea firmada.";
      document.querySelectorAll("[data-sem]").forEach(x => x.disabled = false);
      return pinta();
    }

    // estudiar al rival sube el informe de la pelea firmada
    if (k === "estudiar" && car.firmada) {
      const { data: o } = await sb.from("mgr_ofertas").select("estudio").eq("id", car.firmada).maybeSingle();
      if (o) await sb.from("mgr_ofertas")
        .update({ estudio: Math.min(3, (o.estudio || 0) + 1) }).eq("id", car.firmada);
    }

    let r;
    try { r = await pasaSemana(p, car, gim, k); }
    catch (e) { S.aviso = "No se pudo pasar la semana: " + (e && e.message || e);
                document.querySelectorAll("[data-sem]").forEach(x => x.disabled = false);
                pinta(); return; }

    if (r.aviso) S.aviso = r.aviso;
    S.cumple = r.cumple;
    try { await quizaSuceso(car, p); } catch (e) {}
    await cargar();

    // El momento entre lo que has decidido y la semana siguiente: aquí se
    // ve subir el número. Sin esto parecía que no pasaba nada.
    S.hecho = r;
    pinta();
    return;

    // La semana antes de pelear te ponen el micro delante
    if (car.camp === 1 && car.firmada && !car.prensa_hecha && car.cuerpo !== "lesionado") {
      await sb.from("mgr_carreras").update({ prensa_hecha: true }).eq("id", car.id);
      car.prensa_hecha = true;
      const { data: of } = await sb.from("mgr_ofertas")
        .select("*").eq("id", car.firmada).maybeSingle();
      if (of && of.rival) { await pantallaPrensa(of, car, p); return; }
    }
    pinta();
  });
}


// =====================================================================
//  ¡ES OFICIAL!
//  No da ni un punto. Es la que te acuerdas.
// =====================================================================
async function pantallaFirma(o, car, p) {
  const c = contenedor();
  c.innerHTML = cabecera("Firmado") +
    '<div class="mg-firma" id="mgFir">' +
    '<div class="mg-rayos"></div>' +
    '<div class="esc">' + esc(iniciales(p.nombre)) + '</div>' +
    '<div class="of">¡Es oficial!</div>' +
    '<div class="q">' + esc(ESCALERA[car.escalon][0]) + ' · <b style="color:var(--tx)">' +
      diceBolsa(o.bolsa) + '</b> · ocho semanas</div>' +
    '<div class="rub">' + esc(p.nombre) + '</div>' +
    '</div>' +
    '<div class="mg-tj" style="--cu:var(--acc);margin-top:12px"><div class="cuerpo">' +
    '<p>Te toca <b>' + esc(o.rival.nombre) + '</b>, ' + esc(o.rival.record || "") +
    '. Tienes ocho semanas para llegar como tengas que llegar.</p></div></div>' +
    '<button class="mg-gordo brilla" id="mgAlCamp">Empezar el campamento</button>';
  cableaSalir();
  $("#mgAlCamp").onclick = async () => { S.tab = "semana"; await cargar(); pinta(); };
}

function confetea(id) {
  const f = document.getElementById(id); if (!f) return;
  const col = ["#6698E0", "#4FC98A", "#E3A857", "#EDEFF3"];
  for (let i = 0; i < 34; i++) {
    const d = document.createElement("i");
    d.className = "mg-conf";
    d.style.left = Math.random() * 100 + "%";
    d.style.background = col[i % 4];
    d.style.animationDelay = (Math.random() * 0.5) + "s";
    f.appendChild(d);
    setTimeout(() => d.remove(), 3200);
  }
}


// =====================================================================
//  LA RUEDA DE PRENSA
//  Antes de pelear te ponen un micro delante. Lo que digas mueve el
//  caché, al promotor y a la gente, y el rival viene a por ti o no.
// =====================================================================
const PREGUNTAS = [
  { p: "Dicen que te han dado esta pelea muy pronto. ¿Estás listo?",
    o: [
      { k: "humilde", et: "“Me lo he ganado peleando”", cache: 2, prom: 3, pub: 2, pica: 0 },
      { k: "chulo",   et: "“Pronto para él, no para mí”", cache: 7, prom: 0, pub: 5, pica: 2 },
      { k: "frio",    et: "“El sábado se verá”",          cache: 1, prom: 2, pub: 0, pica: 0 },
    ] },
  { p: "Tu rival ha dicho que no eres rival para él.",
    o: [
      { k: "humilde", et: "“Tiene derecho a opinar”",     cache: 1, prom: 2, pub: 1, pica: 0 },
      { k: "chulo",   et: "“Que lo repita el sábado”",     cache: 8, prom: 1, pub: 6, pica: 3 },
      { k: "frio",    et: "“No he escuchado nada”",        cache: 2, prom: 1, pub: 1, pica: 0 },
    ] },
  { p: "¿Cómo acaba esto?",
    o: [
      { k: "humilde", et: "“Como tenga que acabar”",       cache: 1, prom: 2, pub: 0, pica: 0 },
      { k: "chulo",   et: "“Primer asalto, y lo sabe”",     cache: 9, prom: 0, pub: 7, pica: 3 },
      { k: "frio",    et: "“Ganando, que es lo que importa”", cache: 3, prom: 2, pub: 2, pica: 1 },
    ] },
  { p: "Hay gente que dice que este cartel no lo ve nadie.",
    o: [
      { k: "humilde", et: "“Que vengan y lo juzguen”",     cache: 2, prom: 4, pub: 2, pica: 0 },
      { k: "chulo",   et: "“Lo van a ver por mí”",          cache: 8, prom: -2, pub: 6, pica: 1 },
      { k: "frio",    et: "“Yo a lo mío”",                  cache: 1, prom: 1, pub: 0, pica: 0 },
    ] },
  { p: "¿Qué le dirías a los que todavía no te conocen?",
    o: [
      { k: "humilde", et: "“Que me vean pelear”",          cache: 3, prom: 3, pub: 3, pica: 0 },
      { k: "chulo",   et: "“Que se aprendan el nombre ya”", cache: 7, prom: 1, pub: 6, pica: 1 },
      { k: "frio",    et: "“Me da igual”",                  cache: 0, prom: 0, pub: -1, pica: 1 },
    ] },
];

// Si llevas asesor de prensa, te sopla cuál es la buena.
async function pantallaPrensa(o, car, p) {
  const c = contenedor();
  const soplo = car.prensa === "asesor";
  const q = PREGUNTAS[Math.floor(Math.random() * PREGUNTAS.length)];
  const mejor = q.o.slice().sort((a, b) =>
    (b.cache + b.prom * 2 + b.pub) - (a.cache + a.prom * 2 + a.pub))[0];

  c.innerHTML = cabecera("Rueda de prensa") +
    '<div class="mg-tj mg-ent" style="--cu:var(--acc)">' +
    '<div class="cab"><div class="k">' + añoDe(car) + ' · cara a cara</div>' +
    '<div class="ti">Te ponen el micro</div>' +
    '<div class="sub">' + esc(o.rival.nombre) + ' está sentado al lado</div></div>' +
    '<div class="barra"></div><div class="cuerpo">' +
    '<div class="fondo">“”</div><p>' + esc(q.p) + '</p>' +
    (soplo ? '<div class="mg-aviso" style="background:rgba(79,201,138,.14);' +
      'border-color:rgba(79,201,138,.3);color:#6ddba4">Tu asesor te ha dicho qué contestar.</div>' : '') +
    '</div></div>' +
    '<div class="mg-dos col" style="margin-top:4px">' + q.o.map(x =>
      '<button data-pr="' + x.k + '"><b>' + esc(x.et) + '</b>' +
      // tampoco aquí: contestas lo que dirías, no lo que puntúa más
      (soplo && x.k === mejor.k
        ? '<span style="color:#6ddba4">Tu asesor te hace un gesto: esta.</span>' : '') +
      '</button>').join("") + '</div>';
  cableaSalir();

  document.querySelectorAll("[data-pr]").forEach(b => b.onclick = async () => {
    document.querySelectorAll("[data-pr]").forEach(x => x.disabled = true);
    const x = q.o.find(y => y.k === b.dataset.pr);
    const cam = {
      cache: Math.max(0, (car.cache || 0) + x.cache),
      rel_promotor: Math.max(0, Math.min(100, (car.rel_promotor || 50) + x.prom)),
      rel_publico: Math.max(0, Math.min(100, (car.rel_publico || 50) + x.pub)),
      prensa: null,
    };
    // Picarlo tiene precio: viene a por ti, y eso se nota en el cage.
    if (x.pica > 0) cam.pica = x.pica;
    await sb.from("mgr_carreras").update(cam).eq("id", car.id);
    Object.assign(car, cam);
    S.aviso = x.pica >= 3
      ? "Se ha levantado de la silla. El sábado viene a matarte."
      : x.cache >= 7 ? "Mañana sales en todas partes."
      : "Rueda de prensa tranquila. Al promotor le ha gustado.";
    S.tab = "semana"; await cargar(); pinta();
  });
}


// Retirar al peleador y volver a la pantalla de creación. Dos toques,
// porque borrar una carrera por error no tendría ninguna gracia.
function cableaDejar(p, car) {
  const b = document.getElementById("mgDejar");
  if (!b) return;
  b.onclick = () => {
    const ok = document.getElementById("mgDejarOk");
    if (b.dataset.seguro !== "1") {
      b.dataset.seguro = "1";
      b.textContent = "Sí, retirarlo y empezar otro";
      b.classList.add("mal");
      if (ok) ok.innerHTML = '<div class="mgr-nota" style="color:var(--red,#e8705f);margin-top:8px">' +
        'Esto no se deshace: pierdes el récord de ' + esc(p.nombre) + '. Toca otra vez para confirmar.</div>';
      return;
    }
    b.disabled = true;
    (async () => {
      // No se borra: se marca como retirado, así su historia sigue ahí.
      await sb.from("mgr_carreras")
        .update({ retirado: true, motivo_retiro: "decision" }).eq("id", car.id);
      // Preferimos marcarlo como retirado, que así su historia se queda.
      // Si la base de datos no acepta ese estado, se borra y listo: lo que
      // importa es que puedas empezar otra vez.
      let r = await sb.from("mgr_peleadores")
        .update({ estado: "retirado" }).eq("id", p.id);
      if (r && r.error) {
        r = await sb.from("mgr_peleadores").delete().eq("id", p.id);
      }
      if (r && r.error) {
        S.aviso = "No se pudo retirar: " + r.error.message;
        b.disabled = false;
        b.dataset.seguro = ""; b.textContent = "Retirar a " + apellidoDe(p.nombre);
        b.classList.remove("mal");
        return pinta();
      }
      S.peleador = null; S.nuevo = null; S.tab = "semana";
      S.kosTotal = null; S.peleasTotal = null; S.ganadasTotal = null;
      S.aviso = "Se retiró. Te toca empezar otra vez.";
      await cargar(); pinta();
    })();
  };
}


// Contestar al suceso desde el inicio. Lo que ha salido se cuenta
// DESPUÉS, en palabras: así eliges por lo que dice, no por el número.
function cableaSucesoAqui(p, car) {
  document.querySelectorAll("[data-suc]").forEach(b => b.onclick = async () => {
    const fila = S.suceso; if (!fila) return;
    const S_ = sucesoPor(fila.clave); if (!S_) return;
    document.querySelectorAll("[data-suc]").forEach(x => x.disabled = true);
    const i = Number(b.dataset.suc);
    const dicho = await aplicaEfecto(S_.ops[i].ef || {}, car, p);
    await sb.from("mgr_sucesos")
      .update({ estado: "resuelto", elegida: i }).eq("id", fila.id);
    await escribe(car.id,
      S_.de === "entrenador" ? entrenadorDe(p)
        : S_.de === "promotor" ? promotorDe(car).n
        : S_.de === "marca" ? "Una marca" : "Tu semana",
      S_.de === "nadie" ? "sistema" : S_.de,
      S_.t, S_.ops[i].et + ". " + dicho);
    S.suceso = null;
    S.aviso = dicho || "Hecho.";
    await cargar();
    pinta();
  });
}

// =====================================================================
//  LA RETIRADA
//  Lo que queda cuando se acaba. No es una pantalla de Game Over: es el
//  resumen de una vida, y lo que le dejas al siguiente.
// =====================================================================
async function pantallaRetiro(p, car, gim, motivo) {
  const c = contenedor();
  const { data: todas } = await sb.from("mgr_peleas").select("*").eq("carrera_id", car.id);
  const peleas = ordenaPeleas(todas || []);
  const v = peleas.filter(x => x.gane).length, d = peleas.length - v;
  const kos = peleas.filter(x => x.gane && x.metodo !== "Decision").length;
  const L = legadoDe(car);
  const ganado = peleas.reduce((a, x) => a + (x.bolsa || 0), 0);

  // lo que se queda el gimnasio para el siguiente
  const hereda = [];
  if ((gim.nivel_equipo || 0) > 0) hereda.push("el equipo nivel " + gim.nivel_equipo);
  if ((gim.nivel_gimnasio || 0) > 0) hereda.push("el gimnasio nivel " + gim.nivel_gimnasio);
  if ((gim.nivel_instalaciones || 0) > 0) hereda.push("las instalaciones nivel " + gim.nivel_instalaciones);
  if ((gim.dinero || 0) > 0) hereda.push((gim.dinero | 0) + " € en caja");

  c.innerHTML = cabecera("Se acabó") +
    '<div class="mg-tj mg-ent" style="--cu:var(--amb,#e3a857)">' +
    '<div class="cab"><div class="k">' + añoDe(car) + ' · ' + edadDe(p, car) + ' años</div>' +
    '<div class="ti">' + esc(motivo.t) + '</div>' +
    '<div class="sub">' + esc(p.nombre) + ' se retira</div></div>' +
    '<div class="barra"></div><div class="cuerpo">' +
    '<div class="fondo">FIN</div>' +
    '<p>' + esc(motivo.x) + '</p>' +
    '<div class="mg-cifras">' +
      caja(peleas.length, "peleas", "") + caja(v, "ganadas", "si") +
      caja(kos, "por KO", kos ? "si" : "") + caja(d, "perdidas", d ? "no" : "") + '</div>' +
    '<div class="mg-cifras">' +
      caja(ESCALERA[car.escalon][0], "llegó a", "azul") +
      caja(L.et, "para la gente", "si") +
      caja((ganado | 0) + " €", "ganó en total", "amb") + '</div>' +
    (car.sobre === "pillado"
      ? '<div class="mg-aviso" style="margin-top:10px">Su récord lleva un asterisco. Eso no se borra.</div>'
      : '') +
    '</div></div>' +
    (hereda.length
      ? '<div class="mg-tj mg-ent" style="--cu:var(--grn,#4fc98a);animation-delay:.1s">' +
        '<div class="cab"><div class="k">Lo que deja</div>' +
        '<div class="ti">El siguiente no empieza de cero</div></div>' +
        '<div class="barra"></div><div class="cuerpo"><p>Se queda ' + esc(hereda.join(", ")) +
        '. El que venga detrás entrena donde él entrenó.</p></div></div>'
      : '') +
    (peleas.length
      ? '<div class="mgr-rd" style="text-align:left;margin:16px 0 8px 2px">SU CARRERA, AÑO POR AÑO</div>' +
        pintaTrayectoria(peleas, p)
      : '') +
    '<button class="mg-gordo brilla" id="mgNuevo" style="margin-top:18px">Empezar con otro peleador</button>';

  cableaSalir();
  $("#mgNuevo").onclick = async () => {
    await sb.from("mgr_carreras").update({ retirado: true, motivo_retiro: motivo.k }).eq("id", car.id);
    S.nuevo = null; S.vista = null;
    await cargar(); pinta();
  };
}

// La carrera como una tabla de años. Es lo que hace que una carrera
// larga se sienta larga.
function pintaTrayectoria(peleas, p) {
  const años = {};
  for (const x of peleas) {
    const a = AÑO_CERO + Math.floor((Math.max(1, x.semana || 1) - 1) / SEMANAS_AÑO);
    (años[a] = años[a] || { v: 0, d: 0, ko: 0, edad: x.edad }).edad = x.edad || años[a].edad;
    if (x.gane) { años[a].v++; if (x.metodo !== "Decision") años[a].ko++; } else años[a].d++;
  }
  const claves = Object.keys(años).sort();
  if (!claves.length) return "";
  return '<div class="mgr-hist">' + claves.map(a => {
    const y = años[a];
    return '<div class="f' + (y.d > y.v ? " perdida" : "") + '">' +
      '<span class="r">' + (y.edad || "—") + '</span>' +
      '<span class="n">' + a + '</span>' +
      '<span class="c">' + y.v + '-' + y.d + (y.ko ? " · " + y.ko + " KO" : "") + '</span></div>';
  }).join("") + '</div>';
}

// Al cumplir años, si el cuerpo ha dicho algo, se dice en voz alta.
function pintaCumple(cumple, p) {
  if (!cumple) return "";
  if (!cumple.baja) {
    return '<div class="mg-tj mg-ent" style="--cu:var(--acc)">' +
      '<div class="cab"><div class="k">Un año más</div>' +
      '<div class="ti">' + cumple.edad + ' años</div></div><div class="barra"></div>' +
      '<div class="cuerpo"><p>Todavía ni lo nota.</p></div></div>';
  }
  const lista = Object.entries(cumple.baja).map(([k, v]) =>
    '<span class="mg-cro no">' + (v - (cumple.antes[k] || v)) + ' <i>' +
    (ATRIB_NOM[k] || k) + '</i></span>').join("");
  return '<div class="mg-tj mg-ent" style="--cu:var(--red,#e8705f)">' +
    '<div class="cab"><div class="k">Un año más</div>' +
    '<div class="ti">' + cumple.edad + ' años</div>' +
    '<div class="sub">El cuerpo pasa factura</div></div><div class="barra"></div>' +
    '<div class="cuerpo"><p>Este año se le ha ido algo, y no vuelve. ' +
    'La técnica aguanta; lo que corre, no.</p>' +
    '<span class="mg-cromos">' + lista + '</span></div></div>';
}

// =====================================================================
//  QUIÉN ES
//  De dónde viene, cuánto mide y cuánto alcanza. La nacionalidad NO toca
//  los atributos: es quién es, no lo que vale. Lo que sí pesa en el cage
//  es el alcance: el largo pelea de lejos, el corto entra por debajo.
// =====================================================================
const PAISES = [
  "España", "Argentina", "Brasil", "México", "Colombia", "Chile", "Perú",
  "Venezuela", "Uruguay", "Portugal", "Francia", "Italia", "Marruecos",
  "Rusia", "Daguestán", "Georgia", "Polonia", "Irlanda", "Inglaterra",
  "Estados Unidos", "Nigeria", "Camerún", "Japón", "Corea del Sur",
  "Tailandia", "Kazajistán", "Suecia", "Rumanía", "Cuba", "Ecuador",
];

// Altura típica de cada categoría, en cm. Te deja moverte alrededor.
const ALTURA_BASE = { Mosca: 166, Pluma: 172, Ligero: 177, Wélter: 182, Medio: 186, Pesado: 191 };

const BRAZOS = [
  ["cortos", -6, "Compacto, de brazos recogidos."],
  ["normales", 0, "Proporcionado, sin nada que destaque."],
  ["largos", 7, "Desgarbado, con los brazos muy largos para su talla."],
];

// Las medidas se dicen porque son parte de quién es cada uno, no porque
// cambien nada. La altura es del peleador, como su nombre o su país: no
// le suma ni le resta, igual que la nacionalidad.
function diceAlcance(p, rival) {
  const mi = p.altura || p.alcance;
  const su = rival && (rival.altura || rival.alcance);
  if (!mi || !su) return "";
  return "Tú " + mi + " cm. Él " + su + " cm.";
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
        : 'Puedes verlas antes del pesaje. No te cuesta puesta a punto.') +
      '</div>';
  }
  return h;
}

// Los días de esta semana que todavía no has gastado en nada.
// Ya no hay presupuesto de días: el campamento se mide en semanas y la
// semana de la pelea es toda para la pelea. Ver cintas aquí es gratis.
function diasLibres(car) { return 7; }

// ---- el regateo: una vez por pelea, y puede salir mal
const chanceRegateo = car =>
  Math.max(0.12, Math.min(0.85, 0.22 + (car.rel_promotor || 50) / 200 + (car.cache || 0) / 1800));

function pintaRegateo(o, car) {
  let h = '<div class="mgr-rd" style="text-align:left;margin:16px 0 8px 2px">LA BOLSA</div>';
  h += '<div class="box"><div class="mgr-at"><div class="l"><b>' + diceBolsa(o.bolsa) +
    '</b><span>' + ((o.bolsa || 0) <= 1
      ? 'en amateur no se cobra: esto es por el récord'
      : 'es lo que te ofrecen') + '</span></div></div>';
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
      '<span>' + esc(C.d) + '</span>' +
      cromos({ cache: C.cache, rel_promotor: C.rel, rival: C.rival }) + '</button>';
  }
  return h + '</div>';
}

function pantallaSemana(o, car, p) {
  const c = contenedor();
  o._car = car;            // para contar los días que te quedan
  c.innerHTML = cabecera("La semana de la pelea") +
    '<div class="mgr-nota" style="margin:0 0 14px">Es la semana de la pelea. ' +
    'Nada de lo de aquí te baja la puesta a punto: lo que la baja es el sábado.</div>' +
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
    const quien = promotorDe(car).n;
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
  const pesoNat = Number(p.peso_natural) || Number(p.peso) || lim;
  const maxCorte = Math.max(0, Math.round(pesoNat - lim));
  let kg = Math.min(maxCorte, 2);

  const pinta2 = () => {
    const tras = aplicarCorte(paraPelear(p, car), kg, true);
    const riesgo = Math.round(100 * riesgoPesaje(p, kg));
    let aviso = "";
    if (riesgo >= 20) aviso = '<div class="err" style="margin-top:10px">Riesgo alto de no dar el peso. Si fallas, pierdes un tercio de la bolsa y entras hecho polvo.</div>';
    else if (riesgo >= 8) aviso = '<div class="mgr-nota" style="color:var(--amb,#f59e0b)">Hay riesgo de no dar el peso.</div>';
    $("#mgCorteBox").innerHTML =
      '<div class="mgr-at"><div class="l"><b>Bajas</b><span>de ' + pesoNat + ' kg</span>' +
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
    '<span>' + esc(P.d) + '</span>' + cromos({ at: P.m }) + '</button>').join("");

  c.innerHTML = cabecera("El pesaje") +
    '<div class="box" style="margin-bottom:12px">' + fichaRival(oferta.rival) + '</div>' +
    (diceAlcance(p, oferta.rival)
      ? '<div class="mgr-nota" style="margin:-6px 0 12px">' + esc(diceAlcance(p, oferta.rival)) + '</div>'
      : '') +
    '<div class="mgr-rd" style="text-align:left;margin:0 0 8px 2px">EL PLAN</div>' +
    '<div class="box" style="margin-bottom:12px">' +
    '<div class="cu2">' + (sabeFlojo
      ? 'Lo has estudiado. Sabes por dónde se rompe.'
      : 'No lo has visto pelear lo suficiente. Elige a ciegas.') + '</div>' +
    opciones + '</div>' +
    '<div class="box"><div id="mgCorteBox"></div>' +
    '<button class="btn" id="mgPelear" style="margin-top:14px">Al cage' +
    rayo(CUESTA_PELEAR, true) + '</button>' +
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
  // Si lo picaste en la rueda de prensa, viene a por ti: pega más y
  // se guarda menos. Las dos cosas, que para eso lo picaste.
  const pica = car.pica || 0;
  if (pica > 0) {
    suyo.pegada = Math.min(99, (suyo.pegada || 50) + pica * 3);
    suyo.estilo = Math.max(0, Math.min(1, (suyo.estilo == null ? 0.5 : suyo.estilo) + pica * 0.07));
    suyo.menton = Math.max(20, (suyo.menton || 50) - pica * 2);
  }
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
    const soyA0 = ladoYo(F);
    const yo0 = soyA0 ? m.a : m.b, el0 = soyA0 ? m.b : m.a;
    $("#mgRd").textContent = "AHORA DECIDES TÚ";
    $("#mgRd").classList.add("alerta");

    // El chivato: lo que le ves al rival justo antes de elegir. Es lo que
    // hace que la decisión sea tuya y no una moneda al aire.
    const gastado = el0.stam <= 45, roto = el0.dano / el0.umbral() >= 0.52;
    const chiv = mo.tipo === "entrada"
      ? (gastado ? { cls: "baja", t: "Entra sin piernas. Llega muerto." }
                 : { cls: "alta", t: "Entra con todo. Viene lanzado." })
      : mo.tipo === "tocado"
        ? (gastado ? { cls: "baja", t: "Ha bajado las manos y no se tiene." }
                   : { cls: "alta", t: "Tocado, pero todavía se cubre." })
        : (roto ? { cls: "baja", t: "Aprieta, pero le queda poco." }
                : { cls: "alta", t: "La tiene bien puesta. Esto va en serio." });

    // La jaula: tú abajo, él arriba, y la decisión delante. Es el momento
    // que se juega, no un texto que se lee.
    caja.innerHTML =
      '<div class="mg-jaula" id="mgJau">' +
        '<div class="mg-flash" id="mgFlash"></div>' +
        '<div class="mg-el" id="mgEl">' + esc(iniciales(el0.p.nombre)) + '</div>' +
        '<div class="mg-yo" id="mgYo">' + esc(iniciales(yo0.p.nombre)) + '</div>' +
        '<div class="mg-guardia ' + chiv.cls + '">' + esc(chiv.t) + '</div>' +
      '</div>' +
      '<div class="mgr-rd" style="text-align:left;margin:2px 0 7px 2px">' +
        esc(mo.titulo.toUpperCase()) + '</div>' +
      '<div class="mg-dos' + (mo.opciones.length > 2 ? " col" : "") + '">' + mo.opciones.map(o =>
        '<button data-mom="' + o.k + '"><b>' + esc(o.et) + '</b>' +
        '<span>' + esc(o.dice) + '</span></button>').join("") + '</div>';

    caja.querySelectorAll("[data-mom]").forEach(b => b.onclick = () => {
      caja.querySelectorAll("[data-mom]").forEach(x => x.disabled = true);
      const danoAntes = el0.dano;
      const r = m.pasoConRespuesta(b.dataset.mom);
      const pego = el0.dano - danoAntes;       // ¿le hice daño de verdad?
      const cayo = !!(r && r.fin);

      // el golpe se ve: lanzas, flash, él retrocede o cae
      const jau = $("#mgJau"), yo = $("#mgYo"), el = $("#mgEl"), fl = $("#mgFlash");
      if (yo) yo.classList.add("lanza");
      if (pego >= 1) {
        if (fl) { fl.style.background = cayo
          ? "radial-gradient(circle at 50% 30%,rgba(232,112,95,.75),transparent 70%)"
          : "radial-gradient(circle at 50% 30%,rgba(255,255,255,.5),transparent 70%)";
          fl.classList.add("on"); }
        if (jau) jau.classList.add("sacude");
        if (el) el.classList.add(cayo ? "caido" : "tocado");
        if (jau) {
          const f = document.createElement("div");
          f.className = "mg-flota"; f.textContent = "+" + Math.round(pego);
          jau.appendChild(f); setTimeout(() => f.remove(), 1100);
          const a = document.createElement("div");
          a.className = "mg-aro"; jau.appendChild(a);
          setTimeout(() => a.remove(), 700);
        }
      }

      // y después de verlo, la pelea sigue
      setTimeout(() => {
        if (!$("#mgDecide")) return;
        caja.innerHTML = "";
        $("#mgRd").classList.remove("alerta");
        $("#mgRd").textContent = "ASALTO " + m.asalto;
        vuelca(F);
        if (cayo) return acaba(F);
        if (r && r.finAsalto) {
          if (m.fin) return acaba(F);
          F.resumen = r.finAsalto; F.fase = "esquina"; return pintaDecide(F);
        }
        F.fase = "asalto";
        S.timer = setTimeout(() => corre(F), RITMO);
      }, pego >= 1 ? 1150 : 480);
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
  const porKO = gane && m.fin.metodo !== "Decision";
  c.innerHTML = '<div class="mgr-hero mgr-ver" id="mgVer">' +
    (gane ? '<div class="mg-rayos"></div>' : '') +
    '<h2 class="' + (gana ? (gane ? "g" : "l") : "") + '">' +
    (gana ? (gane ? "VICTORIA" : "DERROTA") : "EMPATE") + '</h2>' +
    '<p>' + m.fin.metodo + ' · asalto ' + m.fin.asalto + '</p>' +
    (porKO ? '<div class="mg-sello">por la vía rápida</div>' : '') +
    '<div class="eur" id="mgPago">—</div>' +
    '<div class="mgr-nota" id="mgSube"></div></div>' +
    '<button class="mg-gordo' + (gane ? ' brilla' : '') + '" id="mgFin">Seguir</button>';
  cableaSalir();
  // La fiesta es aquí. Ganar por KO echa el doble.
  if (gane) { confetea("mgVer"); if (porKO) setTimeout(() => confetea("mgVer"), 420); }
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
    const pr = (PROMOTORES[car.escalon + 1] || promotorDe({escalon: car.escalon + 1}));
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
    // En la calle no hay promotor: no se enseña una ficha de alguien que
    // no existe ni se le puede dedicar un rato.
    ...(PROMOTORES[car.escalon] ? [["promotor", "rel_promotor", promotorDe(car).n, "tu promotor",
     "Si te tiene ley, te saca mejores peleas y mejor pagadas."]] : []),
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
      (v >= 100 ? " disabled" : "") +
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
  // las salidas del suceso abierto
  document.querySelectorAll("[data-suc]").forEach(b => b.onclick = async () => {
    const fila = S.suceso; if (!fila) return;
    const S_ = sucesoPor(fila.clave); if (!S_) return;
    document.querySelectorAll("[data-suc]").forEach(x => x.disabled = true);
    const i = Number(b.dataset.suc);
    const dicho = await aplicaEfecto(S_.ops[i].ef || {}, car, p);
    await sb.from("mgr_sucesos").update({ estado: "resuelto", elegida: i }).eq("id", fila.id);
    await escribe(car.id,
      S_.de === "entrenador" ? entrenadorDe(p)
        : S_.de === "promotor" ? promotorDe(car).n
        : S_.de === "marca" ? "Una marca" : "Tu semana",
      S_.de === "nadie" ? "sistema" : S_.de,
      S_.t, S_.ops[i].et + ". " + dicho);
    S.suceso = null;
    await cargar();
    pinta();
  });

  const c = contenedor();

  const b = c.querySelector("[data-firma]");
  if (b) b.onclick = async () => {
    b.disabled = true;
    const nuevo = car.escalon + 1;
    await sb.from("mgr_carreras")
      .update({ escalon: nuevo, victorias_escalon: 0, derrotas_seguidas: 0 })
      .eq("id", car.id);
    await escribe(car.id, (PROMOTORES[nuevo] || promotorDe({escalon: nuevo})).n, "promotor", "Bienvenido a " + ESCALERA[nuevo][0],
      ESCALERA[nuevo][7]);
    S.aviso = "Has firmado. Ahora peleas en " + ESCALERA[nuevo][0] + ".";
    await cargar(); pinta();
  };

  // Dedicarle un rato a alguien cuesta tiempo y cuerpo: son horas que no
  // entrenas. Sin coste se podía pulsar sin parar y tener a todo el mundo
  // a 100 en tres clics, que era justo lo que pasaba.
  const CUESTA_RATO = 12;
  c.querySelectorAll("[data-rel]").forEach(x => x.onclick = async () => {
    const col = x.dataset.rel;
    const f = car.forma == null ? 100 : car.forma;
    if (f < CUESTA_RATO + 10) {
      S.aviso = "Así no estás ni para hablar. Descansa primero.";
      return pinta();
    }
    c.querySelectorAll("button").forEach(y => y.disabled = true);
    const v = Math.min(100, (car[col] == null ? 50 : car[col]) + 5 + Math.floor(Math.random() * 5));
    const nf = Math.max(0, f - CUESTA_RATO);
    const r = await sb.from("mgr_carreras")
      .update({ [col]: v, forma: nf }).eq("id", car.id);
    if (r && r.error) await sb.from("mgr_carreras").update({ [col]: v }).eq("id", car.id);
    S.aviso = (col === "rel_entrenador"
      ? "Te has quedado a limpiar el gimnasio con él. Esas cosas se recuerdan."
      : "Un café con el promotor. Ahora sabe quién eres.") +
      " Te ha costado " + CUESTA_RATO + " de puesta a punto.";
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
      '<b style="font-size:15px">' + S_.et + '</b>' + rayo(14) +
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

    const queda = (car.forma == null ? 100 : car.forma) - 14;
    if (queda >= 0) await sb.from("mgr_carreras").update({ forma: queda }).eq("id", car.id);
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
  return '<div class="mg-fila">' +
    '<div class="tx"><b>' + et + '</b><span>' + nota + '</span></div>' + boton + '</div>';
}

// El precio va como texto en el color de la marca, a la derecha. Si no
// te llega, en gris apagado: lo ves, pero se nota que no puedes.
const btnPrecio = (attr, precio, puede) =>
  '<button class="mg-precio' + (puede ? '' : ' pobre') + '" ' + attr +
  (puede ? '' : ' disabled') + '>' + precio.toLocaleString("es-ES") + ' €</button>';

function pintaGimnasio(p, car, gim) {
  const dinero = gim.dinero || 0;
  let h = '<div class="box" style="margin-bottom:14px">' +
    '<div style="display:flex;align-items:baseline;gap:8px">' +
    '<div style="font-size:15px;font-weight:700;flex:1">Caja</div>' +
    '<div style="font-size:21px;font-weight:800;color:var(--acc,#c3f53c)">' +
    dinero.toLocaleString("es-ES") + ' €</div></div>' +
    '<div class="mgr-nota">Esto es tuyo, no de tu peleador. Se queda cuando él se retire.</div></div>';

  const titulo = (t, sub) =>
    '<div class="mg-rot">' + t + ' · ' + sub + '</div>';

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
  if (car.firmada) {
    h += filaTienda(C.asesor.et,
              car.prensa === "asesor" ? "Ya lo tienes para esta rueda de prensa." : C.asesor.dice,
              car.prensa === "asesor" ? '<span class="mgr-pill">contratado</span>'
                : btnPrecio('data-con="asesor"', C.asesor.precio, dinero >= C.asesor.precio));
  }
  h += filaTienda(C.altura.et, C.altura.dice,
            btnPrecio('data-con="altura"', C.altura.precio, dinero >= C.altura.precio));


  // ---------------- La gente que le rodea
  h += '<div style="height:14px"></div>' +
       titulo("Su gente", "Se contrata una vez y ya no se va");
  for (const [k, It] of Object.entries(STAFF)) {
    const tiene = !!car["st_" + k];
    if (k === "cirugia" && !(car.secuelas > 0)) continue;   // no hay nada que arreglar
    const puede = dinero >= It.precio;
    h += filaTienda(
      esc(It.et) + (tiene && k !== "cirugia" ? ' <span class="mgr-pill">contratado</span>' : ''),
      esc(It.dice) + ' · <i style="color:var(--tx3)">' + esc(It.nota) + '</i>',
      (tiene && k !== "cirugia") ? ''
        : btnPrecio('data-st="' + k + '"', It.precio, puede));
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

  // ---------------- Los caprichos: no dan un punto, dan caché
  h += '<div style="height:14px"></div>' +
       titulo("Caprichos", "No le hacen mejor peleador. Le hacen más grande");
  for (const [k, It] of Object.entries(CAPRICHOS)) {
    const tiene = ((car.caprichos || []) || []).includes(k);
    h += filaTienda(esc(It.et) + (tiene ? ' <span class="mgr-pill">suyo</span>' : ''),
              esc(It.dice) + ' · <i style="color:var(--amb,#e3a857)">+' + It.cache + ' de caché</i>',
              tiene ? '' : btnPrecio('data-cap="' + k + '"', It.precio, dinero >= It.precio));
  }

  // Dejarlo y empezar con otro. Va al final del todo, pequeño y con
  // confirmación, porque esto no se deshace.
  h += '<div class="mg-rot" style="margin-top:26px">Empezar de cero</div>' +
    '<div class="box"><div class="mgr-nota" style="margin-bottom:10px">' +
    'Retira a ' + esc(p.nombre) + ' y crea otro peleador desde el principio: ' +
    'nombre, de dónde es, los años con los que empieza, la altura y el reparto. ' +
    '<b>El gimnasio y el dinero se quedan</b>, el récord no.</div>' +
    '<button class="btn gris" id="mgDejar">Retirar a ' + esc(apellidoDe(p.nombre)) + '</button>' +
    '<div id="mgDejarOk"></div></div>';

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
    if (k === "asesor") return paga(pr, null, { prensa: "asesor" },
      "Asesor contratado. En la rueda de prensa te sopla la buena.");
    if (k === "altura") return paga(pr, null,
      { forma: Math.min(100, (car.forma == null ? 100 : car.forma) + 25),
        cuerpo: car.cuerpo === "tocado" ? "entero" : car.cuerpo },
      "Dos semanas en altura. Vuelve enchufado.");
    // bebida: puesta a punto, +40
    return paga(pr, null,
      { forma: Math.min(100, (car.forma == null ? 100 : car.forma) + 40) },
      "Recuperas 40 de puesta a punto.");
  });

  // ---- su gente: se contrata una vez y cambia los sistemas
  c.querySelectorAll("[data-st]").forEach(b => b.onclick = async () => {
    const k = b.dataset.st, It = STAFF[k];
    if (k === "cirugia") {
      // devuelve dos puntos de lo que se llevó una lesión, al atributo más tocado
      const at = ATRIB.map(([a]) => a).sort((x, y) => (p[x] || 50) - (p[y] || 50))[0];
      c.querySelectorAll("button").forEach(x => x.disabled = true);
      await sb.from("mgr_peleadores")
        .update({ [at]: Math.min(TOPE_ATRIB, (p[at] || 50) + 2) }).eq("id", p.id);
      return paga(It.precio, null, { secuelas: Math.max(0, (car.secuelas || 0) - 1) },
        "Operado. Recupera 2 de " + ((ATRIB.find(z => z[0] === at) || [, at])[1]) + ".");
    }
    paga(It.precio, null, { ["st_" + k]: true }, It.et + " contratado. " + It.nota + ".");
  });

  // ---- caprichos: solo caché, y por eso valen lo que valen
  c.querySelectorAll("[data-cap]").forEach(b => b.onclick = () => {
    const k = b.dataset.cap, It = CAPRICHOS[k];
    const tiene = (car.caprichos || []).slice();
    tiene.push(k);
    paga(It.precio, null,
      { caprichos: tiene, cache: (car.cache || 0) + It.cache },
      It.et + ". No le hace mejor, pero ahora le miran.");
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
//  LOS SUCESOS
//  Cosas que pasan sin que las busques y que te obligan a elegir. No son
//  avisos: cada una tiene dos o tres salidas y todas cuestan algo. Un
//  suceso que no te hace decidir nada es una notificación, y de esas ya
//  hay bastantes en el mundo.
//
//  cuando: "pelea" (solo con pelea firmada) · "campa" (solo sin ella) · "lo que sea"
//  ef: dinero, energia, cache, rel_entrenador, rel_promotor, tocado,
//      at (sube o baja un atributo), bolsa (multiplica la bolsa firmada),
//      rival (sube o baja al rival que te toca)
// =====================================================================
const SUCESOS = [
  // ---- el sobre. Es el arco largo: te lo ofrecen, lo coges, y vive
  //      contigo hasta que un día te llaman al control antidopaje.
  { k: "sobre_ofrecen", cuando: "campa", peso: 2, de: "desconocido", t: "Un sobre",
    x: "Un tío que no conoces se te acerca al salir del gimnasio. Dice que tiene algo que te sube el cardio y no sale en los controles. Que lo usa medio cartel.",
    ops: [
      { et: "Cogerlo", d: "Nadie se entera y subo.", av: "Esto no se deshace. Si te pillan, te pillan para siempre.", ef: { sobre: "tomando", cardio: 7, pegada: 4 } },
      { et: "Ni hablar", d: "Mi récord es mío.", ef: { rel_entrenador: 6 } },
    ] },
  { k: "sobre_control", cuando: "pelea", peso: 4, de: "comision", t: "Control antidopaje",
    pide: c => c.sobre === "tomando", t2: "Te han llamado al control",
    x: "Sorteo aleatorio, dicen. Te toca a ti. Tienes veinte minutos para presentarte.",
    ops: [
      { et: "Ir", d: "No queda otra.", av: "Llevas semanas tomándolo. Esto puede salir muy mal.", ef: { sobre: "ruleta" } },
      { et: "Decir que estás lesionado", d: "Me retiro de la pelea y ya está.", av: "Retirarte del control es como dar positivo, pero sin prueba.", ef: { sobre: "limpio", rel_promotor: -18, rel_publico: -12, cache: -25 } },
    ] },
  { k: "sobre_pillado", cuando: "pelea", peso: 5, de: "comision", t: "Positivo",
    pide: c => c.sobre === "pillado",
    x: "Ha dado positivo. Seis meses fuera y la victoria pasa a sin resultado. Esto va a salir en todas partes.",
    ops: [
      { et: "Dar la cara", d: "Decir que fui yo y tragar.", ef: { rel_publico: -14, cache: -30, rel_entrenador: -10 } },
      { et: "Decir que fue un suplemento", d: "Que nadie me avisó.", av: "No se lo va a creer nadie, y encima quedas de cobarde.", ef: { rel_publico: -26, cache: -18 } },
    ] },

  // ---- la cabeza. No todo pasa en el gimnasio.
  { k: "no_duerme", cuando: "campa", peso: 3, de: "entrenador", t: "No duermes",
    x: "Llevas tres noches dando vueltas. Te lo ha notado en el sparring: llegas tarde a todo.",
    ops: [
      { et: "Parar dos días", d: "Dormir y volver.", ef: { energia: 14, prep: -1 } },
      { et: "Seguir", d: "Ya dormiré cuando gane.", av: "Entrenar sin dormir es como no entrenar, pero rompiéndote.", ef: { energia: -16 } },
      { et: "Hablarlo con alguien", d: "Igual es otra cosa.", ef: { rel_entrenador: 10, energia: 8 } },
    ] },
  { k: "el_crio", cuando: "campa", peso: 3, de: "familia", t: "El crío del barrio",
    x: "Un chaval de catorce años te espera a la puerta del gimnasio. Dice que quiere entrenar contigo y que no tiene para la cuota.",
    ops: [
      { et: "Pagarle el año", d: "A mí también me lo pagaron.", ef: { dinero: -200, rel_publico: 10, legado: 4 } },
      { et: "Entrenarlo tú", d: "Los martes, gratis.", av: "Una hora que no entrenas tú.", ef: { energia: -8, rel_publico: 14, legado: 6 } },
      { et: "Decirle que vuelva", d: "Ahora no puedo.", ef: {} },
    ] },
  { k: "la_tele", cuando: "campa", peso: 2, de: "prensa", t: "Un programa de televisión",
    pide: c => (c.cache || 0) >= 40,
    x: "Te quieren en un programa de los de la tarde. Pagan bien y lo ve mucha gente. Y van a preguntarte cosas que no son de pelear.",
    ops: [
      { et: "Ir", d: "Hay que salir.", ef: { dinero: 350, cache: 18, energia: -10 } },
      { et: "No ir", d: "Estoy en campamento.", ef: { rel_entrenador: 6 } },
    ] },
  { k: "viejo_amigo", cuando: "campa", peso: 2, de: "amigo", t: "Uno del gimnasio de antes",
    x: "Se ha enterado de que peleas y te pide entradas para él y para cinco más. No te ha llamado en cuatro años.",
    ops: [
      { et: "Dárselas", d: "Son del barrio.", ef: { dinero: -150, rel_publico: 6 } },
      { et: "Dos y ya", d: "Más no.", ef: { dinero: -50 } },
      { et: "Decirle que no", d: "Cuatro años.", ef: { rel_publico: -4 } },
    ] },
  { k: "cuerpo_pide", cuando: "campa", peso: 3, de: "medico", t: "El cuerpo avisa",
    pide: (c, p, e) => e >= 34,
    x: "Te levantas y tardas media hora en andar bien. No es una lesión. Es la edad.",
    ops: [
      { et: "Bajar el ritmo", d: "Entrenar menos y mejor.", ef: { energia: 18, prep: -1 } },
      { et: "Apretar más", d: "Al cuerpo se le manda.", av: "A tu edad esto no se gana a base de apretar.", ef: { energia: -20 } },
      { et: "Pensar en cuánto queda", d: "Sentarte a hacer cuentas.", ef: { rel_entrenador: 8 } },
    ] },
  // ---- el negocio
  { k: "rival_caido", cuando: "pelea", peso: 3, de: "promotor", t: "Se ha caído tu rival",
    x: "A dos días del pesaje. Tengo un chaval que entra en su sitio. Es peor, pero entra. Misma bolsa.",
    ops: [
      { et: "Que entre", d: "Es dinero y es una victoria.", ef: { rival: -14, cache: -10 } },
      { et: "Que lo dejen", d: "No me juego el récord contra un don nadie.", av: "Paco contaba con esa noche. Se la vas a estropear.", ef: { rel_promotor: -12, dinero: 0 } },
    ] },
  { k: "aviso_corto", cuando: "campa", peso: 3, de: "promotor", t: "Dos semanas",
    x: "Se ha roto uno en un cartel grande. Te quieren a ti. Dos semanas, el doble de bolsa, y es uno bueno.",
    ops: [
      { et: "Acepto", d: "Así es como se sube.", av: "Dos semanas es nada. Vas a llegar a medias.", ef: { cache: 45, energia: -25, rel_promotor: 12 } },
      { et: "No llego", d: "Ir a medias es ir a perder.", ef: { rel_promotor: -8 } },
    ] },
  { k: "subir_cat", cuando: "campa", peso: 2, de: "promotor", t: "¿Y si subes de peso?",
    x: "Arriba se paga el triple y hay menos gente. Pero son más grandes y pegan como mulas.",
    ops: [
      { et: "Me lo pienso en serio", d: "El dinero está arriba.", av: "Arriba pegan donde tú no has recibido nunca.", ef: { cache: 18, at: { menton: -2 } } },
      { et: "Me quedo donde estoy", d: "Aquí sé lo que hago.", ef: { rel_promotor: 4 } },
    ] },
  { k: "telonero", cuando: "campa", peso: 2, de: "promotor", t: "Pelea de apertura",
    x: "No se cobra, pero están los de arriba sentados en primera fila mirando.",
    ops: [
      { et: "Voy", d: "Que me vean.", ef: { energia: -28, cache: 30, rel_promotor: 8 } },
      { et: "Yo gratis no peleo", d: "Mi tiempo vale.", ef: { rel_promotor: -6, cache: -5 } },
    ] },
  { k: "otro_promotor", cuando: "campa", peso: 2, de: "nadie", t: "Una llamada de fuera",
    x: "Otro promotor te ha llamado al móvil. Dice que Paco no te está cuidando y que él sí.",
    ops: [
      { et: "Escucharle", d: "Oír no es firmar.", ef: { rel_promotor: -14, cache: 12 } },
      { et: "Colgar", d: "Con uno me basta.", ef: { rel_promotor: 10 } },
    ] },
  { k: "fuera_casa", cuando: "pelea", peso: 2, de: "promotor", t: "Se pelea fuera",
    x: "Cambio de sede. Hay que coger avión el jueves y pesar el viernes allí.",
    ops: [
      { et: "Vamos", d: "Se pelea donde sea.", ef: { energia: -18, dinero: -60 } },
      { et: "Que paguen el viaje", d: "O voy en coche yo solo.", ef: { rel_promotor: -7, dinero: -15 } },
    ] },

  // ---- el gimnasio
  { k: "companero_se_va", cuando: "lo que sea", peso: 2, de: "entrenador", t: "Se va uno del equipo",
    x: "Mario se va a un gimnasio del centro. Dice que te lleva con él si quieres.",
    ops: [
      { et: "Me quedo", d: "Aquí me metieron dentro.", ef: { rel_entrenador: 14 } },
      { et: "Voy a verlo", d: "Mirar no es irse.", av: "Quique te metió dentro cuando no eras nadie.", ef: { rel_entrenador: -16, at: { tecnica: 2 } } },
    ] },
  { k: "entrenador_malo", cuando: "campa", peso: 2, de: "entrenador", t: "Me han ingresado",
    x: "Nada grave, pero estoy dos semanas fuera. Mi sobrino te puede llevar las sesiones.",
    ops: [
      { et: "Que me lleve el sobrino", d: "Algo es algo.", ef: { at: { tecnica: -1 } } },
      { et: "Te espero", d: "Prefiero parar que entrenar mal.", ef: { rel_entrenador: 18, energia: -0 } },
    ] },
  { k: "sparring_duro", cuando: "campa", peso: 3, de: "entrenador", t: "El nuevo te está comiendo",
    x: "Ha llegado uno de fuera y te está dando en todos los asaltos. Puedes seguir o cambiar de pareja.",
    ops: [
      { et: "Sigo con él", d: "Si me come, aprendo.", ef: { at: { tecnica: 2 }, tocado: true } },
      { et: "Cambio", d: "No voy a llegar roto a la pelea.", ef: { at: { pegada: 1 } } },
    ] },
  { k: "cuota", cuando: "lo que sea", peso: 2, de: "entrenador", t: "Sube la cuota",
    x: "El dueño ha subido el alquiler y lo repartimos. Son treinta más al mes.",
    ops: [
      { et: "Pago", d: "Es mi casa.", ef: { dinero: -90 } },
      { et: "Hablarlo", d: "A ver si hay trato.", ef: { dinero: -40, rel_entrenador: -8 } },
    ] },
  { k: "dar_clase", cuando: "campa", peso: 2, de: "entrenador", t: "Échame una mano",
    x: "Hay cuatro críos nuevos los martes y no doy abasto. Son dos horas.",
    ops: [
      { et: "Las doy", d: "Se gana algo y él se acuerda.", ef: { dinero: 70, rel_entrenador: 15, energia: -10 } },
      { et: "No puedo", d: "Estoy para pelear, no para enseñar.", ef: { rel_entrenador: -9 } },
    ] },
  { k: "cambio_estilo", cuando: "campa", peso: 2, de: "entrenador", t: "Quiero cambiarte algo",
    x: "Llevas media vida peleando igual. Si me dejas, te cambio la guardia tres meses. Vas a ir peor antes de ir mejor.",
    ops: [
      { et: "Hazlo", d: "Peor ahora, mejor luego.", ef: { at: { tecnica: 3, pegada: -2 }, rel_entrenador: 10 } },
      { et: "Ahora no", d: "No con una pelea cerca.", ef: {} },
    ] },

  // ---- el cuerpo
  { k: "mano", cuando: "lo que sea", peso: 3, de: "nadie", t: "La mano",
    x: "Te duele desde el martes. No está rota, pero cada vez que pegas te acuerdas.",
    ops: [
      { et: "Infiltración y a seguir", d: "Ya se verá después.", ef: { tocado: true, at: { pegada: -1 } } },
      { et: "Parar diez días", d: "Ahora duele menos que luego.", ef: { energia: -0, at: {} } },
    ] },
  { k: "antidoping", cuando: "pelea", peso: 2, de: "nadie", t: "Control sorpresa",
    x: "Dos tipos en la puerta del gimnasio a las ocho de la mañana. Sin avisar, como debe ser.",
    ops: [
      { et: "Adelante", d: "Nada que esconder.", ef: { cache: 6 } },
    ] },
  { k: "peso_mal", cuando: "pelea", peso: 3, de: "entrenador", t: "Vas pasado",
    x: "A seis días del pesaje te sobran casi tres kilos más de la cuenta. O se aprieta o no das.",
    ops: [
      { et: "Apretar", d: "Sauna y a pasarlo mal.", av: "Llegar seco al cage se paga en el segundo asalto.", ef: { energia: -22, tocado: true } },
      { et: "Negociar el peso", d: "Que lo hagan a peso pactado.", ef: { dinero: -120, rel_promotor: -8 } },
    ] },
  { k: "no_duermo", cuando: "lo que sea", peso: 2, de: "nadie", t: "No pegas ojo",
    x: "Llevas una semana durmiendo cuatro horas. En el gimnasio se nota.",
    ops: [
      { et: "Descansar de verdad", d: "Dos días fuera.", ef: { energia: 30 } },
      { et: "Tirar para adelante", d: "Ya dormiré cuando me retire.", ef: { at: { cardio: -1 }, tocado: true } },
    ] },
  { k: "medico", cuando: "lo que sea", peso: 1, de: "nadie", t: "El médico no se anda con rodeos",
    x: "Revisión rutinaria. Te dice que los golpes en la cabeza se acumulan y que lleves cuidado este año.",
    ops: [
      { et: "Hacerle caso", d: "Menos sparring duro una temporada.", ef: { at: { menton: 2, pegada: -1 } } },
      { et: "Oírle y ya", d: "Eso lo dicen a todos.", av: "Los golpes en la cabeza no se olvidan solos.", ef: {} },
    ] },

  // ---- la gente
  { k: "periodista", cuando: "pelea", peso: 3, de: "nadie", t: "Te quieren entrevistar",
    x: "Un medio pequeño pero que lo lee la gente del ambiente. Media hora, y te van a preguntar por tu rival.",
    ops: [
      { et: "Hablar claro", d: "Si me preguntan, contesto.", ef: { cache: 25, rival: 8 } },
      { et: "Ser correcto", d: "Ni frío ni caliente.", ef: { cache: 8 } },
      { et: "No ir", d: "Que hablen los que ganan.", ef: { cache: -5, energia: 0 } },
    ] },
  { k: "calentado", cuando: "pelea", peso: 3, de: "nadie", t: "Te ha nombrado",
    x: "Tu rival ha dicho en un vídeo que le vas a durar un asalto. Lo ha visto mucha gente.",
    ops: [
      { et: "Contestar", d: "Que se sepa lo que pienso.", ef: { cache: 32, rival: 10 } },
      { et: "Callarse", d: "El sábado le contesto.", ef: { rival: -8 } },
    ] },
  { k: "te_paran", cuando: "lo que sea", peso: 2, de: "nadie", t: "Te han reconocido",
    x: "Un chaval te para en el súper y te dice que te vio pelear. Es la primera vez que te pasa.",
    ops: [
      { et: "Pararte con él", d: "Cinco minutos no son nada.", ef: { cache: 10 } },
    ] },
  { k: "amano", cuando: "pelea", peso: 1, de: "nadie", t: "Una oferta fea",
    x: "Un tipo que no conoces te ofrece dinero por perder. Bastante dinero.",
    ops: [
      { et: "Mandarlo a paseo", d: "Ni se contesta a eso.", ef: { rel_entrenador: 8, cache: 5 } },
      { et: "Escuchar cuánto", d: "Oír no cuesta nada. Oír siempre cuesta algo.", av: "Ese tipo se va a acordar de ti, y no para bien.", ef: { dinero: 400, cache: -40, rel_entrenador: -25 } },
    ] },
  { k: "charla", cuando: "campa", peso: 2, de: "nadie", t: "Una charla en el barrio",
    x: "El club donde empezaste te pide que vayas a hablar con los críos un sábado.",
    ops: [
      { et: "Ir", d: "Allí empezaste tú.", ef: { cache: 14, energia: -5 } },
      { et: "Otro día", d: "Estoy en campamento.", ef: { cache: -3 } },
    ] },

  // ---- el dinero
  { k: "coche", cuando: "lo que sea", peso: 2, de: "nadie", t: "El coche",
    x: "Se ha quedado tirado y el taller dice que son doscientos y pico.",
    ops: [
      { et: "Arreglarlo", d: "Sin coche no llegas al gimnasio.", ef: { dinero: -220 } },
      { et: "Ir en autobús", d: "Hora y media cada día.", ef: { energia: -12 } },
    ] },
  { k: "trabajo", cuando: "campa", peso: 2, de: "nadie", t: "Un trabajo de verdad",
    x: "Te ofrecen media jornada fija. Es dinero todos los meses, pero son las horas en que entrenas.",
    ops: [
      { et: "Cogerlo", d: "Hay que comer.", av: "Las horas que trabajas son las que entrenas.", ef: { dinero: 500, energia: -20 } },
      { et: "Dejarlo pasar", d: "Si trabajo, no peleo.", ef: {} },
    ] },
  { k: "marca_exclusiva", cuando: "lo que sea", peso: 2, de: "marca", t: "Todo o nada",
    x: "Una marca pequeña te paga bien, pero quiere exclusividad: ni una foto con otra.",
    ops: [
      { et: "Firmar", d: "Es dinero seguro.", ef: { dinero: 350, cache: -8 } },
      { et: "Sin exclusividad", d: "No me ato por eso.", ef: { cache: 10 } },
    ] },
  { k: "multa", cuando: "lo que sea", peso: 1, de: "nadie", t: "Carta de Hacienda",
    x: "Las bolsas de los dos últimos años. No las declaraste.",
    ops: [
      { et: "Pagar y callar", d: "Cuanto antes, menos.", ef: { dinero: -180 } },
      { et: "Pedir aplazamiento", d: "A plazos duele menos.", ef: { dinero: -70, cache: -4 } },
    ] },

  // ---- lo personal
  { k: "familia", cuando: "lo que sea", peso: 2, de: "nadie", t: "En casa no lo llevan bien",
    x: "Tu madre te ha vuelto a decir que lo dejes, que te va a pasar algo.",
    ops: [
      { et: "Prometerle que es el último año", d: "Aunque no sea verdad.", ef: { energia: 10 } },
      { et: "Decirle la verdad", d: "Que esto es lo que hay.", ef: { at: { menton: 1 } } },
    ] },
  { k: "boda", cuando: "pelea", peso: 2, de: "nadie", t: "Una boda el sábado",
    x: "Se casa tu primo. El mismo fin de semana del pesaje.",
    ops: [
      { et: "Ir un rato", d: "Me dejo ver y me voy.", ef: { energia: -14, cache: 4 } },
      { et: "No ir", d: "Ya me perdonará.", ef: {} },
    ] },
  { k: "mudanza", cuando: "campa", peso: 1, de: "nadie", t: "Te cambias de casa",
    x: "Más barata, pero está a cuarenta minutos del gimnasio.",
    ops: [
      { et: "Mudarse", d: "Se ahorra.", ef: { dinero: 260, energia: -15 } },
      { et: "Quedarse", d: "Prefiero estar cerca.", ef: { dinero: -40 } },
    ] },
];

const sucesoPor = k => SUCESOS.find(s => s.k === k);

// Elige uno al azar de los que pegan con el momento, con su peso.
function sorteaSuceso(car, hayPelea, ya, p) {
  const edad = p ? edadDe(p, car) : 25;
  const pool = SUCESOS.filter(s =>
    !ya.includes(s.k) &&
    (s.cuando === "lo que sea" || (s.cuando === "pelea") === !!hayPelea) &&
    // los que piden algo (llevar el sobre, tener caché, tener años) solo
    // salen cuando toca. Si no, salen fuera de sitio y rompen el hilo.
    (!s.pide || (() => { try { return !!s.pide(car, p, edad); } catch (e) { return false; } })()));
  if (!pool.length) return null;
  let total = 0;
  for (const s of pool) total += s.peso || 1;
  let r = Math.random() * total;
  for (const s of pool) { r -= (s.peso || 1); if (r <= 0) return s; }
  return pool[pool.length - 1];
}



// Lo que te cuesta o te da cada salida, en cromos. Antes iba en letra
// gris de doce píxeles y no lo leía nadie: una decisión que no enseña su
// precio no es una decisión, es un botón.
const CROMO_NOM = {
  dinero: "€", energia: "a punto", cache: "caché", rel_entrenador: "entrenador",
  rel_promotor: "promotor", bolsa: "bolsa", rival: "tu rival",
  rel_publico: "la gente", legado: "legado", cardio: "cardio", pegada: "pegada",
  menton: "mentón", lucha: "lucha", tecnica: "técnica", suelo: "suelo",
  prep: "preparación",
};
// Lo que te va a pasar, dicho en cristiano. Los cromos dicen el número;
// esto dice la consecuencia, que es lo que de verdad te hace dudar.
function avisoDe(ef) {
  if (!ef) return "";
  if (ef.tocado) return "Vas a llegar tocado al cage.";
  if (ef.rival > 0) return "Él va a salir más entero.";
  if ((ef.energia || 0) <= -22) return "Vas a llegar a medio gas.";
  if ((ef.rel_promotor || 0) <= -10) return "Paco se lo va a apuntar.";
  if ((ef.rel_entrenador || 0) <= -10) return "Tu entrenador no lo va a olvidar.";
  if ((ef.cache || 0) <= -20) return "La gente va a dejar de hablar de ti.";
  if ((ef.dinero || 0) <= -150) return "Te deja la caja temblando.";
  const malo = Object.entries(ef.at || {}).filter(([, v]) => v < 0)
    .sort((a, b) => a[1] - b[1])[0];
  if (malo) return "Pierdes " + (ATRIB_NOM[malo[0]] || malo[0]) + ", y eso no vuelve solo.";
  if ((ef.rel_promotor || 0) < 0) return "A Paco no le va a hacer gracia.";
  if ((ef.energia || 0) < 0) return "Te deja algo más justo.";
  return "";
}

function cromos(ef, av_) {
  if (!ef) return "";
  const c = [];
  const mete = (n, et, bueno) => c.push(
    '<span class="mgr-cromo ' + (bueno ? "si" : "no") + '">' +
    (n > 0 ? "+" : "") + n + ' <i>' + et + '</i></span>');
  for (const k of ["dinero", "energia", "cache", "rel_entrenador", "rel_promotor"])
    if (ef[k]) mete(ef[k], CROMO_NOM[k], ef[k] > 0);
  for (const [a, v] of Object.entries(ef.at || {})) if (v) mete(v, ATRIB_NOM[a] || a, v > 0);
  if (ef.rival) c.push('<span class="mgr-cromo ' + (ef.rival < 0 ? "si" : "no") + '">' +
    (ef.rival < 0 ? "rival más flojo" : "rival más entero") + '</span>');
  if (ef.tocado) c.push('<span class="mgr-cromo no">te deja tocado</span>');
  if (!c.length) c.push('<span class="mgr-cromo neutro">sin coste</span>');
  const av = av_ || ef.av || avisoDe(ef);
  return '<span class="mgr-cromos">' + c.join("") + '</span>' +
    (av ? '<span class="mgr-aviso">' + esc(av) + '</span>' : '');
}

// ---- aplicar lo que has elegido
async function aplicaEfecto(ef, car, p) {
  const cam = {}, dicho = [];
  if (ef.cache) { cam.cache = Math.max(0, Math.min(1000, (car.cache || 0) + ef.cache)); dicho.push((ef.cache > 0 ? "+" : "") + ef.cache + " de caché"); }
  if (ef.rel_entrenador) { cam.rel_entrenador = Math.max(0, Math.min(100, (car.rel_entrenador || 50) + ef.rel_entrenador)); dicho.push((ef.rel_entrenador > 0 ? "+" : "") + ef.rel_entrenador + " con tu entrenador"); }
  if (ef.rel_promotor) { cam.rel_promotor = Math.max(0, Math.min(100, (car.rel_promotor || 50) + ef.rel_promotor)); dicho.push((ef.rel_promotor > 0 ? "+" : "") + ef.rel_promotor + " con tu promotor"); }
  if (ef.tocado) { cam.cuerpo = "tocado"; dicho.push("te quedas tocado"); }
  if (ef.rel_publico) { cam.rel_publico = Math.max(0, Math.min(100, (car.rel_publico || 50) + ef.rel_publico)); dicho.push((ef.rel_publico > 0 ? "+" : "") + ef.rel_publico + " con la gente"); }
  if (ef.legado) { cam.ko_favor = (car.ko_favor || 0) + ef.legado; dicho.push("+" + ef.legado + " de legado"); }

  // El sobre. "ruleta" es el momento del control: o sales limpio o no.
  if (ef.sobre) {
    if (ef.sobre === "ruleta") {
      const pilla = Math.random() < 0.45;
      cam.sobre = pilla ? "pillado" : "tomando";
      dicho.push(pilla ? "el control ha salido mal" : "el control ha salido limpio");
    } else {
      cam.sobre = ef.sobre === "limpio" ? null : ef.sobre;
      if (ef.sobre === "tomando") { cam.sobre_desde = car.semana || 1; dicho.push("empiezas a tomarlo"); }
    }
    if (ef.sobre === "pillado" || cam.sobre === "pillado") {
      cam.cuerpo = "lesionado"; cam.semanas_baja = 26; cam.firmada = null; cam.camp = 0;
      cam.sobre = "pillado";
      dicho.push("seis meses de sanción");
    }
  }

  // Atributos sueltos escritos a pelo en el efecto (cardio: 7, pegada: 4...)
  const sueltos = {};
  for (const [k] of ATRIB) if (ef[k]) sueltos[k] = ef[k];
  if (Object.keys(sueltos).length) {
    const ca = {};
    for (const [k, v] of Object.entries(sueltos)) {
      ca[k] = Math.max(20, Math.min(TOPE_ATRIB, (p[k] || 50) + v));
      dicho.push((v > 0 ? "+" : "") + v + " de " + (ATRIB_NOM[k] || k));
    }
    await sb.from("mgr_peleadores").update(ca).eq("id", p.id);
    Object.assign(p, ca);
  }
  if (Object.keys(cam).length) await sb.from("mgr_carreras").update(cam).eq("id", car.id);
  Object.assign(car, cam);

  if (ef.energia) {
    // los sucesos tocan la puesta a punto, no una energía diaria que ya no existe
    const f = Math.max(0, Math.min(100, (car.forma == null ? 100 : car.forma) + ef.energia));
    await sb.from("mgr_carreras").update({ forma: f }).eq("id", car.id);
    car.forma = f;
    dicho.push((ef.energia > 0 ? "+" : "") + ef.energia + " de puesta a punto");
  }
  if (ef.dinero) {
    const { data: g } = await sb.rpc("mgr_mi_gimnasio");
    const gim = (Array.isArray(g) ? g[0] : g) || {};
    await sb.from("mgr_gimnasio")
      .update({ dinero: Math.max(0, (gim.dinero || 0) + ef.dinero) }).eq("usuario_id", S.uid);
    dicho.push((ef.dinero > 0 ? "+" : "") + ef.dinero + " €");
  }
  if (ef.at) {
    const ca = {};
    for (const [k, v] of Object.entries(ef.at)) {
      if (!v) continue;
      ca[k] = Math.max(20, Math.min(TOPE_ATRIB, (p[k] || 50) + v));
      dicho.push((v > 0 ? "+" : "") + v + " de " + (ATRIB_NOM[k] || k));
    }
    if (Object.keys(ca).length) {
      await sb.from("mgr_peleadores").update(ca).eq("id", p.id);
      Object.assign(p, ca);
    }
  }
  // Al rival que tengas firmado: calentarlo lo hace mejor, y un sustituto
  // de última hora es peor que el que se cayó.
  if (ef.rival && car.firmada) {
    const { data: o } = await sb.from("mgr_ofertas").select("rival").eq("id", car.firmada).maybeSingle();
    if (o && o.rival) {
      const r = { ...o.rival };
      for (const a of Object.keys(ATRIB_NOM)) r[a] = Math.max(22, Math.min(95, (r[a] || 50) + ef.rival));
      await sb.from("mgr_ofertas").update({ rival: r }).eq("id", car.firmada);
      dicho.push(ef.rival > 0 ? "tu rival sale más entero" : "el que entra es peor");
    }
  }
  if (ef.bolsa && car.firmada) {
    const { data: o } = await sb.from("mgr_ofertas").select("bolsa").eq("id", car.firmada).maybeSingle();
    if (o) {
      const nb = Math.round((o.bolsa || 0) * ef.bolsa);
      await sb.from("mgr_ofertas").update({ bolsa: nb }).eq("id", car.firmada);
      dicho.push("la bolsa se queda en " + nb + " €");
    }
  }
  return dicho.length ? dicho.join(" · ") : "Nada cambia, de momento.";
}

// ---- que salte uno de vez en cuando, al pasar el día
async function quizaSuceso(car, p) {
  const { data: abiertos } = await sb.from("mgr_sucesos")
    .select("clave").eq("carrera_id", car.id).eq("estado", "abierto");
  if ((abiertos || []).length) return;                 // de uno en uno
  // En campamento pasa más: son las semanas que importan y las que, sin
  // esto, eran todas iguales. Fuera de campamento, algo menos.
  const cada = car.camp > 0 ? 0.55 : 0.4;
  if (Math.random() > cada) return;
  const { data: vistos } = await sb.from("mgr_sucesos")
    .select("clave").eq("carrera_id", car.id).order("creado", { ascending: false }).limit(12);
  const S_ = sorteaSuceso(car, !!car.firmada, (vistos || []).map(x => x.clave), p);
  if (!S_) return;
  await sb.from("mgr_sucesos").insert({
    carrera_id: car.id, clave: S_.k, semana: car.semana || 1,
  });
}

// ---- la tarjeta, arriba del todo de la bandeja
function pintaSuceso(fila) {
  const S_ = sucesoPor(fila.clave);
  if (!S_) return "";
  return '<div class="mgr-suceso"><div class="k">TE HA PASADO ALGO</div>' +
    '<div class="ti">' + esc(S_.t) + '</div>' +
    '<div class="cuerpo">' + esc(S_.x) + '</div>' +
    S_.ops.map((o, i) => '<button class="mgr-opc" data-suc="' + i + '">' +
      '<b>' + esc(o.et) + '</b><span>' + esc(o.d) + '</span>' +
      // Sin cromos a propósito: si te enseño lo que sube y lo que baja,
      // dejas de leer y eliges el número más alto. El aviso sí se queda:
      // eso no es la cuenta, es tu entrenador avisándote.
      (o.av ? '<span class="mg-aviso">' + esc(o.av) + '</span>' : '') +
      '</button>').join("") +
    '</div>';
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
  const quien = deQuique ? entrenadorDe(p) : promotorDe(car).n;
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
    // la trayectoria: sin esto, una carrera de quince años no se nota
    semana: car.semana || 1, edad: edadDe(p, car),
    titulo: !!oferta.titulo,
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

  // Salir del cage cuesta: entras a 100 y no sales a 100.
  cambios.forma = Math.max(0, (car.forma == null ? 100 : car.forma) - CUESTA_PELEAR);
  // y se cierra el ciclo: ni campamento, ni pelea firmada, ni prensa pendiente
  cambios.firmada = null; cambios.camp = 0; cambios.pica = 0;
  cambios.prensa_hecha = false;
  // si sales muy justo, sales tocado
  if (cambios.forma <= 32) cambios.cuerpo = "tocado";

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
    const pr = PROMOTORES[escalon + 1] || promotorDe({ escalon: escalon + 1 });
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
  // En amateur no se cobra: animar un "+1 €" era quedar mal por un euro.
  if ((F.pago.bolsa || 0) <= 1) caja.textContent = "sin bolsa";
  else cuentaHasta(caja, F.pago.bolsa, " €");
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
