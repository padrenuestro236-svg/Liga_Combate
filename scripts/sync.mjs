// =====================================================================
//  Liga Combate — robot de carteleras y cuotas
//  Se ejecuta solo desde GitHub Actions cada pocas horas.
//
//  Qué hace:
//   1. Pregunta a The Odds API por los combates de MMA y boxeo.
//   2. Agrupa los combates en veladas (cards) por cercanía en el tiempo.
//   3. Crea las veladas y peleas nuevas, y refresca las cuotas abiertas.
//   4. Si un combate desaparece del feed varias pasadas seguidas, lo anula
//      (devuelve el dinero de quien hubiera apostado).
//
//  Qué NO hace todavía: resolver resultados. Eso va aparte.
// =====================================================================

import { writeFile } from "node:fs/promises";

const SUPABASE_URL  = process.env.SUPABASE_URL;
const SERVICE_KEY   = process.env.SUPABASE_SERVICE_KEY;
const ODDS_KEY      = process.env.ODDS_API_KEY;
// Regiones de casas de apuestas que se consultan.
// "eu" sola dejaba fuera a las casas americanas, que son justo las que
// cotizan las preliminares de UFC con semanas de antelacion. Con "eu,us"
// se cubren muchas mas peleas con cuota de verdad, y hace falta estimar
// muchas menos.
// OJO AL COSTE: The Odds API cobra un credito por region y mercado en
// cada consulta. Con una region era 1 credito por pasada (~120 al mes);
// con dos son 2 (~240 al mes). Si algun dia se agotan, el robot deja de
// traer cuotas: mirar la linea "creditos restantes" de este registro.
// Se probo a pedir tambien la region "uk" por si de ahi salian las cuotas
// del WOW. No salio ninguna: ese servicio no cotiza el WOW en ninguna
// region. Como cada region extra gasta un credito por tirada, volvemos a
// dos. Si algun dia hace falta, se pone ODDS_REGION sin tocar el codigo.
const REGION        = process.env.ODDS_REGION || "eu,us";
const AUSENCIAS_MAX = Number(process.env.AUSENCIAS_MAX || 3);
const PREFIJO       = "oddsapi:";
const HUECO_HORAS   = 8;        // separación que parte una velada en dos
const DIAS_VISTA    = Number(process.env.DIAS_VISTA || 45);
// Cuántas casas tienen que ofrecer un combate para considerarlo real.
// Los combates de verdad los cotizan 10-15 casas; los inventados ("¿y si
// pelearan McGregor y Masvidal?") solo los abren una o dos.
const MIN_CASAS     = Number(process.env.MIN_CASAS || 5);
// Para una pelea que YA esta en nuestra cartelera no hace falta exigir
// tantas casas: que exista no nos lo tiene que demostrar el mercado, nos
// lo ha dicho la UFC o Sherdog. Esto es lo que permite cotizar el WOW,
// que lo ofrecen dos o tres casas y nunca llegaba a cinco.
const MIN_CASAS_NUESTRA = Number(process.env.MIN_CASAS_NUESTRA || 2);
const SECO          = process.env.DRY_RUN === "1";

// Deportes que se traen de la API.
// Solo MMA (UFC y demás). Para añadir boxeo, deja la línea así:
//   const GRUPOS = ["Mixed Martial Arts", "Boxing"];
const GRUPOS = ["Mixed Martial Arts"];

/* ---------------- utilidades ---------------- */
const log = (...a) => console.log(...a);

// Comparar cuotas en céntimos enteros: 1.65 - 1.60 en coma flotante da
// 0.04999999999999982 y se escapaba de cualquier umbral de 0.05.
export const CENTIMOS_MIN = 2;
export function movida(nueva, vieja) {
  const a = Math.round(Number(nueva) * 100);
  const b = Math.round(Number(vieja || 0) * 100);
  return Math.abs(a - b) >= CENTIMOS_MIN;
}

export function mediana(xs) {
  const v = xs.filter(n => Number.isFinite(n) && n > 1).sort((a, b) => a - b);
  if (!v.length) return null;
  const m = Math.floor(v.length / 2);
  const x = v.length % 2 ? v[m] : (v[m - 1] + v[m]) / 2;
  return Math.round(x * 100) / 100;
}

