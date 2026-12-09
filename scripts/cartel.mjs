// =====================================================================
//  LIGA COMBATE — lector de carteleras oficiales
//  Lee ufc.com y wowmma.com y mete los combates en la base de datos.
//  Con SECO=1 solo mira y cuenta lo que ha visto, sin tocar nada.
//  No toca nunca las cuotas ni las peleas que hayas metido a mano.
// =====================================================================

const SECO = process.env.SECO === "1";
const DIAS = Number(process.env.DIAS_VISTA || 60);
const URL_SB = process.env.SUPABASE_URL;
const KEY_SB = process.env.SUPABASE_SERVICE_KEY;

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

async function bajar(url) {
  try {
    const r = await fetch(url, { headers: CAB, redirect: "follow" });
    const html = await r.text();
    log(`  ${r.status} · ${html.length} caracteres · ${url}`);
    return r.ok ? html : null;
  } catch (e) {
    log(`  FALLO · ${url} · ${e.message}`);
    return null;
  }
}

// ---------- muestra de código, para arreglar el lector si falla ----------
function muestra(html, ancla, n = 700) {
  const i = html.indexOf(ancla);
  if (i < 0) return `(no aparece "${ancla}")`;
  return html.slice(Math.max(0, i - 200), i + n).replace(/\s+/g, " ");
}

// =====================================================================
//  UFC
// =====================================================================
const PESOS_EN = ["Strawweight","Flyweight","Bantamweight","Featherweight","Lightweight",
  "Welterweight","Middleweight","Light Heavyweight","Heavyweight","Catchweight","Openweight"];
const PESO_ES = { Strawweight:"Peso paja", Flyweight:"Peso mosca", Bantamweight:"Peso gallo",
  Featherweight:"Peso pluma", Lightweight:"Peso ligero", Welterweight:"Peso wélter",
  Middleweight:"Peso medio", "Light Heavyweight":"Peso semipesado", Heavyweight:"Peso pesado",
  Catchweight:"Peso pactado", Openweight:"Peso libre" };
// el que antes aparezca en el texto, para no coger el de la pelea siguiente
function pesoEn(txt) {
  let mejor = null, pos = Infinity;
  for (const p of PESOS_EN) {
    const i = txt.indexOf(p);
    if (i >= 0 && (i < pos || (i === pos && p.length > mejor.length))) { mejor = p; pos = i; }
  }
  return mejor;
}

function peleasUFC(html) {
  const out = [];
  const trozos = html.split('c-listing-fight__content');
  for (let i = 1; i < trozos.length; i++) {
    const b = trozos[i].slice(0, 6000);
    const nombres = [...b.matchAll(/c-listing-fight__corner-given-name[^>]*>([^<]*)<[\s\S]{0,200}?c-listing-fight__corner-family-name[^>]*>([^<]*)</g)]
      .map(m => limpia(m[1] + " " + m[2]));
    if (nombres.length < 2) continue;
    const cls = limpia((b.match(/c-listing-fight__class-text[^>]*>([^<]*)</) || [])[1] || "");
    const peso = pesoEn(cls);
    out.push({
      a: nombres[0], b: nombres[1],
      categoria: peso ? PESO_ES[peso] + (/title/i.test(cls) ? " · título" : "") : cls,
      titulo: /title/i.test(cls),
      ganador: null, metodo: null
    });
  }
  return out;
}

async function eventosUFC() {
  log("\n--- UFC: lista de veladas ---");
  const html = await bajar("https://www.ufc.com/events");
  if (!html) return [];
  const slugs = [...new Set([...html.matchAll(/href="\/event\/([a-z0-9-]+)"/g)].map(m => m[1]))];
  log(`  enlaces de velada encontrados: ${slugs.length}`);
  if (!slugs.length) log("  muestra:", muestra(html, "/event/"));
  return slugs.slice(0, 6);
}

