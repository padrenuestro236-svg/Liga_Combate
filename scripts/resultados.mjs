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
    const nombres = [...b.matchAll(/c-listing-fight__corner-given-name[^>]*>([^<]*)<[\s\S]{0,200}?c-listing-fight__corner-family-name[^>]*>([^<]*)</g)]
      .map(m => limpia(m[1] + " " + m[2]));
    if (nombres.length < 2) continue;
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

    // El código de web dice de qué página leer. Solo sé leer ufc.com y wowmma.com.
    const cod = (ev.ext_id || "").match(/^(ufc|wow):(.+)$/);
    if (!cod) {
      log(`  no sé de qué web leer esta velada (código: ${ev.ext_id || "ninguno"}). Resuélvela a mano en Admin.`);
      continue;
    }
    const [, sitio, slug] = cod;
    const esUFC = sitio === "ufc";

    const url = esUFC ? "https://www.ufc.com/event/" + slug
                      : "https://www.wowmma.com/wow-events/" + slug;
    const html = await bajar(url);
    if (!html) { log("  no he podido leer la página"); continue; }

    const ancla = esUFC ? "c-listing-fight__content" : "wow-result-fight-element";
    if (!html.includes(ancla)) {
      log(`  esa página no tiene cartelera: puede que el código de web esté mal.`);
      continue;
    }

    const res = esUFC ? resultadosUFC(html) : resultadosWOW(html);
    log(`  resultados publicados: ${res.length}`);
    if (!res.length) {
      log("  la cartelera está, pero sin resultados todavía.");
      log("  muestra:", muestra(html, esUFC ? "c-listing-fight__result" : "wow-result-fight-element"));
      continue;
    }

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