// "sáb 12 dic" en hora de Madrid, para nombrar veladas nuevas
export function etiquetaFecha(iso) {
  const f = new Intl.DateTimeFormat("es-ES", {
    timeZone: "Europe/Madrid", weekday: "short", day: "numeric", month: "short"
  });
  return f.format(new Date(iso)).replace(/\./g, "");
}

export function claveDia(iso) {
  return new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Madrid" })
    .format(new Date(iso));   // AAAA-MM-DD
}

// "Roque Conceição" y "Roque Conceicao" son el mismo tío
export function norm(s) {
  return String(s || "").normalize("NFD").replace(/\p{Diacritic}/gu, "")
    .toLowerCase().replace(/[^a-z0-9ñ ]/g, " ").replace(/\s+/g, " ").trim();
}
// "Jr.", "Sr." y los numeritos de los dinastías NO son apellidos. The Odds
// API escribe "Steve Garcia Jr." y la base de datos "Steve García": si nos
// quedamos con la última palabra, el apellido sale "jr", no empareja con
// nada y acabamos con la misma pelea duplicada en dos veladas distintas.
const SUFIJOS = new Set(["jr", "jnr", "sr", "snr", "ii", "iii", "iv", "junior", "senior"]);
export function apellido(s) {
  const t = norm(s).split(" ").filter(x => x && !SUFIJOS.has(x));
  return t[t.length - 1] || "";
}
// El nombre completo, también sin sufijos: "Steve Garcia Jr." y
// "Steve Garcia" son el mismo señor.
const sinSufijo = s => norm(s).split(" ").filter(x => x && !SUFIJOS.has(x)).join(" ");
export function mismaPelea(p, a, b) {
  const pa = sinSufijo(p.a_nombre), pb = sinSufijo(p.b_nombre),
        na = sinSufijo(a), nb = sinSufijo(b);
  if ((pa === na && pb === nb) || (pa === nb && pb === na)) return true;
  // Los feeds escriben los nombres de pila como les da la gana ("Sergei"/"Sergey",
  // "Christopher"/"Chris"), pero el apellido suele coincidir.
  const qa = apellido(p.a_nombre), qb = apellido(p.b_nombre), ra = apellido(a), rb = apellido(b);
  if (!qa || !qb || qa === qb) return false;
  return (qa === ra && qb === rb) || (qa === rb && qb === ra);
}

/* ---------------- agrupar combates en veladas ----------------
   The Odds API devuelve cada combate suelto. Una velada es un grupo de
   combates seguidos: si entre uno y el siguiente hay más de 8 horas,
   es otra velada. Así un UFC que cruza la medianoche en España no se
   parte en dos. */
export function agruparEnVeladas(bouts, huecoHoras = HUECO_HORAS) {
  // Primero por deporte: un combate de boxeo y uno de MMA la misma noche
  // NO son la misma velada, por mucho que caigan a la misma hora.
  const porDeporte = new Map();
  for (const b of bouts) {
    if (!porDeporte.has(b.deporte)) porDeporte.set(b.deporte, []);
    porDeporte.get(b.deporte).push(b);
  }

  const grupos = [];
  for (const [deporte, lista] of porDeporte) {
    const orden = [...lista].sort((a, b) => new Date(a.inicio) - new Date(b.inicio));
    let actual = null;
    for (const b of orden) {
      const t = new Date(b.inicio).getTime();
      if (!actual || (t - actual.fin) > huecoHoras * 3600e3) {
        actual = { deporte, titulo: b.titulo, inicio: b.inicio, fin: t, bouts: [] };
        grupos.push(actual);
      }
      actual.fin = Math.max(actual.fin, t);
      actual.bouts.push(b);
    }
  }

  // Dos bloques del mismo deporte y el mismo día comparten identificador.
  // Si empiezan con pocas horas de diferencia son la misma velada y se juntan;
  // si no (una de madrugada y otra de noche), se les da identificador propio.
  const porId = new Map();
  for (const g of grupos) {
    const base = PREFIJO + g.deporte + "|" + claveDia(g.inicio);
    let id = base, n = 1;
    while (porId.has(id)) {
      const otra = porId.get(id);
      const horas = Math.abs(new Date(g.inicio) - new Date(otra.fecha)) / 3600e3;
      if (horas <= 12) break;        // misma velada: se funden
      id = base + "#" + (++n);       // velada distinta el mismo día
    }
    const ya = porId.get(id);
    if (ya) { ya.bouts.push(...g.bouts); continue; }
    porId.set(id, {
      extId: id,
      deporte: g.deporte,
      disciplina: g.deporte.includes("boxing") ? "boxeo" : "mma",
      nombre: (g.deporte.includes("boxing") ? "Boxeo · " : "MMA · ") + etiquetaFecha(g.inicio),
      promotora: g.titulo || (g.deporte.includes("boxing") ? "Boxeo" : "MMA"),
      fecha: g.inicio,          // cierre de apuestas: primer combate
      bouts: [...g.bouts]
    });
  }
  return [...porId.values()].sort((a, b) => new Date(a.fecha) - new Date(b.fecha));
}

