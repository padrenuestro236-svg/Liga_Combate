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
//   2. Si no, el récord (victorias-derrotas) que publica Sherdog.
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
const DIAS   = Number(process.env.DIAS_ESTIMA || 4);
// El margen de la casa. 0.06 = 6%, que es lo normal en una casa real.
const MARGEN = Number(process.env.MARGEN || 0.06);
// Tope de consultas a Sherdog por pasada, para no abusar de su web.
const TOPE_SHERDOG = Number(process.env.TOPE_SHERDOG || 30);

// Por debajo de estos creditos restantes en The Odds API, este robot se
// pone en rojo al terminar para que GitHub mande un correo con margen.
const CREDITOS_MIN = Number(process.env.CREDITOS_MIN || 100);

import { readFile } from "node:fs/promises";

if (!URL_SB || !KEY_SB) { console.error("Faltan credenciales de Supabase"); process.exit(1); }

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
/*  Las cuentas                                                        */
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

// La probabilidad de que gane A, entre 0.18 y 0.82. No se baja de ahí
// ni aunque uno parezca un paquete: en MMA cualquiera noquea a cualquiera.
export function probabilidad({ rankA, rankB, recA, recB }) {
  let x = 0;
  let de = "nada";

  const ra = valorRanking(rankA), rb = valorRanking(rankB);
  if (ra !== null && rb !== null) {
    // 8 puestos de diferencia ≈ 60/40. El campeón contra un #10, ≈ 70/30.
    x = (rb - ra) / 8 * 0.55;
    de = `ranking ${rankA} vs ${rankB}`;
  } else if (ra !== null || rb !== null) {
    // Uno está en el ranking y el otro no. Eso dice algo, pero menos:
    // al que no está se le pone un 16 y se baja el peso.
    const a = ra === null ? 16 : ra, b = rb === null ? 16 : rb;
    x = (b - a) / 8 * 0.40;
    de = `ranking ${rankA || "sin ranking"} vs ${rankB || "sin ranking"}`;
  } else if (recA && recB) {
    const ta = tasa(recA.v, recA.d), tb = tasa(recB.v, recB.d);
    const expA = recA.v + recA.d, expB = recB.v + recB.d;
    // Cuanta menos experiencia tienen los dos, menos nos fiamos del
    // récord: un 1-0 contra un 0-1 no demuestra absolutamente nada.
    const fiabilidad = Math.min(1, (expA + expB) / 20);
    x = (2.2 * (ta - tb) + 0.35 * Math.tanh((expA - expB) / 12)) * fiabilidad;
    de = `récord ${recA.v}-${recA.d} vs ${recB.v}-${recB.d}`;
  }

  const p = Math.min(0.82, Math.max(0.18, sigmoide(x)));
  return { p, de };
}

// De probabilidad a cuota, metiendo el margen de la casa.
export function cuotaDe(p) {
  const c = 1 / (p * (1 + MARGEN));
  return Math.max(1.05, Math.round(c * 100) / 100);
}

/* ------------------------------------------------------------------ */
/*  Sherdog: el récord                                                 */
/* ------------------------------------------------------------------ */
const sinTildes = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const llaveNombre = t => sinTildes(t).toLowerCase().replace(/[^a-z ]/g, " ")
  .replace(/\b(jr|sr|ii|iii)\b/g, " ").split(/\s+/).filter(Boolean).join(" ");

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

const cache = new Map();
let miradas = 0;

async function recordSherdog(nombre) {
  const clave = llaveNombre(nombre);
  if (!clave || clave.split(" ").length < 2) return null;
  if (cache.has(clave)) return cache.get(clave);
  if (miradas >= TOPE_SHERDOG) return null;
  miradas++;
  let rec = null;
  try {
    const busca = await bajar("https://www.sherdog.com/stats/fightfinder?SearchTxt=" +
      encodeURIComponent(sinTildes(nombre)));
    let ficha = null;
    if (busca) for (const m of busca.matchAll(/href="(\/fighter\/[^"]+)"[^>]*>([^<]{2,60})</g))
      if (llaveNombre(m[2]) === clave) { ficha = m[1]; break; }
    if (!ficha) log(`    sherdog: nadie se llama exactamente ${nombre}`);
    else {
      await new Promise(r => setTimeout(r, 500));
      const html = await bajar("https://www.sherdog.com" + ficha);
      // comprobamos que la ficha es de quien creemos, como en cartel.mjs
      const t = html && /<h1[^>]*>([\s\S]{0,120}?)<\/h1>/i.exec(html);
      const suyo = t ? llaveNombre(t[1].replace(/<[^>]*>/g, " ")) : "";
      if (suyo && suyo !== clave) log(`    sherdog: la ficha era de "${suyo}". Lo dejo.`);
      else rec = recordDe(html);
    }
  } catch (e) { log(`    sherdog falló con ${nombre}: ${String(e.message || e).slice(0, 80)}`); }
  await new Promise(r => setTimeout(r, 500));
  cache.set(clave, rec);
  log(`    sherdog ${nombre} → ${rec ? rec.v + "-" + rec.d : "sin récord"}`);
  return rec;
}

/* ------------------------------------------------------------------ */
/*  El trabajo                                                         */
/* ------------------------------------------------------------------ */
if (process.env.NODE_ENV === "test") { /* las pruebas solo quieren las funciones */ }
else {
  log(SECO ? "=== EN SECO: no escribo nada ===" : "=== DE VERDAD: escribo en la base de datos ===");

  const ahora = Date.now();
  const hasta = new Date(ahora + DIAS * 864e5).toISOString();
  const desde = new Date(ahora - 6 * 36e5).toISOString();   // 6 h de margen

  const eventos = await sb(`eventos?select=id,nombre,fecha,peleas(id,a_nombre,b_nombre,` +
    `cuota_a,cuota_b,a_record,b_record,res_ganador)&fecha=gte.${desde}&fecha=lte.${hasta}&order=fecha`);

  let puestas = 0, saltadas = 0;

  for (const ev of eventos) {
    const dias = Math.round((new Date(ev.fecha).getTime() - ahora) / 864e5);
    const sin = (ev.peleas || []).filter(p =>
      p.res_ganador !== "NC" && !(Number(p.cuota_a) > 1 && Number(p.cuota_b) > 1));
    if (!sin.length) { log(`\n${ev.nombre} (en ${dias} días): todas con cuota, nada que hacer`); continue; }

    log(`\n${ev.nombre} (en ${dias} días): ${sin.length} sin cuota de ${(ev.peleas || []).length}`);

    for (const p of sin) {
      let recA = null, recB = null;
      if (valorRanking(p.a_record) === null || valorRanking(p.b_record) === null) {
        recA = await recordSherdog(p.a_nombre);
        recB = await recordSherdog(p.b_nombre);
      }
      const { p: prob, de } = probabilidad(
        { rankA: p.a_record, rankB: p.b_record, recA, recB });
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

  log(`\nResumen: ${puestas} peleas con cuota nueva` +
      (SECO ? ` (${saltadas} se habrían puesto)` : "") +
      ` · consultas a Sherdog: ${miradas} (tope ${TOPE_SHERDOG})`);
}