async function veladaUFC(slug) {
  log(`\n--- UFC: ${slug} ---`);
  const html = await bajar("https://www.ufc.com/event/" + slug);
  if (!html) return null;
  const ts = [...html.matchAll(/data-timestamp="(\d{9,10})"/g)].map(m => Number(m[1]) * 1000).filter(Boolean);
  const fecha = ts.length ? new Date(Math.min(...ts)) : null;
  const nombre = limpia((html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || slug)
    .replace(/\s*\|\s*UFC\s*$/i, "");
  const peleas = peleasUFC(html);
  log(`  nombre: ${nombre}`);
  log(`  fecha:  ${fecha ? fecha.toISOString() : "NO ENCONTRADA"}`);
  log(`  peleas: ${peleas.length}`);
  if (!peleas.length) log("  muestra:", muestra(html, "c-listing-fight"));
  return { nombre, fecha, peleas, promotora: "UFC", ext: "ufc:" + slug };
}

// =====================================================================
//  WOW
// =====================================================================
function peleasWOW(html) {
  // dónde empieza cada pestaña (PRO / AMATEUR), solo los paneles, no los enlaces
  const paneles = [...html.matchAll(/data-w-tab="([^"]+)"[^>]*class="[^"]*w-tab-pane/g)]
    .map(m => ({ tab: m[1], i: m.index }));
  const pestana = i => {
    let cual = "";
    for (const p of paneles) if (p.i < i) cual = p.tab;
    return cual;
  };
  const out = [];
  const inicios = [...html.matchAll(/wow-result-fight-element/g)].map(m => m.index);
  for (const [k, ini] of inicios.entries()) {
    const fin = k + 1 < inicios.length ? inicios[k + 1] : Math.min(html.length, ini + 9000);
    const b = html.slice(ini, fin);
    const nom = limpia((b.match(/wow-fight-name[^>]*>([^<]*)</) || [])[1] || "");
    const par = nom.split(/\s+vs\.?\s+/i);
    if (par.length !== 2 || !par[0] || !par[1]) continue;
    const peso = pesoEn(limpia(b));
    const tab = pestana(ini);
    out.push({
      a: limpia(par[0]), b: limpia(par[1]),
      categoria: (peso ? PESO_ES[peso] : "") + (tab === "AMATEUR" ? " · Academy" : ""),
      academy: tab === "AMATEUR", titulo: false, ganador: null, metodo: null
    });
  }
  return out;
}

async function eventosWOW() {
  log("\n--- WOW: lista de veladas ---");
  const candidatas = ["https://www.wowmma.com/wow-events", "https://www.wowmma.com/eventos", "https://www.wowmma.com/"];
  const slugs = new Set();
  for (const u of candidatas) {
    const html = await bajar(u);
    if (!html) continue;
    for (const m of html.matchAll(/href="(?:https:\/\/www\.wowmma\.com)?\/wow-events\/([a-z0-9-]+)"/g)) slugs.add(m[1]);
    if (slugs.size) { log(`  sirve esta lista: ${u} · ${slugs.size} veladas`); break; }
  }
  if (!slugs.size) log("  no he encontrado la lista de veladas del WOW");
  return [...slugs].slice(0, 6);
}

async function veladaWOW(slug) {
  log(`\n--- WOW: ${slug} ---`);
  const html = await bajar("https://www.wowmma.com/wow-events/" + slug);
  if (!html) return null;
  const nombre = limpia((html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || slug);
  const peleas = peleasWOW(html);
  const pro = peleas.filter(p => !p.academy).length;
  log(`  nombre: ${nombre}`);
  log(`  peleas: ${peleas.length}  (${pro} profesionales, ${peleas.length - pro} Academy)`);
  if (!peleas.length) log("  muestra:", muestra(html, "wow-result-fight-element"));
  return { nombre, fecha: null, peleas, promotora: "WOW FC", ext: "wow:" + slug };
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
  if (!r.ok) throw new Error(`${r.status} ${t.slice(0, 300)}`);
  return t ? JSON.parse(t) : [];
}

const norm = s => (s || "").normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
const apellido = s => { const t = norm(s).split(" "); return t[t.length - 1] || ""; };
const misma = (x, y) => {
  const a1 = norm(x.a), b1 = norm(x.b), a2 = norm(y.a_nombre), b2 = norm(y.b_nombre);
  const par = (p, q) => p === q || apellido(p) === apellido(q);
  return (par(a1, a2) && par(b1, b2)) || (par(a1, b2) && par(b1, a2));
};

async function guardar(velada) {
  if (!velada || !velada.peleas.length) return;
  const evs = await sb(`eventos?select=id,nombre,promotora,fecha,ext_id`);
  let ev = evs.find(e => e.ext_id === velada.ext);
  if (!ev && velada.fecha) {
    const d = velada.fecha.toISOString().slice(0, 10);
    ev = evs.find(e => (e.promotora || "").toUpperCase().includes(velada.promotora.split(" ")[0])
      && String(e.fecha).slice(0, 10) === d);
  }
  if (!ev) {
    ev = velada.nombre && evs.find(e => norm(e.nombre) === norm(velada.nombre));
  }
  if (!ev) {
    if (!velada.fecha) { log(`  sin fecha y sin velada previa: no la creo`); return; }
    [ev] = await sb("eventos", { method: "POST", body: JSON.stringify({
      nombre: velada.nombre, promotora: velada.promotora, disciplina: "mma",
      fecha: velada.fecha.toISOString(), ext_id: velada.ext }) });
    log(`  velada creada: ${ev.nombre}`);
  } else {
    log(`  velada existente: ${ev.nombre}`);
    if (!ev.ext_id) await sb(`eventos?id=eq.${ev.id}`, { method: "PATCH", body: JSON.stringify({ ext_id: velada.ext }) });
  }

  const hay = await sb(`peleas?evento_id=eq.${ev.id}&select=id,a_nombre,b_nombre,ext_id,orden`);
  let nuevas = 0;
  for (const [n, p] of velada.peleas.entries()) {
    if (hay.some(h => misma(p, h))) continue;
    await sb("peleas", { method: "POST", body: JSON.stringify({
      evento_id: ev.id, a_nombre: p.a, b_nombre: p.b,
      categoria: p.categoria || null, titulo: !!p.titulo,
      orden: velada.peleas.length - n, fuente: "oficial",
      ext_id: `${velada.ext}#${norm(p.a).replace(/ /g, "-")}-${norm(p.b).replace(/ /g, "-")}` }) });
    nuevas++;
  }
  log(`  peleas nuevas metidas: ${nuevas} (ya estaban ${velada.peleas.length - nuevas})`);
}

// =====================================================================
async function main() {
  log(SECO ? "=== EN SECO: solo miro, no toco nada ===" : "=== DE VERDAD: escribo en la base de datos ===");
  const limite = Date.now() + DIAS * 864e5;
  const todas = [];

  for (const s of await eventosUFC()) {
    const v = await veladaUFC(s);
    if (v && v.fecha && v.fecha.getTime() < limite && v.fecha.getTime() > Date.now() - 2 * 864e5) todas.push(v);
    else if (v) log("  fuera de plazo o sin fecha: la salto");
  }
  for (const s of await eventosWOW()) {
    const v = await veladaWOW(s);
    if (v) todas.push(v);
  }

  log("\n================ RESUMEN ================");
  for (const v of todas) {
    log(`\n${v.promotora} — ${v.nombre}${v.fecha ? " — " + v.fecha.toISOString().slice(0, 16).replace("T", " ") : ""}`);
    for (const p of v.peleas) log(`   ${p.a}  vs  ${p.b}${p.categoria ? "   [" + p.categoria + "]" : ""}${p.titulo ? " *título*" : ""}`);
  }

  if (SECO) { log("\nEn seco: no he escrito nada."); return; }
  log("\n================ GUARDANDO ================");
  for (const v of todas) { log(`\n${v.promotora} — ${v.nombre}`); await guardar(v); }
}

main().catch(e => { console.error("ERROR:", e.message); process.exit(1); });