// Las casas abren mercados hipotéticos ("¿y si pelea X contra Y?") que el feed
// devuelve como si fueran combates. Se detectan porque un mismo luchador
// aparece dos veces la misma noche, cosa que no pasa en la vida real.
// No hay forma de saber cuál es el bueno, así que se quitan todos y se avisa.
export function limpiaDuplicados(v) {
  const veces = new Map();
  for (const b of v.bouts) for (const n of [apellido(b.a), apellido(b.b)])
    veces.set(n, (veces.get(n) || 0) + 1);
  const repetidos = new Set([...veces].filter(([, n]) => n > 1).map(([n]) => n));
  if (!repetidos.size) return v;
  const buenos = v.bouts.filter(b => !repetidos.has(apellido(b.a)) && !repetidos.has(apellido(b.b)));
  const fuera = v.bouts.length - buenos.length;
  if (fuera) log(`  ! ${v.nombre}: ignoro ${fuera} combate(s) imposibles (alguien pelearía dos veces)`);
  return { ...v, bouts: buenos };
}

/* ---------------- The Odds API ---------------- */
// Cuando los creditos de The Odds API bajen de aqui, el robot termina su
// trabajo y DESPUES se pone en rojo a proposito, para que GitHub mande un
// correo. Vale mas enterarse con margen que quedarse sin cuotas un dia 20
// y no saber por que.
const CREDITOS_MIN = Number(process.env.CREDITOS_MIN || 100);
let creditos = null;

async function odds(path, params = {}) {
  const u = new URL("https://api.the-odds-api.com/v4" + path);
  u.searchParams.set("apiKey", ODDS_KEY);
  for (const [k, v] of Object.entries(params)) u.searchParams.set(k, v);
  const r = await fetch(u);
  if (!r.ok) throw new Error(`Odds API ${path} → ${r.status} ${await r.text()}`);
  const quedan = Number(r.headers.get("x-requests-remaining"));
  if (Number.isFinite(quedan)) creditos = quedan;
  log(`  créditos restantes: ${r.headers.get("x-requests-remaining") ?? "?"}`);
  return r.json();
}

export function boutDesdeEvento(ev, minCasas = MIN_CASAS) {
  const precios = {};                     // nombre -> [cuotas]
  let casas = 0;
  for (const bk of ev.bookmakers || []) {
    const m = (bk.markets || []).find(x => x.key === "h2h");
    if (!m) continue;
    casas++;
    for (const o of m.outcomes || []) {
      (precios[o.name] = precios[o.name] || []).push(Number(o.price));
    }
  }
  if (casas < minCasas) return null;      // mercado de fantasía, fuera
  const cuotaA = mediana(precios[ev.home_team] || []);
  const cuotaB = mediana(precios[ev.away_team] || []);
  const empate = mediana(precios["Draw"] || []);
  if (!cuotaA || !cuotaB) return null;    // sin mercado utilizable
  return {
    extId: PREFIJO + ev.id,
    deporte: ev.sport_key,
    titulo: ev.sport_title,
    inicio: ev.commence_time,
    a: ev.home_team, b: ev.away_team,
    cuotaA, cuotaB, cuotaX: empate
  };
}

