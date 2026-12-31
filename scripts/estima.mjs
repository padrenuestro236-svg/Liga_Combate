// =====================================================================
//  Liga Combate — cuotas estimadas
//
//  Para qué es esto:
//  The Odds API solo cotiza lo grande (UFC y poco más). El WOW no sale
//  ahí, así que sus peleas se quedaban para siempre sin cuota: nadie
//  podía apostarlas y la vigilancia se ponía roja tres días antes de
//  cada velada de WOW.
//
//  Este robot rellena ÚNICAMENTE las peleas que no tienen cuota, y se
//  la saca de lo que ya sabemos del peleador:
//   1. El ranking de la UFC, si lo tenemos guardado (a_record/b_record).
//   2. Si no, de la ficha de Sherdog: récord, forma reciente, edad y
//      tiempo sin pelear.
//   3. Y si no hay nada de nada, 1.89 / 1.89, que es lo que pondría
//      cualquier casa ante dos desconocidos.
//
//  Lo que NUNCA hace:
//   · tocar una cuota que ya existe (las de The Odds API mandan);
//   · tocar peleas ya resueltas, anuladas o de veladas pasadas;
//   · tocar nada si se ejecuta en seco (DRY_RUN=1).
//
//  La pelea queda marcada con fuente "estimada", que es lo que hace que
//  la app le ponga al lado la etiqueta "cuota estimada". El jugador ve
//  en todo momento cual es de casa de apuestas y cual nos la inventamos
//  nosotros. En cuanto llegue la cuota de verdad, sync.mjs la pisa y le
//  quita la etiqueta.
//
//  Por que no sacamos las cuotas del WOW de una casa de apuestas:
//  se miro a fondo. Las casas espanolas SI cotizan el WOW (RETAbet lo
//  hizo en el WOW 35, y no solo el estelar), pero todas las puertas
//  estan cerradas: las casas y Tapology bloquean el acceso automatico,
//  OddsPortal no cubre el WOW, y rascar una casa va contra sus
//  condiciones de uso justo cuando el plan es llegar a un acuerdo con
//  ellas. Asi que el precio nos lo fabricamos: esta estimacion primero,
//  y el movimiento segun apueste la gente despues.
// =====================================================================

const URL_SB = process.env.SUPABASE_URL;
const KEY_SB = process.env.SUPABASE_SERVICE_KEY;
const SECO   = process.env.DRY_RUN === "1";

// Cuántos días por delante miramos. POCOS, y a proposito.
//
// Las casas abren el combate estelar con semanas de antelacion, pero las
// preliminares no las cotizan hasta la semana de la velada. Si estimamos
// con un mes por delante, rellenamos de cuotas inventadas una cartelera
// que la casa aun va a cotizar, y como cada apuesta se queda con la cuota
// del momento en que se hizo, el que apostara pronto se llevaria una
// ventaja regalada: cuota inventada de 2.50 donde la casa abrira a 1.40.
//
// Asi que esperamos hasta el final: a 4 dias, lo que siga sin cuota es
// que no la va a tener nunca (el WOW, alguna preliminar de relleno). El
// vigilante exige cuotas a 3 dias, o sea que queda un dia de margen.
// En seco no se escribe nada, asi que la ventana se abre de par en par:
// una tirada de prueba un martes cualquiera no pillaria ninguna velada
// a 4 dias y no probaria nada. En una pasada de verdad, 4.
const DIAS   = Number(process.env.DIAS_ESTIMA || (SECO ? 45 : 4));

