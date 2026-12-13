// =====================================================================
//  LIGA COMBATE — robot de resultados
//  Lee las webs oficiales y resuelve las peleas ya disputadas.
//  En cuanto marca el resultado, los boletos se resuelven y los saldos
//  se actualizan solos: eso ya lo hace la base de datos.
//  Con SECO=1 solo mira y cuenta lo que haría, sin tocar nada.
//  Nunca pisa una pelea ya resuelta: si tú corriges algo a mano, manda lo tuyo.
// =====================================================================

const SECO    = process.env.SECO === "1";
const URL_SB  = process.env.SUPABASE_URL;
const KEY_SB  = process.env.SUPABASE_SERVICE_KEY;
// Cuántas horas hacia atrás mira. La pasada de cada media hora usa una ventana
// corta (solo veladas en marcha o recién acabadas) para no visitar las webs en
// balde; la pasada diaria usa una larga, por si algo se quedó sin resolver.
const VENTANA_HORAS = Number(process.env.VENTANA_HORAS || 14);

const CAB = {
  "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
  "accept": "text/html,application/xhtml+xml",
  "accept-language": "en-US,en;q=0.9"
};

const log = (...a) => console.log(...a);
const ENTIDADES = { amp:"&", quot:'"', apos:"'", nbsp:" ", ntilde:"ñ", Ntilde:"Ñ", ccedil:"ç", Ccedil:"Ç",
  aacute:"á", eacute:"é", iacute:"í", oacute:"ó", uacute:"ú", uuml:"ü",
  Aacute:"Á", Eacute:"É", Iacute:"Í", Oacute:"Ó", Uacute:"Ú", Uuml:"Ü",
  agrave:"à", egrave:"è", acirc:"â", ecirc:"ê", ocirc:"ô", ouml:"ö", auml:"ä", szlig:"ß",
  atilde:"ã", otilde:"õ", lsquo:"'", rsquo:"'", ldquo:'"', rdquo:'"', ndash:"-", mdash:"-" };
const desentidad = s => (s || "")
  .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
  .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(Number(d)))
  .replace(/&([a-zA-Z]+);/g, (m, n) => ENTIDADES[n] !== undefined ? ENTIDADES[n] : " ");
const limpia = s => desentidad((s || "").replace(/<[^>]*>/g, " ")).replace(/\s+/g, " ").trim();
const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const apellido = s => { const t = norm(s).split(" "); return t[t.length - 1] || ""; };
const mismoNombre = (x, y) => { const a = norm(x), b = norm(y); return a === b || (!!apellido(a) && apellido(a) === apellido(b)); };

async function bajar(url) {
  try {
    const r = await fetch(url, { headers: CAB, redirect: "follow" });
    const html = await r.text();
    log(`  ${r.status} · ${html.length} caracteres · ${url}`);
    return r.ok ? html : null;
  } catch (e) { log(`  FALLO · ${url} · ${e.message}`); return null; }
}
function muestra(html, ancla, n = 600) {
  const i = html.indexOf(ancla);
  if (i < 0) return `(no aparece "${ancla}")`;
  return html.slice(Math.max(0, i - 150), i + n).replace(/\s+/g, " ");
}

// ---------- Traducir cómo acabó ----------
// La base guarda KO, SUB o DEC. Todo lo demás (sin resultado, descalificación,
// no pudo continuar) se guarda como NC, que devuelve el dinero.
export function metodoDe(txt) {
  const t = norm(txt);
  if (!t) return null;
  if (t.includes("no contest") || t.includes("sin resultado") || t.includes("could not continue")
      || t.includes("overturned") || t.includes("dq") || t.includes("disqualification")) return "NC";
  if (t.includes("submission") || t.includes("sumision") || t.includes("tap")) return "SUB";
  if (t.includes("ko") || t.includes("tko") || t.includes("knockout") || t.includes("nocaut")) return "KO";
  if (t.includes("decision") || t.includes("decisión")) return "DEC";
  if (t.includes("draw") || t.includes("empate")) return "X";
  return null;
}