/* ---------------- Supabase (PostgREST) ---------------- */
async function db(path, { method = "GET", body, prefer } = {}) {
  const r = await fetch(SUPABASE_URL + "/rest/v1" + path, {
    method,
    headers: {
      apikey: SERVICE_KEY,
      Authorization: "Bearer " + SERVICE_KEY,
      "Content-Type": "application/json",
      ...(prefer ? { Prefer: prefer } : {})
    },
    body: body ? JSON.stringify(body) : undefined
  });
  if (!r.ok) throw new Error(`Supabase ${method} ${path} → ${r.status} ${await r.text()}`);
  const t = await r.text();
  return t ? JSON.parse(t) : null;
}

/* ---------------- el trabajo ---------------- */
export async function sincronizar() {
  if (!SUPABASE_URL || !SERVICE_KEY || !ODDS_KEY)
    throw new Error("Faltan SUPABASE_URL, SUPABASE_SERVICE_KEY u ODDS_API_KEY.");

  // 1. deportes que nos interesan (esta llamada no gasta créditos)
  const deportes = (await odds("/sports/", { all: "true" }))
    .filter(s => GRUPOS.includes(s.group) && s.active !== false)
    .map(s => s.key);
  log("deportes:", deportes.join(", ") || "(ninguno activo)");

  // 2. combates con cuotas
  //    Se cargan antes nuestras peleas para saber cuales son "nuestras".
  const peleasDb  = await db("/peleas?select=id,ext_id,evento_id,a_nombre,b_nombre,cuota_a,cuota_b,cuota_x,res_ganador,ausencias,fuente");
  const nuestra = ev => peleasDb.some(p => !p.res_ganador && mismaPelea(p, ev.home_team, ev.away_team));

  const bouts = []; let descartados = 0, rescatados = 0;
  const muestraDesc = [];
  for (const key of deportes) {
    let evs = [];
    try {
      evs = await odds(`/sports/${key}/odds/`, {
        regions: REGION, markets: "h2h", oddsFormat: "decimal"
      });
    } catch (e) { log("  aviso:", e.message); continue; }
    for (const ev of evs) {
      let b = boutDesdeEvento(ev);
      if (!b && nuestra(ev)) {
        b = boutDesdeEvento(ev, MIN_CASAS_NUESTRA);
        if (b) { rescatados++; log(`  cotiza con pocas casas, pero esta en nuestra cartelera: ${ev.home_team} vs ${ev.away_team}`); }
      }
      if (b) bouts.push(b);
      else {
        descartados++;
        if (muestraDesc.length < 20) {
          const casas = (ev.bookmakers || []).map(x => x.key).join(",") || "ninguna";
          muestraDesc.push(`${ev.home_team} vs ${ev.away_team} [${(ev.bookmakers||[]).length} casas: ${casas}]`);
        }
      }
    }
  }
  log(`combates con mercado real: ${bouts.length}`);
  if (rescatados) log(`  (${rescatados} rescatados por estar ya en nuestra cartelera)`);
  if (descartados) {
    log(`  (${descartados} descartados: menos de ${MIN_CASAS} casas los ofrecen, suelen ser combates inventados)`);
    for (const d of muestraDesc) log(`    descartado: ${d}`);
  }

  // Fuera lo que esté a más de DIAS_VISTA días: hay combates anunciados
  // con diez meses de antelación y no pintan nada en la liga todavía.
  const limite = Date.now() + DIAS_VISTA * 864e5;
  const lejanos = bouts.filter(b => new Date(b.inicio).getTime() > limite).length;
  const cercanos = bouts.filter(b => new Date(b.inicio).getTime() <= limite);
  if (lejanos) log(`  (${lejanos} combates a más de ${DIAS_VISTA} días, los dejo para más adelante)`);
  bouts.length = 0; bouts.push(...cercanos);
  if (!bouts.length) { log("nada que hacer"); return; }

  // 3. estado actual en la base de datos
  const eventosDb = await db("/eventos?select=id,nombre,ext_id,fecha,nombre_manual");
  // peleasDb ya se cargo arriba, antes de filtrar por numero de casas
  const porExtEv  = new Map(eventosDb.filter(e => e.ext_id).map(e => [e.ext_id, e]));
  const porExtPe  = new Map(peleasDb.filter(p => p.ext_id).map(p => [p.ext_id, p]));
  const porEvId   = new Map(eventosDb.map(e => [e.id, e]));

  const veladas = agruparEnVeladas(bouts).map(limpiaDuplicados);
  log(`veladas detectadas: ${veladas.length}`);

  let nuevasV = 0, nuevasP = 0, cambios = 0;
  const vistos = new Set();

  for (const v of veladas) {
    // --- ¿alguno de estos combates ya está en la base de datos?
    //     Puede estar por ext_id (lo metió el robot) o metido a mano por ti.
    const resueltos = [];     // {bout, pelea|null}
    for (const b of v.bouts) {
      let p = porExtPe.get(b.extId);
      if (!p) {
        // adopción: misma pareja de nombres, sin resolver, en fecha cercana
        p = peleasDb.find(x =>
          !x.res_ganador && !porExtPe.has(b.extId) &&
          (!x.ext_id || !x.ext_id.startsWith(PREFIJO)) &&
          mismaPelea(x, b.a, b.b) &&
          Math.abs(new Date((porEvId.get(x.evento_id) || {}).fecha || 0) - new Date(b.inicio)) < 3 * 864e5
        );
        if (p) {
          if (!SECO) await db(`/peleas?id=eq.${p.id}`, { method: "PATCH", body: { ext_id: b.extId } });
          p.ext_id = b.extId; porExtPe.set(b.extId, p);
          log(`  = adoptada la que ya tenías: ${p.a_nombre} vs ${p.b_nombre}`);
        }
      }
      resueltos.push({ b, p: p || null });
      if (p) vistos.add(b.extId);
    }

    // --- la velada. Manda dónde viven ya los combates, no el identificador:
    // dos veladas del mismo día comparten identificador y se confundían.
    let ev = null;
    const cuenta = {};
    for (const r of resueltos) if (r.p) cuenta[r.p.evento_id] = (cuenta[r.p.evento_id] || 0) + 1;
    const mayoritario = Object.entries(cuenta).sort((a, b) => b[1] - a[1])[0];
    if (mayoritario) {
      ev = porEvId.get(mayoritario[0]);
      if (ev) log(`  = velada existente: ${ev.nombre} (${mayoritario[1]} de sus combates)`);
    }
    if (!ev) ev = porExtEv.get(v.extId) || null;
    if (!v.bouts.length) continue;
    if (!ev) {
      if (SECO) {
        log(`  [seco] velada nueva: ${v.nombre} (${v.bouts.length} combates, ${v.fecha})`);
        for (const r of resueltos) if (!r.p) log(`  [seco]     + ${r.b.a} vs ${r.b.b}  ${r.b.cuotaA}/${r.b.cuotaB}`);
        continue;
      }
      const [creado] = await db("/eventos", {
        method: "POST", prefer: "return=representation",
        body: [{ nombre: v.nombre, promotora: v.promotora, disciplina: v.disciplina,
                 fecha: v.fecha, lugar: "", ext_id: v.extId }]
      });
      ev = creado; porExtEv.set(v.extId, ev); porEvId.set(ev.id, ev); nuevasV++;
      log(`  + velada: ${v.nombre}`);
    } else if (ev.ext_id === v.extId &&
               new Date(ev.fecha).getTime() !== new Date(v.fecha).getTime()) {
      if (!SECO) await db(`/eventos?id=eq.${ev.id}`, { method: "PATCH", body: { fecha: v.fecha } });
      log(`  ~ hora de ${ev.nombre} → ${v.fecha}`);
    }

    // --- los combates
    for (const { b, p } of resueltos) {
      vistos.add(b.extId);
      if (!p) {
        if (SECO) { log(`  [seco] crearía ${b.a} vs ${b.b}`); continue; }
        await db("/peleas", { method: "POST", body: [{
          evento_id: ev.id, a_nombre: b.a, b_nombre: b.b, categoria: "",
          cuota_a: b.cuotaA, cuota_b: b.cuotaB, cuota_x: b.cuotaX,
          fuente: "casa", ext_id: b.extId
        }]});
        nuevasP++; log(`  + ${b.a} vs ${b.b} (${b.cuotaA} / ${b.cuotaB})`);
        continue;
      }
      if (p.res_ganador) continue;

      // las cuotas van por nombre, no por posición: el feed puede darles la vuelta
      const mapa = {};
      mapa[norm(b.a)] = b.cuotaA; mapa[norm(b.b)] = b.cuotaB;
      const nuevaA = mapa[norm(p.a_nombre)], nuevaB = mapa[norm(p.b_nombre)];
      const parche = {};
      if (nuevaA && movida(nuevaA, p.cuota_a)) parche.cuota_a = nuevaA;
      if (nuevaB && movida(nuevaB, p.cuota_b)) parche.cuota_b = nuevaB;
      if (b.cuotaX && movida(b.cuotaX, p.cuota_x)) parche.cuota_x = b.cuotaX;
      if (Number(p.ausencias) > 0) parche.ausencias = 0;
      // Si la cuota la habiamos estimado nosotros y ahora llega la de
      // verdad, deja de ser estimada: fuera la etiqueta.
      if ((parche.cuota_a || parche.cuota_b) && p.fuente === "estimada") parche.fuente = "casa";
      if (Object.keys(parche).length) {
        if (!SECO) await db(`/peleas?id=eq.${p.id}`, { method: "PATCH", body: parche });
        Object.assign(p, parche);
        if (parche.cuota_a || parche.cuota_b) {
          cambios++; log(`  ~ ${p.a_nombre} vs ${p.b_nombre}: ${p.cuota_a} / ${p.cuota_b}`);
        }
      }
    }
  }

  // 4. combates que ya no están en el feed
  let anulados = 0, sospechosos = 0;
  for (const p of peleasDb) {
    if (!p.ext_id || !p.ext_id.startsWith(PREFIJO)) continue;  // los tuyos a mano, en paz
    if (p.res_ganador) continue;
    if (vistos.has(p.ext_id)) continue;
    // Una pelea ya disputada desaparece del listado de las casas porque ya se
    // ha peleado, no porque se haya caído del cartel. Si su velada ya empezó,
    // no la toco: de eso se encarga el robot de resultados.
    const evP = porEvId.get(p.evento_id);
    if (evP && new Date(evP.fecha).getTime() <= Date.now()) {
      log(`  · ya disputada, la dejo para el robot de resultados: ${p.a_nombre} vs ${p.b_nombre}`);
      continue;
    }
    const n = Number(p.ausencias) + 1;
    if (n >= AUSENCIAS_MAX) {
      if (!SECO) await db(`/peleas?id=eq.${p.id}`, {
        method: "PATCH",
        body: { res_ganador: "NC", res_detalle: "Combate caído del cartel", ausencias: n }
      });
      anulados++; log(`  ✕ anulada: ${p.a_nombre} vs ${p.b_nombre}`);
    } else {
      if (!SECO) await db(`/peleas?id=eq.${p.id}`, { method: "PATCH", body: { ausencias: n } });
      sospechosos++; log(`  ? no aparece (${n}/${AUSENCIAS_MAX}): ${p.a_nombre} vs ${p.b_nombre}`);
    }
  }

  log(`\nResumen: ${nuevasV} veladas, ${nuevasP} peleas nuevas, ${cambios} cuotas movidas, ` +
      `${anulados} anuladas, ${sospechosos} en observación.`);

  // El aviso de creditos bajos NO se da aqui: si este paso se pusiera rojo,
  // GitHub se saltaria el paso siguiente (el relleno de cuotas estimadas),
  // justo cuando mas falta hace. Se deja el numero apuntado y lo avisa
  // estima.mjs, que va el ultimo y ya no tiene a nadie detras.
  if (creditos !== null) {
    try { await writeFile("creditos.txt", String(creditos)); } catch (e) {}
    if (creditos < CREDITOS_MIN) log(`\nOjo: quedan ${creditos} créditos en The Odds API.`);
  }
}

if (process.argv[1] && process.argv[1].endsWith("sync.mjs")) {
  sincronizar().catch(e => { console.error("FALLO:", e.message); process.exit(1); });
}