// Hasta donde miramos para las veladas que NO cotiza The Odds API.
//
// La espera de 4 dias de arriba tiene sentido cuando la casa todavia
// puede poner su cuota. Para el WOW no la va a poner nunca, asi que
// esperar solo consigue que nadie pueda apostar la cartelera hasta la
// misma semana. A esas se les pone cuota en cuanto aparecen.
//
// Como se distingue una de otra: por el prefijo del ext_id, que dice de
// donde salio cada pelea.
//
//   oddsapi:...  la trajo The Odds API            -> ya la cotizan
//   ufc:...      la sacamos de la web de la UFC   -> la cotizaran
//   wow:...      la sacamos de la web del WOW     -> no la cotizara nadie
//
// Ojo con el caso del medio: una velada de UFC a 44 dias todavia no esta
// en The Odds API, pero lo estara. Esa SI tiene que esperar. Por eso no
// vale mirar si hay ext_id (lo tienen todas), hay que mirar el prefijo.
const VISTA  = Number(process.env.DIAS_VISTA_ESTIMA || 45);

// Prefijos de ext_id de peleas que la casa acabara cotizando.
const CUBRE = (process.env.PREFIJOS_CUBIERTOS || "oddsapi:,ufc:")
  .split(",").map(s => s.trim()).filter(Boolean);
// El margen de la casa. 0.06 = 6%, que es lo normal en una casa real.
const MARGEN = Number(process.env.MARGEN || 0.06);
// Tope de fichas de Sherdog por pasada, para no abusar de su web. Una
// velada son ~12 peleas = 24 peleadores, asi que 80 da para dos
// carteleras enteras el mismo fin de semana. Cada ficha son dos
// peticiones con medio segundo de pausa: 80 fichas son unos dos minutos.
const TOPE_SHERDOG = Number(process.env.TOPE_SHERDOG || 80);

// Por debajo de estos creditos restantes en The Odds API, este robot se
// pone en rojo al terminar para que GitHub mande un correo con margen.
const CREDITOS_MIN = Number(process.env.CREDITOS_MIN || 100);

import { readFile } from "node:fs/promises";

// En las pruebas solo se importan las funciones de arriba, asi que no
// hacen falta credenciales.
if (process.env.NODE_ENV !== "test" && (!URL_SB || !KEY_SB)) {
  console.error("Faltan credenciales de Supabase"); process.exit(1);
}

const log = (...a) => console.log(...a);
const CAB = { "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 " +
                            "(KHTML, like Gecko) Chrome/124.0 Safari/537.36",
              "accept-language": "en-US,en;q=0.9" };