// =====================================================================
//  UFC
// =====================================================================
export function resultadosUFC(html) {
  const out = [];
  const trozos = html.split('c-listing-fight__content');
  for (let i = 1; i < trozos.length; i++) {
    const b = trozos[i].slice(0, 9000);
    // Nombre + apellido. Si la página mete algo en medio (un apodo, un enlace),
    // el hueco puede ser grande, así que no me ciño a 200 caracteres.
    let nombres = [...b.matchAll(/corner-given-name[^>]*>([^<]*)<[\s\S]{0,900}?corner-family-name[^>]*>([^<]*)</g)]
      .map(m => limpia(m[1] + " " + m[2])).filter(Boolean);
    // Plan B: si solo encuentro los apellidos, me valen
    if (nombres.length < 2) {
      nombres = [...b.matchAll(/corner-family-name[^>]*>([^<]*)</g)].map(m => limpia(m[1])).filter(Boolean);
    }
    // Plan C: el texto que haya dentro de cada bloque de esquina, tal cual
    if (nombres.length < 2) {
      nombres = [...b.matchAll(/corner-name[^>]*>([\s\S]{0,400}?)<\/div>/g)]
        .map(m => limpia(m[1])).filter(x => x && x.length > 2 && /[a-zA-ZÀ-ÿ]/.test(x));
    }
    // Plan D: el título del combate, "Fulano vs Mengano"
    if (nombres.length < 2) {
      const t = limpia((b.match(/c-listing-fight__detail[\s\S]{0,800}?>([^<]*\svs\s[^<]*)</i) || [])[1] || "");
      const par = t.split(/\s+vs\.?\s+/i);
      if (par.length === 2) nombres = par.map(x => limpia(x));
    }
    if (nombres.length < 2) {
      // Un bloque sin nombres suele ser la versión para móvil de la página: no molesto con eso.
      // Solo aviso si parece un combate de verdad, y enseño la zona de los nombres.
      const iN = b.search(/corner-name|corner-given-name|__detail/);
      if (iN >= 0) out.push({ saltada: true,
        muestra: b.slice(Math.max(0, iN - 200), iN + 1600).replace(/\s+/g, " ") });
      continue;
    }
    if (norm(nombres[0]) === norm(nombres[1])) continue;

    // Parto el bloque en dos mitades, una por esquina, y miro en cuál está
    // la marca de victoria. Si aparece en las dos o en ninguna, no me la juego.
    const iRojo = b.search(/corner-body--red/);
    const iAzul = b.search(/corner-body--blue/);
    let ganador = null, duda = "";
    const sinResultado = /outcome[^>]*>\s*No\s*Contest|>\s*No\s*Contest\s*</i.test(b);
    const empate = /outcome[^>]*>\s*Draw\s*</i.test(b);

    if (iRojo >= 0 && iAzul >= 0) {
      const corte = Math.max(iRojo, iAzul);
      const primera = b.slice(0, corte), segunda = b.slice(corte);
      const ganaEn = x => /outcome--win|outcome[^>]*>\s*Win\s*</i.test(x);
      const g1 = ganaEn(primera), g2 = ganaEn(segunda);
      const rojoPrimero = iRojo < iAzul;
      if (g1 && !g2) ganador = rojoPrimero ? "A" : "B";
      else if (g2 && !g1) ganador = rojoPrimero ? "B" : "A";
      else if (g1 && g2) duda = "la marca de victoria sale en las dos esquinas";
      else duda = "no encuentro la marca de victoria";
    } else duda = "no distingo las dos esquinas";

    const campo = etq => {
      const re = new RegExp('c-listing-fight__result-text\\s+' + etq + '[^>]*>([^<]*)<');
      const m = b.match(re);
      return m ? limpia(m[1]) : "";
    };
    const metTxt = campo("method"), asalto = campo("round"), tiempo = campo("time");
    let metodo = metodoDe(metTxt);
    if (sinResultado || metodo === "NC") { ganador = "NC"; metodo = null; duda = ""; }
    else if (empate || metodo === "X") { ganador = "X"; metodo = "DEC"; duda = ""; }

    if (!ganador && !metTxt) continue;     // todavía sin disputar
    // Antes que resolver mal, no resuelvo: lo dejo para que lo mires tú
    if (!ganador) {
      out.push({ a: nombres[0], b: nombres[1], ganador: null, duda: duda || "sin ganador claro",
                 muestra: b.slice(0, 1200).replace(/\s+/g, " ") });
      continue;
    }
    out.push({ a: nombres[0], b: nombres[1], ganador, metodo,
               detalle: [metTxt, asalto && "R" + asalto, tiempo].filter(Boolean).join(" · ") });
  }
  return out;
}

// =====================================================================
//  WOW
// =====================================================================
export function resultadosWOW(html) {
  const out = [];
  const inicios = [...html.matchAll(/wow-result-fight-element/g)].map(m => m.index);
  for (const [k, ini] of inicios.entries()) {
    const fin = k + 1 < inicios.length ? inicios[k + 1] : Math.min(html.length, ini + 9000);
    const b = html.slice(ini, fin);
    const nom = limpia((b.match(/wow-fight-name[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || "");
    const par = nom.split(/\s+vs\.?\s+/i);
    if (par.length !== 2 || !par[0] || !par[1]) continue;
    if (norm(par[0]) === norm(par[1])) continue;

    // La web del WOW pone TIEMPO, ASALTOS y TÉCNICA. Si están vacías, no hay resultado.
    const tras = etq => {
      const re = new RegExp(etq + '[\\s\\S]{0,400}?>([^<]{1,40})<', 'i');
      const m = limpia(b).match(new RegExp(etq + '\\s*[:·]?\\s*([^·|]{1,30})', 'i'));
      return m ? limpia(m[1]) : "";
    };
    const tecnica = tras("T[ÉE]CNICA"), asalto = tras("ASALTOS?"), tiempo = tras("TIEMPO");
    const metodo = metodoDe(tecnica);
    if (!metodo) continue;                  // sin resultado publicado todavía

    // El ganador: la web marca al vencedor; busco "ganador"/"winner" cerca de un nombre
    let ganador = null;
    const t = norm(limpia(b));
    const iGan = t.search(/ganador|winner|vencedor/);
    if (iGan >= 0) {
      const iA = t.indexOf(norm(par[0])), iB = t.indexOf(norm(par[1]));
      if (iA >= 0 && iB >= 0) ganador = Math.abs(iGan - iA) < Math.abs(iGan - iB) ? "A" : "B";
    }
    if (metodo === "NC") ganador = "NC";
    if (!ganador) continue;
    out.push({ a: limpia(par[0]), b: limpia(par[1]), ganador,
               metodo: metodo === "NC" ? null : metodo,
               detalle: [tecnica, asalto && "R" + asalto, tiempo].filter(Boolean).join(" · ") });
  }
  return out;
}


// =====================================================================
//  SHERDOG — segunda fuente
//  Es la base de datos de referencia del MMA y publica todas las veladas,
//  también las del WOW. Se usa cuando la web oficial no ha publicado.
//  Su tabla pone al ganador siempre en la columna de la izquierda, con la
//  palabra "win" al lado, y luego el método, el asalto y el minuto.
// =====================================================================
const SHERDOG = {
  wow: "https://www.sherdog.com/organizations/The-Way-of-Warrior-16398",
  ufc: "https://www.sherdog.com/organizations/Ultimate-Fighting-Championship-2"
};

// "WOW 35 Madrid" -> "wow 35";  "UFC 335: Oliveira vs Lopes" -> "ufc 335"
function clave(nombre) {
  // Ojo: norm() quita los números, así que aquí normalizo a mano y los conservo
  const t = (nombre || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
  const m = t.match(/^([a-z]+)\s*(\d+)/);
  return m ? m[1] + " " + m[2] : null;
}

async function paginaSherdog(sitio, nombre) {
  const org = SHERDOG[sitio];
  if (!org) return null;
  const k = clave(nombre);
  // Las veladas sin número (los Fight Night) las busco por los dos apellidos
  // del combate estelar: "UFC Fight Night: Pyfer vs Nickal" -> pyfer, nickal
  const par = (nombre || "").split(":").pop().split(/\s+vs\.?\s+/i).map(x => norm(x)).filter(Boolean);
  const porNombres = par.length === 2 ? par.map(x => apellido(x)) : null;
  if (!k && !porNombres) return null;

  const html = await bajar(org);
  if (!html) return null;
  const cand = [...html.matchAll(/href="(\/events\/[^"]*-\d+)"[^>]*>([\s\S]{0,200}?)<\/a>/g)]
    .map(m => ({ url: "https://www.sherdog.com" + m[1], txt: limpia(m[2]).toLowerCase() }))
    .filter(x => k ? x.txt.replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").includes(k)
                   : porNombres.every(ap => x.txt.includes(ap)));
  if (!cand.length) {
    log(`  Sherdog: no encuentro "${k || porNombres.join(" vs ")}" en su listado`);
    return null;
  }
  log(`  Sherdog: ${cand[0].url}`);
  return cand[0].url;
}

export function resultadosSherdog(html) {
  const out = [];
  // Me quedo con la zona del cartel y la tabla de resultados, para no coger
  // peleadores de los menús o de "noticias relacionadas".
  const ini = Math.max(0, html.search(/fight_card|new_table/i));
  const fin = (() => { const k = html.indexOf("</table>", html.search(/new_table/i)); return k > 0 ? k : html.length; })();
  const zona = html.slice(ini, fin);

  // Enlaces de peleador y marcas de resultado, en el orden en que aparecen
  const puntos = [];
  for (const m of zona.matchAll(/\/fighter\/([^"'?\s]+?)-\d+/g))
    puntos.push({ i: m.index, tipo: "peleador", v: limpia(decodeURIComponent(m[1]).replace(/-/g, " ")) });
  for (const m of zona.matchAll(/final_result[^>]*>\s*([A-Za-z ]{2,12}?)\s*</gi))
    puntos.push({ i: m.index, tipo: "marca", v: norm(m[1]) });
  puntos.sort((a, b) => a.i - b.i);

  // Cada peleador se queda con la primera marca que venga después de él
  const lados = [];
  for (let k = 0; k < puntos.length; k++) {
    if (puntos[k].tipo !== "peleador") continue;
    const sig = puntos.slice(k + 1).find(x => x.tipo === "marca");
    const otro = puntos.slice(k + 1).find(x => x.tipo === "peleador");
    if (!sig) continue;
    if (otro && otro.i < sig.i) continue;          // dos peleadores seguidos: no fío
    lados.push({ nombre: puntos[k].v, marca: sig.v, i: puntos[k].i, fin: sig.i });
  }

  // De dos en dos: primero y segundo de cada combate
  for (let k = 0; k + 1 < lados.length; k += 2) {
    const a = lados[k], b = lados[k + 1];
    const trozo = limpia(zona.slice(b.fin, lados[k + 2] ? lados[k + 2].i : Math.min(zona.length, b.fin + 900)));
    const mm = trozo.match(/(KO\/TKO|TKO|KO|Submission|Decision|No Contest|Could Not Continue|Overturned|Draw|DQ)\s*(\([^)]{0,50}\))?/i);
    const met = mm ? limpia(mm[1] + " " + (mm[2] || "")) : "";
    const rnd = (trozo.match(/Round\s+(\d+)/i) || [])[1]
             || (trozo.match(/\b(\d)\s+\d+:\d{2}/) || [])[1] || "";
    const tim = (trozo.match(/(\d+:\d{2})/) || [])[1] || "";
    const f = fila(a.nombre, a.marca, b.nombre, b.marca, met, rnd, tim);
    if (f) out.push(f);
  }

  if (!out.length) {
    const k = html.search(/final_result/i);
    out.push({ saltada: true, muestra: k >= 0
      ? html.slice(Math.max(0, k - 900), k + 900).replace(/\s+/g, " ")
      : "en esta página no aparece 'final_result'; primeros 900: " + html.slice(ini, ini + 900).replace(/\s+/g, " ") });
  }
  return out;
}

function fila(n1, r1, n2, r2, met, rnd, tim) {
  const limpiaN = x => limpia(String(x).replace(/\s*[\d]+-[\d]+-[\d]+.*$/, "").replace(/['"][^'"]*['"]/g, ""));
  const a = limpiaN(n1), b = limpiaN(n2);
  if (!a || !b || norm(a) === norm(b)) return null;
  const e1 = norm(r1), e2 = norm(r2);
  let ganador = null;
  if (e1 === "win" && e2 !== "win") ganador = "A";
  else if (e2 === "win" && e1 !== "win") ganador = "B";
  else if (e1 === "draw" || e2 === "draw") ganador = "X";
  else if (e1 === "nc" || e2 === "nc") ganador = "NC";
  let metodo = metodoDe(met);
  if (ganador === "NC" || metodo === "NC") { ganador = "NC"; metodo = null; }
  if (ganador === "X") metodo = "DEC";
  if (!ganador) return { a, b, ganador: null, duda: "Sherdog no marca ganador", muestra: `${n1} [${r1}] vs ${n2} [${r2}]` };
  return { a, b, ganador, metodo,
           detalle: [limpia(met), rnd && "R" + rnd, tim].filter(Boolean).join(" · ") };
}

// =====================================================================
//  Base de datos
// =====================================================================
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

async function main() {
  log(SECO ? "=== EN SECO: solo miro, no resuelvo nada ===" : "=== DE VERDAD: resuelvo y reparto ===");
  const desde = new Date(Date.now() - VENTANA_HORAS * 36e5).toISOString();
  const ahora = new Date().toISOString();
  log(`Miro las veladas de las últimas ${VENTANA_HORAS} horas.`);

  const evs = await sb(`eventos?select=id,nombre,promotora,fecha,ext_id&fecha=gte.${desde}&fecha=lte.${ahora}&order=fecha`);
  if (!evs.length) { log("Ninguna velada en marcha ni recién terminada. No hay nada que hacer."); return; }

  let total = 0;
  for (const ev of evs) {
    const peleas = await sb(`peleas?evento_id=eq.${ev.id}&res_ganador=is.null&select=id,a_nombre,b_nombre`);
    log(`\n--- ${ev.nombre} (${String(ev.fecha).slice(0,10)}) · ${peleas.length} sin resolver ---`);
    if (!peleas.length) continue;

    const cod = (ev.ext_id || "").match(/^(ufc|wow):(.+)$/);
    const sitio = cod ? cod[1] : null, slug = cod ? cod[2] : null;
    const esUFC = sitio === "ufc";
    let res = [];

    // ---------- Fuente 1: la web oficial ----------
    if (cod) {
      const url = esUFC ? "https://www.ufc.com/event/" + slug
                        : "https://www.wowmma.com/wow-events/" + slug;
      const html = await bajar(url);
      const ancla = esUFC ? "c-listing-fight__content" : "wow-result-fight-element";
      if (!html) log("  no he podido leer la web oficial");
      else if (!html.includes(ancla)) log("  esa página no tiene cartelera: revisa el código de web");
      else {
        const leidos = esUFC ? resultadosUFC(html) : resultadosWOW(html);
        for (const x of leidos.filter(x => x.saltada)) {
          log("  ! no he sabido leer un combate de la web oficial:");
          log(`      código: ${x.muestra}`);
        }
        res = leidos.filter(x => !x.saltada);
        log(`  web oficial: ${res.length} combates`);
      }
    } else {
      log(`  sin código de web oficial (${ev.ext_id || "ninguno"}); pruebo con Sherdog`);
    }

    // ---------- Fuente 2: Sherdog, para lo que falte ----------
    const falta = peleas.filter(p => !res.some(x => x.ganador &&
      ((mismoNombre(x.a, p.a_nombre) && mismoNombre(x.b, p.b_nombre)) ||
       (mismoNombre(x.a, p.b_nombre) && mismoNombre(x.b, p.a_nombre)))));
    if (falta.length) {
      log(`  quedan ${falta.length} sin resolver; voy a Sherdog`);
      const quien = sitio || (/ufc/i.test(ev.promotora || "") ? "ufc"
                           : /wow/i.test(ev.promotora || "") ? "wow" : null);
      if (!quien) { log("  Sherdog solo cubre MMA; esta velada va a mano."); continue; }
      const urlSh = await paginaSherdog(quien, ev.nombre);
      if (urlSh) {
        const htmlSh = await bajar(urlSh);
        if (htmlSh) {
          const deSh = resultadosSherdog(htmlSh);
          for (const x of deSh.filter(x => x.saltada)) {
            log("  ! Sherdog: no sé leer su tabla. Código:");
            log(`      ${x.muestra}`);
          }
          const buenos = deSh.filter(x => !x.saltada);
          log(`  Sherdog: ${buenos.length} combates`);
          res = res.concat(buenos);
        }
      }
    }

    for (const x of res) log(`      · ${x.a} vs ${x.b}${x.ganador ? "" : "  (sin ganador claro)"}`);
    if (!res.length) { log("  ninguna fuente tiene resultados todavía."); continue; }

    for (const p of peleas) {
      const r = res.find(x =>
        (mismoNombre(x.a, p.a_nombre) && mismoNombre(x.b, p.b_nombre)) ||
        (mismoNombre(x.a, p.b_nombre) && mismoNombre(x.b, p.a_nombre)));
      if (!r) { log(`  ? sin resultado aún: ${p.a_nombre} vs ${p.b_nombre}`); continue; }
      if (!r.ganador) {
        log(`  ! NO la resuelvo, ${r.duda}: ${p.a_nombre} vs ${p.b_nombre}`);
        log(`      código: ${r.muestra}`);
        continue;
      }

      // La web puede listar los nombres al revés que la base: hay que darle la vuelta
      const alReves = mismoNombre(r.a, p.b_nombre);
      let g = r.ganador;
      if (alReves && g === "A") g = "B";
      else if (alReves && g === "B") g = "A";

      const quien = g === "NC" ? "SIN RESULTADO" : g === "X" ? "empate"
                  : (g === "A" ? p.a_nombre : p.b_nombre);
      log(`  ✓ ${p.a_nombre} vs ${p.b_nombre} → ${quien}${r.detalle ? "  [" + r.detalle + "]" : ""}`);
      total++;
      if (SECO) continue;
      await sb(`peleas?id=eq.${p.id}`, { method: "PATCH", body: JSON.stringify({
        res_ganador: g, res_metodo: r.metodo || null, res_detalle: r.detalle || "" }) });
    }
  }
  log(`\n${SECO ? "Resolvería" : "He resuelto"} ${total} peleas.`);
  if (!SECO && total) log("Los boletos y los saldos ya están actualizados.");
}

if (!process.env.SOLO_IMPORTAR) {
  main().catch(e => { console.error("ERROR:", e.message); process.exit(1); });
}