async function sb(ruta, opts = {}) {
  const r = await fetch(`${URL_SB}/rest/v1/${ruta}`, {
    ...opts,
    headers: { apikey: KEY_SB, authorization: `Bearer ${KEY_SB}`,
      "content-type": "application/json", prefer: "return=representation", ...(opts.headers || {}) }
  });
  const t = await r.text();
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 900)}`);
  return t ? JSON.parse(t) : [];
}

async function bajar(url) {
  try {
    const r = await fetch(url, { headers: CAB, redirect: "follow" });
    const html = await r.text();
    log(`    ${r.status} · ${html.length} caracteres · ${url}`);
    return r.ok ? html : null;
  } catch (e) { log(`    FALLO · ${url} · ${e.message}`); return null; }
}

/* ------------------------------------------------------------------ */
/*  Lo que sacamos de una ficha                                        */
/* ------------------------------------------------------------------ */

// Un ranking de la UFC convertido en número: el campeón es 0, el #1 es 1,
// y el que no está en el ranking es un 16 (peor que el último, el #15).
export function valorRanking(txt) {
  if (!txt) return null;
  const t = String(txt).trim().toUpperCase();
  if (t === "C" || t.includes("CAMPE") || t.includes("CHAMP")) return 0;
  const m = /(\d{1,2})/.exec(t);
  if (!m) return null;
  const n = Number(m[1]);
  return n >= 1 && n <= 15 ? n : null;
}

// Récord con suavizado de Laplace: a un 1-0 no se le puede dar un 100%
// de victorias, porque una sola pelea no demuestra nada.
export function tasa(v, d) { return (v + 1) / (v + d + 2); }

export const sigmoide = x => 1 / (1 + Math.exp(-x));

// Saca "21" y "5" de la ficha. Primero las etiquetas de siempre y, si
// las cambian, un "21-5-0" suelto en el texto.
export function recordDe(html) {
  if (!html) return null;
  const v = /winsNumber[^>]*>\s*(\d{1,3})/i.exec(html);
  const d = /lossesNumber[^>]*>\s*(\d{1,3})/i.exec(html);
  if (v && d) return { v: Number(v[1]), d: Number(d[1]) };
  const r = /\b(\d{1,3})\s*-\s*(\d{1,3})\s*-\s*(\d{1,2})\b/.exec(html.replace(/<[^>]*>/g, " "));
  if (r) return { v: Number(r[1]), d: Number(r[2]) };
  return null;
}

// La forma reciente: las ultimas peleas, de la mas nueva a la mas vieja.
// 1 = ganada, 0 = perdida, 0.5 = nula o empate.
//
// Sherdog marca cada fila del historial con class="final_result win" (o
// loss / draw / nc), asi que el resultado se lee del propio nombre de la
// clase, que es mas estable que el texto. Si algun dia lo cambian, se
// intenta por el texto que hay dentro.
export function formaDe(html) {
  if (!html) return null;
  const sale = [];
  const mete = t => {
    const s = String(t).toLowerCase();
    if (s.startsWith("win")) sale.push(1);
    else if (s.startsWith("loss") || s.startsWith("lose")) sale.push(0);
    else if (s.startsWith("draw") || s.startsWith("nc") || s.startsWith("no contest")) sale.push(0.5);
  };
  for (const m of html.matchAll(/class=["'][^"']*\bfinal_result\s+([a-z]+)/gi)) mete(m[1]);
  if (!sale.length)
    for (const m of html.matchAll(/final_result[^>]*>\s*([A-Za-z ]{2,12}?)\s*</gi)) mete(m[1]);
  return sale.length ? sale.slice(0, 8) : null;
}

// La edad. Primero la fecha de nacimiento marcada, y si no, el "AGE"
// que la ficha pinta al lado.
export function edadDe(html, hoy = Date.now()) {
  if (!html) return null;
  const b = /itemprop=["']birthDate["'][^>]*>\s*(\d{4})-(\d{2})-(\d{2})/i.exec(html)
         || /birthDate["'][^>]*content=["'](\d{4})-(\d{2})-(\d{2})/i.exec(html);
  if (b) {
    const nac = Date.UTC(Number(b[1]), Number(b[2]) - 1, Number(b[3]));
    const anos = (hoy - nac) / (365.25 * 864e5);
    if (anos > 15 && anos < 60) return Math.round(anos * 10) / 10;
  }
  const a = /\bAGE\b[\s\S]{0,160}?>\s*(\d{2})\s*</i.exec(html);
  if (a) { const n = Number(a[1]); if (n > 15 && n < 60) return n; }
  return null;
}

const MESES = { jan:0, feb:1, mar:2, apr:3, may:4, jun:5,
                jul:6, aug:7, sep:8, oct:9, nov:10, dec:11 };

// Cuantos meses lleva sin pelear: la fecha mas reciente del historial
// que ya haya pasado. Sherdog las escribe "Dec / 12 / 2026".
export function mesesSinPelear(html, hoy = Date.now()) {
  if (!html) return null;
  let ultima = null;
  for (const m of html.matchAll(/\b([A-Za-z]{3})[a-z]*\s*\/\s*(\d{1,2})\s*\/\s*(\d{4})\b/g)) {
    const mes = MESES[m[1].toLowerCase()];
    if (mes === undefined) continue;
    const t = Date.UTC(Number(m[3]), mes, Number(m[2]));
    if (t <= hoy && (ultima === null || t > ultima)) ultima = t;
  }
  if (ultima === null) return null;
  return Math.round((hoy - ultima) / (30.44 * 864e5));
}

/* ------------------------------------------------------------------ */
/*  Las cuentas                                                        */
/* ------------------------------------------------------------------ */

// La fuerza de un peleador en una escala donde el 0 es "del monton".
// Devuelve tambien cuanto nos fiamos (peso): con media ficha vacia, el
// numero que sale pesa poco y la pelea acaba cerca del 50/50.
export function fuerza(f) {
  if (!f) return null;
  let s = 0, peso = 0;
  const partes = [];
  const exp = (Number(f.v) || 0) + (Number(f.d) || 0);

  if (exp > 0) {
    // Cuanta menos experiencia, menos nos fiamos del record: un 1-0
    // contra un 0-1 no demuestra absolutamente nada.
    const fiab = Math.min(1, exp / 12);
    s += 2.2 * (tasa(f.v, f.d) - 0.5) * fiab;
    peso += fiab;
    partes.push(`${f.v}-${f.d}`);
  }

  if (f.forma && f.forma.length) {
    // Las ultimas pesan mas que las de hace tres anos.
    let num = 0, den = 0, w = 1;
    for (const r of f.forma.slice(0, 5)) { num += r * w; den += w; w *= 0.8; }
    const fiab = Math.min(1, f.forma.length / 4);
    s += 1.1 * (num / den - 0.5) * fiab;
    peso += fiab;
    partes.push("forma " + f.forma.slice(0, 5).map(r => r === 1 ? "V" : r === 0 ? "D" : "-").join(""));
  }

  // En MMA se cae rapido pasados los 34. Antes de eso no se toca nada.
  if (f.edad && f.edad >= 34) {
    const resta = Math.min(0.50, (f.edad - 33) * 0.10);
    s -= resta;
    partes.push(`${f.edad} años`);
  }

  // Oxido de ring. Solo a partir de dos anos parado, y con tope.
  if (f.meses && f.meses >= 24) {
    const resta = Math.min(0.35, (f.meses - 18) * 0.015);
    s -= resta;
    partes.push(`${f.meses} meses parado`);
  }

  return { s, peso, exp, partes };
}

// La probabilidad de que gane A, entre 0.18 y 0.82. No se baja de ahí
// ni aunque uno parezca un paquete: en MMA cualquiera noquea a cualquiera.
export function probabilidad({ rankA, rankB, recA, recB, fichaA, fichaB }) {
  let x = 0;
  let de = "nada";

  // Las fichas traen el record dentro; si solo nos pasan recA/recB (como
  // hacian las pruebas de antes), valen igual.
  const fa = fichaA || recA || null;
  const fb = fichaB || recB || null;

  const ra = valorRanking(rankA), rb = valorRanking(rankB);
  if (ra !== null && rb !== null) {
    // 8 puestos de diferencia ≈ 60/40. El campeón contra un #10, ≈ 70/30.
    x = (rb - ra) / 8 * 0.55;
    de = `ranking ${rankA} vs ${rankB}`;
  } else if (ra !== null || rb !== null) {
    // Uno esta en el ranking y el otro no. Aqui NO manda el ranking.
    //
    // "Sin ranking" no quiere decir malo: puede ser un recien llegado de
    // otra promotora. Fiandonos del ranking haciamos favorito a Daniel
    // Rodriguez (40 anos, #15) sobre Roberto Soldic (31, cuatro victorias
    // seguidas), que es justo al reves de lo que diria cualquiera.
    //
    // Asi que mandan los datos de Sherdog, y estar en el ranking solo
    // suma un pellizco, porque dice algo que el record no dice: contra
    // quien has peleado. Y cuanto mas arriba, mas pellizco.
    const ga = fuerza(fa), gb = fuerza(fb);
    if (ga && gb && ga.peso > 0 && gb.peso > 0) {
      const fiab = Math.min(1, (ga.peso + gb.peso) / 2);
      x = (ga.s - gb.s) * fiab + 0.35 * Math.tanh((ga.exp - gb.exp) / 12) * fiab;
      const bono = (16 - (ra !== null ? ra : rb)) / 16 * 0.45;
      x += ra !== null ? bono : -bono;
      de = `${ga.partes.join(", ")} vs ${gb.partes.join(", ")}` +
           ` (+ ranking ${rankA || rankB} de ${ra !== null ? "A" : "B"})`;
    } else {
      // Sin ficha de Sherdog no queda mas remedio que el ranking, con el
      // peso bajo de siempre: al que no esta se le pone un 16.
      const a = ra === null ? 16 : ra, b = rb === null ? 16 : rb;
      x = (b - a) / 8 * 0.40;
      de = `ranking ${rankA || "sin ranking"} vs ${rankB || "sin ranking"}`;
    }
  } else {
    const ga = fuerza(fa), gb = fuerza(fb);
    if (ga && gb && (ga.peso > 0 || gb.peso > 0)) {
      const fiab = Math.min(1, (ga.peso + gb.peso) / 2);
      x = (ga.s - gb.s) * fiab;
      // El que lleva muchas mas peleas encima sabe cosas que el otro no.
      x += 0.35 * Math.tanh((ga.exp - gb.exp) / 12) * fiab;
      de = `${ga.partes.join(", ")} vs ${gb.partes.join(", ")}`;
    } else if (ga || gb) {
      // De uno sabemos y del otro no. No se puede dejar en 50/50, porque
      // entonces un peleador con cinco victorias seguidas se pagaria igual
      // que el que debuta. Pero tampoco se le puede dar toda la ventaja:
      // que no salga en Sherdog puede ser que sea un don nadie, o puede
      // ser que no hayamos sabido encontrarlo, y si nos pasamos de listos
      // regalamos una cuota alta a alguien que resulta ser bueno.
      //
      // Asi que se le da la mitad de la ventaja que le tocaria. Y el
      // termino de experiencia no se toca: "no lo encuentro" no quiere
      // decir "no ha peleado nunca".
      const g = ga || gb;
      const signo = ga ? 1 : -1;
      x = signo * g.s * Math.min(1, g.peso / 2) * 0.6;
      const quien = ga ? "A" : "B";
      de = `solo sé de ${quien} (${g.partes.join(", ")}); del otro, nada`;
    }
  }

  const p = Math.min(0.82, Math.max(0.18, sigmoide(x)));
  return { p, de };
}

// Si TODAS las peleas de una velada vienen de una fuente que la casa no
// cubre, es que no la va a cotizar nadie y le ponemos cuota ya. En la
// duda (un ext_id que falta, o un prefijo nuevo que no conocemos) se
// espera: inventar una cuota de mas no se puede deshacer, y esperar si.
export function nadieLaCotiza(peleas, cubre = CUBRE) {
  const ps = peleas || [];
  if (!ps.length) return false;
  return ps.every(p => p.ext_id && !cubre.some(pre => String(p.ext_id).startsWith(pre)));
}

// De probabilidad a cuota, metiendo el margen de la casa.
export function cuotaDe(p) {
  const c = 1 / (p * (1 + MARGEN));
  return Math.max(1.05, Math.round(c * 100) / 100);
}

/* ------------------------------------------------------------------ */
/*  Sherdog: la ficha del peleador                                     */
/* ------------------------------------------------------------------ */
const sinTildes = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const llaveNombre = t => sinTildes(t).toLowerCase().replace(/[^a-z ]/g, " ")
  .replace(/\b(jr|sr|ii|iii)\b/g, " ").split(/\s+/).filter(Boolean).join(" ");

const cache = new Map();
let miradas = 0;

async function fichaSherdog(nombre) {
  const clave = llaveNombre(nombre);
  if (!clave || clave.split(" ").length < 2) return null;
  if (cache.has(clave)) return cache.get(clave);
  if (miradas >= TOPE_SHERDOG) { log(`    sherdog: tope alcanzado, no miro ${nombre}`); return null; }
  miradas++;
  let ficha = null;
  try {
    const busca = await bajar("https://www.sherdog.com/stats/fightfinder?SearchTxt=" +
      encodeURIComponent(sinTildes(nombre)));
    let ruta = null;
    if (busca) for (const m of busca.matchAll(/href="(\/fighter\/[^"]+)"[^>]*>([^<]{2,60})</g))
      if (llaveNombre(m[2]) === clave) { ruta = m[1]; break; }
    if (!ruta) log(`    sherdog: nadie se llama exactamente ${nombre}`);
    else {
      await new Promise(r => setTimeout(r, 500));
      const html = await bajar("https://www.sherdog.com" + ruta);
      // comprobamos que la ficha es de quien creemos, como en cartel.mjs
      const t = html && /<h1[^>]*>([\s\S]{0,120}?)<\/h1>/i.exec(html);
      const suyo = t ? llaveNombre(t[1].replace(/<[^>]*>/g, " ")) : "";
      if (suyo && suyo !== clave) log(`    sherdog: la ficha era de "${suyo}". Lo dejo.`);
      else if (html) {
        const rec = recordDe(html);
        ficha = { v: rec ? rec.v : null, d: rec ? rec.d : null,
                  forma: formaDe(html), edad: edadDe(html), meses: mesesSinPelear(html) };
        // Si no sale ni el record, la ficha no sirve de nada.
        if (rec === null && !ficha.forma) ficha = null;
      }
    }
  } catch (e) { log(`    sherdog falló con ${nombre}: ${String(e.message || e).slice(0, 80)}`); }
  await new Promise(r => setTimeout(r, 500));
  cache.set(clave, ficha);
  log(`    sherdog ${nombre} → ` + (ficha
    ? `${ficha.v ?? "?"}-${ficha.d ?? "?"} · forma ${ficha.forma ? ficha.forma.map(r => r === 1 ? "V" : r === 0 ? "D" : "-").join("") : "no leída"}` +
      ` · edad ${ficha.edad ?? "no leída"} · ${ficha.meses ?? "?"} meses desde la última`
    : "sin ficha"));
  return ficha;
}

/* ------------------------------------------------------------------ */
/*  El trabajo                                                         */
/* ------------------------------------------------------------------ */
if (process.env.NODE_ENV === "test") { /* las pruebas solo quieren las funciones */ }
else {
  log(SECO ? "=== EN SECO: no escribo nada ===" : "=== DE VERDAD: escribo en la base de datos ===");

  // Seguro. La ventana corta es lo que impide inventar cuotas donde la
  // casa todavia va a poner las suyas (ver el comentario de DIAS arriba).
  // Ampliarla esta bien para probar en seco, pero en una pasada de verdad
  // haria dano, asi que aqui se planta.
  if (!SECO && DIAS > 10) {
    console.error(`No sigo: DIAS_ESTIMA=${DIAS} en una pasada de verdad.`);
    console.error("Una ventana larga rellena de cuota inventada peleas que la casa");
    console.error("todavía va a cotizar, y el que apueste pronto se lleva una ventaja");
    console.error("regalada. En seco la ventana ya se abre sola, sin tocar nada.");
    process.exit(1);
  }

  const ahora = Date.now();
  const hasta = new Date(ahora + Math.max(DIAS, VISTA) * 864e5).toISOString();
  const desde = new Date(ahora - 6 * 36e5).toISOString();   // 6 h de margen

  const eventos = await sb(`eventos?select=id,nombre,fecha,peleas(id,a_nombre,b_nombre,` +
    `cuota_a,cuota_b,a_record,b_record,res_ganador,ext_id)&fecha=gte.${desde}&fecha=lte.${hasta}&order=fecha`);

  let puestas = 0, saltadas = 0, esperando = 0;
  // Para saber, de un vistazo en el registro, si algun campo nuevo no se
  // esta leyendo en ninguna ficha (que seria senal de que han cambiado la web).
  const leidos = { fichas: 0, forma: 0, edad: 0, meses: 0 };

  for (const ev of eventos) {
    const dias = Math.round((new Date(ev.fecha).getTime() - ahora) / 864e5);
    const cubierta = !nadieLaCotiza(ev.peleas);
    const sin = (ev.peleas || []).filter(p =>
      p.res_ganador !== "NC" && !(Number(p.cuota_a) > 1 && Number(p.cuota_b) > 1));

    if (!sin.length) { log(`\n${ev.nombre} (en ${dias} días): todas con cuota, nada que hacer`); continue; }

    if (cubierta && dias > DIAS) {
      log(`\n${ev.nombre} (en ${dias} días): ${sin.length} sin cuota, pero la casa todavía` +
          ` puede ponerlas. Espero a que falten ${DIAS} días.`);
      esperando += sin.length;
      continue;
    }

    log(`\n${ev.nombre} (en ${dias} días): ${sin.length} sin cuota de ${(ev.peleas || []).length}` +
        (cubierta ? "" : " · nadie la cotiza, le pongo cuota ya"));

    for (const p of sin) {
      let fA = null, fB = null;
      if (valorRanking(p.a_record) === null || valorRanking(p.b_record) === null) {
        fA = await fichaSherdog(p.a_nombre);
        fB = await fichaSherdog(p.b_nombre);
        for (const f of [fA, fB]) {
          if (!f) continue;
          leidos.fichas++;
          if (f.forma) leidos.forma++;
          if (f.edad)  leidos.edad++;
          if (f.meses !== null && f.meses !== undefined) leidos.meses++;
        }
      }
      const { p: prob, de } = probabilidad(
        { rankA: p.a_record, rankB: p.b_record, fichaA: fA, fichaB: fB });
      const ca = cuotaDe(prob), cb = cuotaDe(1 - prob);

      log(`  ${p.a_nombre} vs ${p.b_nombre} → ${ca} / ${cb}   (por ${de})`);
      if (SECO) { saltadas++; continue; }
      await sb(`peleas?id=eq.${p.id}`, { method: "PATCH",
        body: JSON.stringify({ cuota_a: ca, cuota_b: cb, fuente: "estimada" }) });
      puestas++;
    }
  }

  // El aviso de creditos de The Odds API. Lo da este robot y no sync.mjs
  // porque este va el ultimo: si se pone rojo, no deja a nadie sin hacer
  // su trabajo, y GitHub manda el correo igual.
  try {
    const quedan = Number(await readFile("creditos.txt", "utf8"));
    if (Number.isFinite(quedan) && quedan < CREDITOS_MIN) {
      log(`\n================ AVISO ================`);
      log(`Quedan ${quedan} créditos en The Odds API (el aviso salta por debajo de ${CREDITOS_MIN}).`);
      log(`Cuando lleguen a cero, las cuotas de las casas dejan de actualizarse`);
      log(`hasta el dia 1, y casi todo pasaria a ser cuota estimada.`);
      log(`Opciones: subir de plan, bajar las pasadas, o quitar la region "us".`);
      log(`Todo el trabajo de esta pasada SI se ha hecho: esto es solo el aviso.`);
      process.exitCode = 1;
    }
  } catch (e) {}

  if (leidos.fichas) {
    log(`\nFichas de Sherdog leídas: ${leidos.fichas} · con forma: ${leidos.forma}` +
        ` · con edad: ${leidos.edad} · con fecha de última pelea: ${leidos.meses}`);
    if (!leidos.forma) log("  OJO: no se ha podido leer la forma de NINGUNA ficha. Revisar el lector.");
    if (!leidos.edad)  log("  OJO: no se ha podido leer la edad de NINGUNA ficha. Revisar el lector.");
  }

  if (miradas >= TOPE_SHERDOG)
    log(`\n  OJO: se ha tocado el tope de ${TOPE_SHERDOG} fichas de Sherdog. A partir de ahí` +
        ` se ha estimado a ciegas. Si esto se repite, hay que subir TOPE_SHERDOG.`);

  log(`\nResumen: ${puestas} peleas con cuota nueva` +
      (SECO ? ` (${saltadas} se habrían puesto)` : "") +
      (esperando ? ` · ${esperando} esperando a que la casa las cotice` : "") +
      ` · fichas pedidas a Sherdog: ${miradas} (tope ${TOPE_SHERDOG})`);
}
