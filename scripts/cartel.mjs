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
const AUSENCIAS_MAX = Number(process.env.AUSENCIAS_MAX || 3);
const norm = s => (s || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z ]/g, " ").replace(/\s+/g, " ").trim();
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

// El pais de cada esquina. La UFC lo pone con el nombre en ingles junto a
// la banderita; nosotros guardamos solo el codigo de dos letras y la app
// dibuja la bandera sola. Lo que no reconozcamos se queda en null: una
// bandera de menos no rompe nada.
const PAISES = {
  // Faltaban todos estos, y por eso Joshua Van se quedaba sin bandera:
  // por muchas vueltas que diera el robot, "Myanmar" no estaba en la lista.
  "myanmar":"MM","burma":"MM","uganda":"UG","tanzania":"TZ","ethiopia":"ET",
  "zimbabwe":"ZW","mozambique":"MZ","cape verde":"CV","cabo verde":"CV",
  "guinea":"GN","mali":"ML","nepal":"NP","cambodia":"KH","laos":"LA",
  "bangladesh":"BD","sri lanka":"LK","syria":"SY","lebanon":"LB",
  "palestine":"PS","qatar":"QA","oman":"OM","yemen":"YE",
  "afghanistan":"AF","turkmenistan":"TM","luxembourg":"LU","monaco":"MC",
  "andorra":"AD","fiji":"FJ","samoa":"WS","american samoa":"AS",
  "tonga":"TO","papua new guinea":"PG",
  // No son paises, son republicas rusas, pero la UFC las pone a secas
  "dagestan":"RU","chechnya":"RU",
  "united states":"US","usa":"US","brazil":"BR","russia":"RU","mexico":"MX",
  "england":"GB","united kingdom":"GB","scotland":"GB","wales":"GB",
  "northern ireland":"GB","ireland":"IE","australia":"AU","new zealand":"NZ",
  "canada":"CA","spain":"ES","france":"FR","germany":"DE","italy":"IT",
  "netherlands":"NL","belgium":"BE","sweden":"SE","norway":"NO","denmark":"DK",
  "finland":"FI","poland":"PL","czechia":"CZ","czech republic":"CZ",
  "slovakia":"SK","austria":"AT","switzerland":"CH","portugal":"PT",
  "ukraine":"UA","belarus":"BY","georgia":"GE","armenia":"AM","azerbaijan":"AZ",
  "kazakhstan":"KZ","uzbekistan":"UZ","kyrgyzstan":"KG","tajikistan":"TJ",
  "turkey":"TR","turkiye":"TR","t\u00fcrkiye":"TR","iran":"IR","iraq":"IQ","israel":"IL","jordan":"JO",
  "united arab emirates":"AE","saudi arabia":"SA","bahrain":"BH","kuwait":"KW",
  "china":"CN","japan":"JP","south korea":"KR","korea":"KR","thailand":"TH",
  "philippines":"PH","indonesia":"ID","india":"IN","pakistan":"PK",
  "vietnam":"VN","singapore":"SG","malaysia":"MY","mongolia":"MN",
  "argentina":"AR","chile":"CL","peru":"PE","colombia":"CO","venezuela":"VE",
  "ecuador":"EC","uruguay":"UY","paraguay":"PY","bolivia":"BO","panama":"PA",
  "costa rica":"CR","cuba":"CU","dominican republic":"DO","puerto rico":"PR",
  "jamaica":"JM","suriname":"SR","trinidad and tobago":"TT","guyana":"GY",
  "el salvador":"SV","guatemala":"GT","honduras":"HN","nicaragua":"NI",
  "haiti":"HT","bahamas":"BS","barbados":"BB",
  "nigeria":"NG","cameroon":"CM","south africa":"ZA","ghana":"GH","kenya":"KE",
  "morocco":"MA","algeria":"DZ","tunisia":"TN","egypt":"EG","angola":"AO",
  "congo":"CG","dr congo":"CD","senegal":"SN","ivory coast":"CI",
  "croatia":"HR","serbia":"RS","bosnia and herzegovina":"BA","montenegro":"ME",
  "slovenia":"SI","north macedonia":"MK","albania":"AL","bulgaria":"BG",
  "romania":"RO","hungary":"HU","greece":"GR","moldova":"MD","lithuania":"LT",
  "latvia":"LV","estonia":"EE","iceland":"IS","cyprus":"CY","malta":"MT"
};

/* La pagina de la velada NO trae el pais. La ficha de cada peleador si:
   tiene "Place of Birth: Hidalgo Del Parral, Mex., Mexico", y el pais es
   lo ultimo. Asi que vamos a la ficha, pero SOLO una vez por peleador en
   toda la vida: una vez guardado, nunca se vuelve a mirar. */
const paisDe = new Map();      // slug -> codigo, para no repetir en la misma vuelta
let miradas = 0;
const TOPE_FICHAS = Number(process.env.TOPE_FICHAS || 120);

/* Nunca, jamas, buscar un pais como trozo suelto dentro de una palabra:
   "Miranda" lleva dentro "iran" y acabas poniendole la bandera de Iran a
   un tio de Phoenix. Solo valen palabras enteras. */
function codigoDe(texto) {
  const x = limpia(String(texto || "")).toLowerCase().replace(/[.;:]/g, " ");
  if (!x) return null;
  const exacto = t => PAISES[limpia(t)] || null;
  // 1) el texto entero es un pais
  const todo = exacto(x); if (todo) return todo;
  // 2) de la ultima coma hacia atras, que es donde va el pais
  for (const t of x.split(",").map(t => limpia(t)).reverse()) {
    const c = exacto(t); if (c) return c;
  }
  // 3) como ultimo recurso, un nombre de pais pero como PALABRA ENTERA
  for (const k in PAISES) {
    const re = new RegExp("(^|[^a-z])" + k.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z]|$)");
    if (re.test(x)) return PAISES[k];
  }
  return null;
}

async function paisDeFicha(slug) {
  if (!slug) return null;
  if (paisDe.has(slug)) return paisDe.get(slug);
  if (miradas >= TOPE_FICHAS) return null;      // mañana seguimos
  miradas++;
  const html = await bajar("https://www.ufc.com/athlete/" + slug);
  await new Promise(r => setTimeout(r, 350));   // sin agobiar a la web
  let cod = null;
  if (html) {
    // Quitamos TODAS las etiquetas primero y buscamos en el texto pelado:
    // asi da igual como tengan montado el HTML, que ya nos ha enganado una vez.
    const texto = limpia(html.replace(/<script[\s\S]*?<\/script>/gi, " ")
                             .replace(/<style[\s\S]*?<\/style>/gi, " ")
                             .replace(/<[^>]*>/g, " ")
                             .replace(/&[a-z]+;|&#\d+;/gi, " "));
    const LABELS = /\b(trains at|fighting style|age|status|height|weight|reach|octagon debut|leg reach|division)\b/i;
    // 1) el campo "Place of Birth" de la ficha
    const m = /place of birth\s*:?\s*([\s\S]{0,110})/i.exec(texto);
    if (m) cod = codigoDe(m[1].split(LABELS)[0]);
    // 2) si no, el gentilicio de la descripcion ("is a Mexican fighter")
    if (!cod) {
      const d = /<meta[^>]+name="description"[^>]+content="([^"]{0,400})"/i.exec(html);
      if (d) cod = gentilicio(d[1]);
    }
    // 3) y si tampoco, el gentilicio en el primer parrafo del texto
    if (!cod) cod = gentilicio(texto.slice(0, 1200));
  }
  paisDe.set(slug, cod);
  log(`    ficha ${slug} → ${cod || "sin pais"}`);
  return cod;
}

/* Las peleas que rescatamos del texto no traen el enlace a la ficha, asi
   que no habia por donde sacarles la bandera. Pero la direccion de la
   ficha en ufc.com es el nombre tal cual: "Joshua Van" -> joshua-van.
   Se prueba por ahi, comprobando ANTES que la ficha es de quien creemos:
   si cae en la de otro, mejor quedarse sin bandera que poner una falsa. */
function slugDeNombre(n) {
  return String(n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
}

async function paisPorNombreUFC(nombre) {
  const slug = slugDeNombre(nombre);
  if (!slug || slug.length < 3) return null;
  if (paisDe.has("n:" + slug)) return paisDe.get("n:" + slug);
  if (miradas >= TOPE_FICHAS) return null;
  miradas++;
  let cod = null;
  const html = await bajar("https://www.ufc.com/athlete/" + slug);
  await new Promise(r => setTimeout(r, 350));
  if (html) {
    // que la ficha sea suya de verdad
    const titulo = limpia((html.match(/<title[^>]*>([\s\S]{0,120}?)<\/title>/i) || [])[1] || "");
    const suyo = norm(titulo).includes(norm(apellido(nombre))) || norm(titulo).includes(norm(nombre));
    if (!suyo) {
      log(`    ficha por nombre ${slug}: pone "${titulo.slice(0, 40)}", no es suya. La dejo.`);
      paisDe.set("n:" + slug, null);
      return null;
    }
    const texto = limpia(html.replace(/<script[\s\S]*?<\/script>/gi, " ")
                             .replace(/<style[\s\S]*?<\/style>/gi, " ")
                             .replace(/<[^>]*>/g, " ")
                             .replace(/&[a-z]+;|&#\d+;/gi, " "));
    const LABELS = /\b(trains at|fighting style|age|status|height|weight|reach|octagon debut|leg reach|division)\b/i;
    const m = /place of birth\s*:?\s*([\s\S]{0,110})/i.exec(texto);
    if (m) cod = codigoDe(m[1].split(LABELS)[0]);
    if (!cod) {
      const d = /<meta[^>]+name="description"[^>]+content="([^"]{0,400})"/i.exec(html);
      if (d) cod = gentilicio(d[1]);
    }
  }
  paisDe.set("n:" + slug, cod);
  log(`    ficha por nombre ${slug} \u2192 ${cod || "sin pais"}`);
  return cod;
}

/* "is a Mexican professional mixed martial artist" → MX */
const GENTILICIOS = {
  mexican:"MX", american:"US", brazilian:"BR", russian:"RU", english:"GB", british:"GB",
  scottish:"GB", welsh:"GB", irish:"IE", australian:"AU", canadian:"CA", spanish:"ES",
  french:"FR", german:"DE", italian:"IT", dutch:"NL", belgian:"BE", swedish:"SE",
  norwegian:"NO", danish:"DK", finnish:"FI", polish:"PL", czech:"CZ", austrian:"AT",
  swiss:"CH", portuguese:"PT", ukrainian:"UA", belarusian:"BY", georgian:"GE",
  armenian:"AM", azerbaijani:"AZ", kazakh:"KZ", uzbek:"UZ", kyrgyz:"KG", tajik:"TJ",
  turkish:"TR", iranian:"IR", israeli:"IL", emirati:"AE", chinese:"CN", japanese:"JP",
  korean:"KR", thai:"TH", filipino:"PH", indonesian:"ID", indian:"IN", vietnamese:"VN",
  mongolian:"MN", argentine:"AR", argentinian:"AR", chilean:"CL", peruvian:"PE",
  colombian:"CO", venezuelan:"VE", ecuadorian:"EC", uruguayan:"UY", bolivian:"BO",
  cuban:"CU", dominican:"DO", jamaican:"JM", nigerian:"NG", cameroonian:"CM",
  "south african":"ZA", ghanaian:"GH", kenyan:"KE", moroccan:"MA", algerian:"DZ",
  tunisian:"TN", egyptian:"EG", senegalese:"SN", croatian:"HR", serbian:"RS",
  bosnian:"BA", slovenian:"SI", albanian:"AL", bulgarian:"BG", romanian:"RO",
  hungarian:"HU", greek:"GR", moldovan:"MD", lithuanian:"LT", latvian:"LV",
  estonian:"EE", icelandic:"IS", "new zealander":"NZ", "kiwi":"NZ"
};
function gentilicio(texto) {
  const x = String(texto || "").toLowerCase();
  for (const g in GENTILICIOS) if (new RegExp("\\b" + g + "\\b").test(x)) return GENTILICIOS[g];
  return null;
}

/* ---------------------------------------------------------------------
   El WOW no publica el pais de nadie, ni tiene ficha por peleador. Asi
   que para los suyos tiramos de Sherdog, que si lo marca con la etiqueta
   estandar itemprop="nationality".

   Con MUCHO cuidado: solo se acepta si el nombre de la ficha coincide
   EXACTAMENTE con el nuestro (sin tildes y sin mayusculas). Si hay la
   menor duda, se deja sin bandera. Mas vale ninguna que una falsa.
   --------------------------------------------------------------------- */
const paisSher = new Map();
let miradasSher = 0;
const TOPE_SHERDOG = Number(process.env.TOPE_SHERDOG || 40);

const sinTildes = t => String(t || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "");
const llaveNombre = t => sinTildes(t).toLowerCase().replace(/[^a-z ]/g, " ")
  .replace(/\b(jr|sr|ii|iii)\b/g, " ").split(/\s+/).filter(Boolean).join(" ");

/* El pais que pone una ficha de Sherdog. Se usa tal cual cuando ya
   sabemos de quien es la ficha (porque venia enlazada en el cartel). */
function paisDeHtmlSher(html) {
  if (!html) return null;
  const n = /itemprop="nationality"[^>]*>([^<]{2,40})</i.exec(html);
  if (n) { const c = codigoDe(n[1]); if (c) return c; }
  const texto = limpia(html.replace(/<[^>]*>/g, " "));
  const c = /([A-Za-z \u00c0-\u024f]{3,30})\s+[^]{0,60}?\bCountry\b/.exec(texto);
  return c ? codigoDe(c[1]) : null;
}

/* La bandera por la ficha enlazada en el cartel. Es mas de fiar que
   buscar por nombre: aqui no hay que adivinar de quien es la ficha. */
async function paisPorFichaSher(ruta, nombre) {
  if (!ruta) return null;
  const clave = "ficha:" + ruta;
  if (paisSher.has(clave)) return paisSher.get(clave);
  if (miradasSher >= TOPE_SHERDOG) return null;
  miradasSher++;
  let cod = null;
  try {
    const html = await bajar("https://www.sherdog.com" + ruta);
    cod = paisDeHtmlSher(html);
  } catch (e) { log(`    sherdog ficha ${ruta}: ${String(e.message || e).slice(0, 80)}`); }
  await new Promise(r => setTimeout(r, 500));
  paisSher.set(clave, cod);
  log(`    sherdog ficha ${nombre || ruta} \u2192 ${cod || "sin pais"}`);
  return cod;
}

async function paisSherdog(nombre) {
  const clave = llaveNombre(nombre);
  if (!clave || clave.split(" ").length < 2) return null;   // un solo nombre: ni lo intento
  if (paisSher.has(clave)) return paisSher.get(clave);
  if (miradasSher >= TOPE_SHERDOG) return null;
  miradasSher++;
  let cod = null;
  try {
    const busca = await bajar("https://www.sherdog.com/stats/fightfinder?SearchTxt=" +
      encodeURIComponent(sinTildes(nombre)));
    if (busca) {
      // de los resultados, el primero cuyo nombre sea exactamente el nuestro
      let ficha = null;
      for (const m of busca.matchAll(/href="(\/fighter\/[^"]+)"[^>]*>([^<]{2,60})</g)) {
        if (llaveNombre(m[2]) === clave) { ficha = m[1]; break; }
      }
      if (!ficha) log(`    sherdog: no hay ninguno que se llame igual que ${nombre}`);
      else {
        await new Promise(r => setTimeout(r, 500));
        const html = await bajar("https://www.sherdog.com" + ficha);
        if (html) {
          // 1) la etiqueta estandar
          const n = /itemprop="nationality"[^>]*>([^<]{2,40})</i.exec(html);
          if (n) cod = codigoDe(n[1]);
          // 2) por si cambian la etiqueta: el nombre va antes de la palabra Country
          if (!cod) {
            const texto = limpia(html.replace(/<[^>]*>/g, " "));
            const c = /([A-Za-z \u00c0-\u024f]{3,30})\s+[^]{0,60}?\bCountry\b/.exec(texto);
            if (c) cod = codigoDe(c[1]);
          }
          // y comprobamos que la ficha es de quien creemos
          const t = /<h1[^>]*>([\s\S]{0,120}?)<\/h1>/i.exec(html);
          const suyo = t ? llaveNombre(t[1].replace(/<[^>]*>/g, " ")) : "";
          if (suyo && suyo !== clave) {
            log(`    sherdog: la ficha era de "${suyo}", no de "${clave}". Lo dejo.`);
            cod = null;
          }
        }
      }
    }
  } catch (e) { log(`    sherdog fallo con ${nombre}: ${String(e.message || e).slice(0, 80)}`); }
  await new Promise(r => setTimeout(r, 500));
  paisSher.set(clave, cod);
  log(`    sherdog ${nombre} \u2192 ${cod || "sin pais"}`);
  return cod;
}

/* Los dos peleadores de un bloque, por el enlace a su ficha. Cada esquina
   tiene dos enlaces (foto y nombre) al mismo sitio, de ahi el quitar repes. */
function slugsDe(bloque) {
  const vistos = [];
  for (const m of bloque.matchAll(/ufc\.com\/athlete\/([a-z0-9-]+)/gi))
    if (!vistos.includes(m[1])) vistos.push(m[1]);
  return [vistos[0] || null, vistos[1] || null];
}

/* Un nombre de pais, pero como PALABRA ENTERA. Buscarlo "a trozos" es
   lo que marcaba de Irán a Richie M-IRAN-da y, de rebote, a su rival. */
function huecoPais(texto, clave) {
  const re = new RegExp("(^|[^a-z])" + clave.replace(/[.*+?^${}()|[\]\\]/g, "\\$&") + "([^a-z]|$)", "g");
  const donde = [];
  let m;
  while ((m = re.exec(texto)) !== null) {
    donde.push(m.index + m[1].length);
    re.lastIndex = m.index + 1;
  }
  return donde;
}

function paises(bloque) {
  const leo = t => {
    const x = limpia(String(t || "")).toLowerCase();
    if (!x || x.length > 40) return null;
    if (PAISES[x]) return PAISES[x];
    for (const k in PAISES) if (huecoPais(x, k).length) return PAISES[k];
    return null;
  };
  // 1) lo mas limpio: el alt de la banderita, "Mexico Flag"
  let trozos = [...bloque.matchAll(/alt="([^"]{2,40}?)\s*flag"/gi)].map(m => m[1]);
  // 2) si no, el texto que hay junto a la clase country
  if (trozos.length < 2)
    trozos = [...bloque.matchAll(/country[^>]*>([\s\S]{0,220}?)<\/div>/gi)]
      .map(m => limpia(m[1].replace(/<[^>]*>/g, " ")));
  // 3) y si tampoco, cualquier nombre de pais suelto en el bloque, en orden
  if (trozos.length < 2) {
    const vistos = [];
    const texto = limpia(bloque.replace(/<[^>]*>/g, " ")).toLowerCase();
    for (const k of Object.keys(PAISES))
      for (const i of huecoPais(texto, k)) vistos.push([i, PAISES[k]]);
    vistos.sort((a, b) => a[0] - b[0]);
    if (vistos.length >= 2) return [vistos[0][1], vistos[1][1]];
    return [null, null];
  }
  return [leo(trozos[0]), leo(trozos[1])];
}

// El puesto de cada uno en el ranking de su peso, tal y como lo pone la UFC:
// "#8", o "C" si es el campeón. Si uno no está rankeado, viene vacío y lo
// dejamos en null. Devuelve siempre [esquina roja, esquina azul].
function rangos(bloque) {
  const trozos = [...bloque.matchAll(/corner-rank[^>]*>([\s\S]{0,120}?)<\/div>/g)]
    .map(m => limpia(m[1].replace(/<[^>]*>/g, " ")));
  const leo = t => {
    if (/^\s*C\s*$/i.test(t) || /champ/i.test(t)) return "Campeón";
    const n = (t.match(/#?\s*(\d{1,2})/) || [])[1];
    return n ? "#" + n : null;
  };
  if (trozos.length >= 2) return [leo(trozos[0]), leo(trozos[1])];
  return [null, null];
}

/* ---------------------------------------------------------------------
   El lector de bloques se deja peleas. En el UFC 336, por ejemplo, lee
   cinco de nueve: se come el combate del titulo (que va arriba del todo,
   en otro bloque) y las ultimas preliminares.

   Asi que ademas se leen TODOS los enlaces a fichas de peleador en el
   orden en que salen en la pagina, y se emparejan de dos en dos. Eso no
   depende de como maqueten los bloques.

   Pero no se usa a ciegas: solo se acepta si reproduce todas las peleas
   que el lector de bloques ya leia bien. Si no, se avisa y se sigue con
   el de siempre.
   --------------------------------------------------------------------- */
function genteUFC(html) {
  const cuerpo = html.replace(/<script[\s\S]*?<\/script>/gi, " ");
  const deSlug = sl => sl.split("-")
    .map(w => w ? w[0].toUpperCase() + w.slice(1) : w).join(" ");
  const gente = [];
  for (const m of cuerpo.matchAll(
      /href="(?:https?:\/\/www\.ufc\.com)?\/athlete\/([a-z0-9-]+)"[^>]*>([\s\S]{0,200}?)<\/a>/gi)) {
    const slug = m[1];
    let n = limpia(m[2].replace(/<[^>]*>/g, " "));
    // El nombre escrito es mejor que el sacado del slug, que pierde las
    // tildes y los guiones: "jose-montanha" daria "Jose Montanha" en vez
    // de "Jose Montanha" con su tilde. Se marca de donde viene.
    const bueno = !!(n && n.length >= 3 && n.length <= 60 && !/\d/.test(n));
    if (!bueno) n = deSlug(slug);
    // Cada peleador suele venir enlazado dos veces seguidas (la foto y el
    // nombre). Son el mismo: nos quedamos con el mejor nombre de los dos.
    const ult = gente[gente.length - 1];
    if (ult && ult.slug === slug) { if (bueno && !ult.bueno) { ult.n = n; ult.bueno = true; } continue; }
    gente.push({ n, slug, bueno });
  }
  return gente;
}

const mismoPar = (x, y) => {
  const p = (a, b) => norm(sinSufijo(a)) === norm(sinSufijo(b)) ||
                      apellido(norm(a)) === apellido(norm(b));
  return (p(x.a, y.a) && p(x.b, y.b)) || (p(x.a, y.b) && p(x.b, y.a));
};

function peleasPorEnlaces(html) {
  const gente = genteUFC(html);
  const pares = [];
  for (let i = 0; i + 1 < gente.length; i += 2) {
    if (gente[i].slug === gente[i + 1].slug) { i -= 1; continue; }
    pares.push({ a: gente[i].n, b: gente[i + 1].n,
                 aSlug: gente[i].slug, bSlug: gente[i + 1].slug });
  }
  return { gente, pares };
}

/* Un vistazo al texto pelado de un bloque, para ver que hay dentro
   cuando no conseguimos sacarle los nombres. */
function ojeada(b, cuanto) {
  return limpia(b.replace(/<script[\s\S]*?<\/script>/gi, " ")
                 .replace(/<[^>]*>/g, " ")).slice(0, cuanto || 220);
}

/* En bastantes bloques la UFC solo marca el nombre de UNO de los dos
   rincones. El otro esta ahi, pero suelto en el texto, en la linea del
   titular: "... Live now Joshua Van vs Manel Kape Round Time Method ...".
   Asi que cuando los nombres marcados no dan para una pelea, se saca el
   par de ahi.

   "Round Time Method" es la cabecera de la tabla del resultado y solo
   sale en los bloques que son una pelea de verdad. Eso nos sirve de
   filtro: los bloques sueltos de maquetacion no la llevan y se siguen
   descartando solos. */
function parDelTexto(b) {
  const t = ojeada(b, 1500);
  const i = t.search(/Round\s+Time\s+Method/i);
  if (i < 0) return null;
  const trozo = t.slice(Math.max(0, i - 140), i);
  const lados = trozo.split(/\s+vs\.?\s+/i);
  if (lados.length < 2) return null;

  const limpiaLado = x => limpia(String(x)
    .replace(/^[\s\S]*\bBouts?\b/i, " ")   // fuera la categoria y todo lo de antes
    .replace(/\bLive now\b/ig, " ")
    .replace(/#\s*\d+/g, " ")              // los puestos del ranking
    .replace(/(^|\s)C(\s|$)/g, " ")        // la C de campeon
    .replace(/[">\u00b7\-\u2013]+/g, " "));

  const a = limpiaLado(lados[lados.length - 2]);
  const c = limpiaLado(lados[lados.length - 1]);
  const vale = n => n && n.length >= 3 && n.length <= 45 && /[a-z]/i.test(n) && n.split(/\s+/).length <= 5;
  if (!vale(a) || !vale(c) || norm(a) === norm(c)) return null;
  return [a, c];
}

function peleasUFC(html) {
  const out = [];
  const trozos = html.split('c-listing-fight__content');
  let sinNombres = 0, rescatadas = 0;
  for (let i = 1; i < trozos.length; i++) {
    const b = trozos[i].slice(0, 6000);
    const nombres = [...b.matchAll(/c-listing-fight__corner-given-name[^>]*>([^<]*)<[\s\S]{0,200}?c-listing-fight__corner-family-name[^>]*>([^<]*)</g)]
      .map(m => limpia(m[1] + " " + m[2]));
    // Los nombres marcados no dan para una pelea: o falta uno, o viene el
    // mismo dos veces porque solo hay un rincon marcado. Se mira el texto.
    if (nombres.length < 2 || norm(nombres[0]) === norm(nombres[1])) {
      const par = parDelTexto(b);
      if (!par) {
        sinNombres++;
        if (sinNombres <= 3 && /Round\s+Time\s+Method/i.test(b)) {
          log(`    [bloque ${i}] era una pelea y no he sabido leerla`);
          log(`      dentro pone: ${ojeada(b)}`);
        }
        continue;
      }
      // Si uno de los dos venia marcado, ese manda: lleva tildes y
      // mayusculas bien puestas. El otro sale del texto.
      if (nombres.length) {
        const m = norm(nombres[0]);
        if (norm(par[0]) === m) par[0] = nombres[0];
        else if (norm(par[1]) === m) par[1] = nombres[0];
      }
      rescatadas++;
      log(`  rescatada del texto: ${par[0]} vs ${par[1]}`);
      nombres.length = 0;
      nombres.push(par[0], par[1]);
    }
    const cls = limpia((b.match(/c-listing-fight__class-text[^>]*>([^<]*)</) || [])[1] || "");
    const peso = pesoEn(cls);
    const rk = rangos(b), pa = paises(b), sl = slugsDe(b);
    out.push({
      a: nombres[0], b: nombres[1],
      aRank: rk[0] || null, bRank: rk[1] || null,
      aPais: pa[0] || null, bPais: pa[1] || null,
      aSlug: sl[0] || null, bSlug: sl[1] || null,
      categoria: peso ? PESO_ES[peso] + (/title/i.test(cls) ? " · título" : "") : cls,
      titulo: /title/i.test(cls),
      ganador: null, metodo: null
    });
  }

  log(`  bloques en la pagina: ${trozos.length - 1} \u00b7 leidos: ${out.length} \u00b7 rescatadas del texto: ${rescatadas} \u00b7 perdidas: ${sinNombres}`);

  // ---- segunda lectura, por enlaces, para no dejarse ninguna ----
  const { gente, pares } = peleasPorEnlaces(html);
  log(`  bloques: ${out.length} peleas \u00b7 enlaces: ${pares.length} peleas (${gente.length} peleadores)`);
  if (pares.length > out.length) {
    const faltan = out.filter(o => !pares.some(p => mismoPar(o, p)));
    if (faltan.length) {
      log(`  los enlaces NO reproducen ${faltan.length} de las que ya leia bien: me quedo con el lector de siempre`);
      for (const f of faltan.slice(0, 3)) log(`    sin reproducir: ${f.a} vs ${f.b}`);
    } else if (pares.length > 20) {
      log(`  por enlaces salen ${pares.length} peleas, demasiadas para fiarse: me quedo con el lector de siempre`);
    } else {
      // Se usan los pares (que vienen completos y en orden) y se les pega
      // encima lo que el lector de bloques sepa de cada uno: ranking,
      // categoria, titulo y pais.
      const juntas = pares.map(p => {
        const b = out.find(o => mismoPar(o, p));
        if (!b) { log(`    RECUPERADA: ${p.a} vs ${p.b}`); 
          return { a: p.a, b: p.b, aRank: null, bRank: null, aPais: null, bPais: null,
                   aSlug: p.aSlug, bSlug: p.bSlug, categoria: "", titulo: false,
                   ganador: null, metodo: null }; }
        // el orden de los dos rincones lo manda el lector de bloques
        return { ...b, aSlug: b.aSlug || p.aSlug, bSlug: b.bSlug || p.bSlug };
      });
      log(`  uso la lectura por enlaces: ${juntas.length} peleas (${juntas.length - out.length} recuperadas)`);
      return juntas;
    }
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

const MESES_EN = ["January","February","March","April","May","June","July","August","September","October","November","December"];

// La fecha buena está en la descripción ("... On December 12, 2026").
// Los data-timestamp de la página incluyen fechas de artículos viejos, así que
// solo me quedo con los que caen en ese día, y de esos el más temprano = arranque.
function fechaUFC(html, slug) {
  const desc = (html.match(/<meta (?:property|name)="(?:og:)?description" content="([^"]*)"/) || [])[1] || "";
  let m = limpia(desc).match(/On ([A-Z][a-z]+) (\d{1,2}), (\d{4})/);
  if (!m) m = (slug || "").match(/(january|february|march|april|may|june|july|august|september|october|november|december)-(\d{1,2})-(\d{4})/i);
  if (!m) return null;
  const mes = MESES_EN.findIndex(x => x.toLowerCase() === m[1].toLowerCase());
  if (mes < 0) return null;
  const dia = Date.UTC(Number(m[3]), mes, Number(m[2]));
  let base = dia;
  // ufc.com/events solo lista veladas que están por venir: si sale una fecha
  // ya pasada, es que el año viene mal escrito en la página. Le sumo un año.
  if (base < Date.now() - 2 * 864e5) {
    log(`  ojo: la página decía ${new Date(base).toISOString().slice(0,10)}, que ya pasó. Le sumo un año.`);
    base = Date.UTC(Number(m[3]) + 1, mes, Number(m[2]));
  }
  const ts = [...html.matchAll(/data-timestamp="(\d{9,10})"/g)].map(x => Number(x[1]) * 1000)
    .filter(t => t > base - 12 * 36e5 && t < base + 48 * 36e5);
  return new Date(ts.length ? Math.min(...ts) : base + 20 * 36e5);
}

function nombreUFC(html, slug) {
  const desc = limpia((html.match(/<meta (?:property|name)="(?:og:)?description" content="([^"]*)"/) || [])[1] || "");
  const m = desc.match(/Of (UFC [^,]+?),\s+Live/i) || desc.match(/(UFC [^,]+?),\s+Live/i);
  if (m) return limpia(m[1]);
  const t = limpia((html.match(/<meta property="og:title" content="([^"]*)"/) || [])[1] || "").replace(/\s*\|\s*UFC\s*$/i, "");
  return t || slug;
}

async function veladaUFC(slug) {
  log(`\n--- UFC: ${slug} ---`);
  const html = await bajar("https://www.ufc.com/event/" + slug);
  if (!html) return null;
  const fecha = fechaUFC(html, slug);
  const nombre = nombreUFC(html, slug);
  const peleas = peleasUFC(html);
  log(`  nombre: ${nombre}`);
  log(`  fecha:  ${fecha ? fecha.toISOString() : "NO ENCONTRADA"}`);
  log(`  peleas: ${peleas.length}`);
  if (!peleas.length) log("  muestra:", muestra(html, "c-listing-fight"));
  return { nombre, fecha, peleas, promotora: "UFC", ext: "ufc:" + slug };
}

// =====================================================================
//  WOW POR SHERDOG
// ---------------------------------------------------------------------
//  El WOW publica su cartelera tarde. Sherdog la suele tener antes, asi
//  que la miramos ahi primero y la usamos. Cuando la web oficial del WOW
//  publique la suya, esa manda: Sherdog es un adelanto, no la verdad.
//
//  Todo esto es opcional. Si Sherdog no contesta (que puede pasar: corta
//  el trafico de servidores), se dice en el registro y se sigue con la
//  web oficial exactamente como hasta ahora. No rompe nada.
// =====================================================================
const SHER_ORG = process.env.SHERDOG_WOW ||
  "https://www.sherdog.com/organizations/The-Way-of-Warrior-16398";
const TOPE_SHER_EVENTOS = Number(process.env.TOPE_SHER_EVENTOS || 10);
let sherdogContesta = null;   // null = sin probar, true/false = ya lo sabemos

const MESES_EN3 = ["jan","feb","mar","apr","may","jun","jul","aug","sep","oct","nov","dec"];

/* La fecha de la velada. Primero la que la propia pagina marca como fecha
   de inicio; si no, la escrita ("Jan 30, 2027"). */
function fechaSherdog(html) {
  let m = html.match(/itemprop=["']startDate["'][^>]*content=["']([0-9]{4}-[0-9]{2}-[0-9]{2})/i)
       || html.match(/content=["']([0-9]{4}-[0-9]{2}-[0-9]{2})[^"']*["'][^>]*itemprop=["']startDate["']/i)
       || html.match(/datetime=["']([0-9]{4}-[0-9]{2}-[0-9]{2})/i);
  if (m) return new Date(m[1] + "T19:00:00Z");
  const t = limpia(html.replace(/<script[\s\S]*?<\/script>/gi, " "));
  m = t.match(/\b([A-Za-z]{3})[a-z]*\.?\s+(\d{1,2}),?\s+(20\d{2})\b/);
  if (m) {
    const mes = MESES_EN3.indexOf(m[1].toLowerCase());
    if (mes >= 0) return new Date(Date.UTC(+m[3], mes, +m[2], 19, 0));
  }
  return null;
}

/* Los combates. Se sacan de los enlaces a fichas de peleador, que es lo
   mas estable de la pagina, y se emparejan de dos en dos en el orden en
   que salen. Cada peleador suele venir enlazado dos veces seguidas (foto
   y nombre), asi que se quitan las repeticiones pegadas. */
function peleasSherdog(html) {
  const cuerpo = html.replace(/<script[\s\S]*?<\/script>/gi, " ");
  // Se guarda tambien la direccion de la ficha de cada uno: con ella la
  // bandera sale de su pagina directamente, sin buscarlo por nombre (que
  // es donde se confundian los que se llaman parecido).
  const gente = [];
  for (const m of cuerpo.matchAll(/href=["'](?:https:\/\/www\.sherdog\.com)?(\/fighter\/[^"']+)["'][^>]*>([\s\S]{0,120}?)<\/a>/g)) {
    const n = limpia(m[2]);
    if (!n || n.length < 2 || n.length > 60) continue;
    if (/^\d|^(vs|record|more|see all)$/i.test(n)) continue;
    if (gente.length && norm(gente[gente.length - 1].n) === norm(n)) continue;  // foto + nombre
    gente.push({ n, ficha: m[1] });
  }
  const nombres = gente.map(g => g.n);
  const peleas = [];
  for (let i = 0; i + 1 < gente.length; i += 2) {
    if (norm(gente[i].n) === norm(gente[i + 1].n)) { i -= 1; continue; }
    peleas.push({ a: gente[i].n, b: gente[i + 1].n,
                  aFicha: gente[i].ficha, bFicha: gente[i + 1].ficha,
                  categoria: "", titulo: false });
  }
  if (!peleas.length) log("  muestra:", muestra(cuerpo, "/fighter/"));
  else log(`  peleadores encontrados: ${nombres.length} \u2192 ${peleas.length} combates`);
  log(`  primeros nombres: ${nombres.slice(0, 8).join(" | ") || "(ninguno)"}`);
  return peleas;
}

/* Las veladas del WOW que Sherdog tiene publicadas y aun no han pasado. */
async function veladasSherdog() {
  log("\n--- Sherdog: ficha del WOW ---");
  const html = await bajar(SHER_ORG);
  if (!html) {
    sherdogContesta = false;
    log("  >>> SHERDOG NO CONTESTA. Sigo solo con la web oficial del WOW.");
    return [];
  }
  sherdogContesta = true;
  log("  >>> SHERDOG CONTESTA BIEN.");
  const vistas = new Set(), urls = [];
  for (const m of html.matchAll(/href=["'](?:https:\/\/www\.sherdog\.com)?(\/events\/[A-Za-z0-9._%-]+-\d+)["']/g)) {
    if (vistas.has(m[1])) continue;
    vistas.add(m[1]); urls.push(m[1]);
  }
  log(`  ${urls.length} veladas enlazadas en la ficha`);
  if (!urls.length) { log("  muestra:", muestra(html, "/events/")); return []; }
  log(`  las primeras: ${urls.slice(0, 6).join("  ")}`);

  // La ficha lista primero las que estan por venir y luego las pasadas, de
  // mas nueva a mas vieja. Asi que en cuanto salen dos pasadas seguidas, el
  // resto son pasadas tambien: no hace falta bajarse 60 paginas para nada.
  const fuera = [];
  let pasadasSeguidas = 0;
  for (const u of urls.slice(0, TOPE_SHER_EVENTOS)) {
    if (pasadasSeguidas >= 2) { log(`\n  ya solo quedan veladas pasadas: no sigo bajando`); break; }
    log(`\n--- Sherdog: ${u} ---`);
    const h = await bajar("https://www.sherdog.com" + u);
    if (!h) continue;
    const fecha = fechaSherdog(h);
    if (!fecha) { log("  sin fecha: la salto"); continue; }
    if (fecha.getTime() < Date.now() - 2 * 864e5) {
      log(`  ya pasada (${fecha.toISOString().slice(0,10)}): la salto`);
      pasadasSeguidas++; continue; }
    pasadasSeguidas = 0;
    const nombre = limpia((h.match(/<h1[^>]*>([\s\S]*?)<\/h1>/i) || [])[1] || "")
                     .replace(/\s*-\s*$/, "") || u.split("/").pop().replace(/-\d+$/, "").replace(/-/g, " ");
    const peleas = peleasSherdog(h);
    log(`  ${nombre} \u2014 ${fecha.toISOString().slice(0, 10)} \u2014 ${peleas.length} combates`);
    fuera.push({ nombre, fecha, peleas, promotora: "WOW FC",
                 ext: "wow:sherdog-" + u.split("/").pop(),
                 num: Number((nombre.match(/\d+/) || [0])[0]), deSherdog: true });
  }
  log(`\n  Sherdog me da ${fuera.length} velada(s) por venir`);
  return fuera;
}

/* Junta las dos fuentes. La web oficial del WOW manda siempre que tenga
   algo que decir; Sherdog solo rellena lo que falta. Se emparejan por
   numero de velada, y si no hay numero, por fecha. */
function juntaWOW(oficiales, deSherdog) {
  const mismo = (a, b) => (a.num && b.num && a.num === b.num) ||
    (a.fecha && b.fecha && a.fecha.toISOString().slice(0, 10) === b.fecha.toISOString().slice(0, 10));
  const salida = oficiales.slice();
  for (const s of deSherdog) {
    const o = salida.find(x => mismo(x, s));
    if (!o) {
      log(`  ${s.nombre}: solo la tiene Sherdog. La uso tal cual.`);
      salida.push(s);
      continue;
    }
    // La oficial manda. Sherdog solo tapa agujeros.
    if (!o.fecha && s.fecha) { log(`  ${o.nombre}: la fecha la pongo de Sherdog (${s.fecha.toISOString().slice(0,10)})`); o.fecha = s.fecha; }
    if (!o.peleas.length && s.peleas.length) { log(`  ${o.nombre}: el cartel lo pongo de Sherdog (${s.peleas.length} combates)`); o.peleas = s.peleas; }
    else if (o.peleas.length && s.peleas.length && o.peleas.length !== s.peleas.length)
      log(`  ${o.nombre}: la oficial dice ${o.peleas.length} combates y Sherdog ${s.peleas.length}. Me quedo con la oficial.`);
  }
  return salida;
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
    const nom = limpia((b.match(/wow-fight-name[^>]*>([\s\S]*?)<\/h3>/) || [])[1] || "");
    const par = nom.split(/\s+vs\.?\s+/i);
    if (par.length !== 2 || !par[0] || !par[1]) continue;
    if (norm(par[0]) === norm(par[1])) { log(`  descarto pelea mal leída: ${nom}`); continue; }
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

const MESES_ES = ["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];

function fechaWOW(html) {
  const t = limpia(html);
  // "12 de diciembre de 2026" / "12 DICIEMBRE 2026" / "12 dic 2026"
  let m = t.match(/(\d{1,2})\s*(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-zñ]*\.?\s*(?:de\s+)?(20\d{2})/i);
  if (m) {
    const mes = MESES_ES.findIndex(x => x.slice(0, 3) === m[2].toLowerCase().slice(0, 3));
    if (mes >= 0) return new Date(Date.UTC(Number(m[3]), mes, Number(m[1]), 18));
  }
  m = t.match(/(\d{1,2})[\/.-](\d{1,2})[\/.-](20\d{2})/);
  if (m) return new Date(Date.UTC(Number(m[3]), Number(m[2]) - 1, Number(m[1]), 18));
  return null;
}

function nombreWOW(slug) {
  return slug.split("-").map(x => /^\d+$/.test(x) ? x : x.charAt(0).toUpperCase() + x.slice(1))
    .join(" ").replace(/^Wow/i, "WOW");
}

async function veladaWOW(slug) {
  log(`\n--- WOW: ${slug} ---`);
  const html = await bajar("https://www.wowmma.com/wow-events/" + slug);
  if (!html) return null;
  const nombre = nombreWOW(slug);
  const fecha = fechaWOW(html);
  const peleas = peleasWOW(html);
  const pro = peleas.filter(p => !p.academy).length;
  log(`  nombre: ${nombre}`);
  log(`  fecha:  ${fecha ? fecha.toISOString() : "NO ENCONTRADA"}`);
  log(`  peleas: ${peleas.length}  (${pro} profesionales, ${peleas.length - pro} Academy)`);
  if (!peleas.length) log("  muestra:", muestra(html, "wow-result-fight-element"));
  // diagnóstico: todas las fechas que aparecen en la página, con lo que las rodea
  const cand = [...limpia(html).matchAll(/(\d{1,2})\s*(?:de\s+)?(ene|feb|mar|abr|may|jun|jul|ago|sep|oct|nov|dic)[a-zñ]*\.?\s*(?:de\s+)?(20\d{2})/gi)];
  log(`  fechas que aparecen en la página: ${cand.length}`);
  for (const c of cand.slice(0, 5)) {
    const t = limpia(html);
    log(`     "${c[0]}"  ->  ...${t.slice(Math.max(0, c.index - 90), c.index + 60)}...`);
  }
  return { nombre, fecha, peleas, promotora: "WOW FC", ext: "wow:" + slug };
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

// "Jr.", "Sr." y los numeritos NO son apellidos. ufc.com escribe
// "Steve Garcia Jr." y The Odds API también: si nos quedamos con la última
// palabra, el apellido sale "jr", no empareja con nada y la misma pelea
// acaba duplicada en dos veladas. Mismo arreglo que en sync.mjs.
const SUFIJOS = new Set(["jr", "jnr", "sr", "snr", "ii", "iii", "iv", "junior", "senior"]);
const sinSufijo = s => norm(s).split(" ").filter(x => x && !SUFIJOS.has(x)).join(" ");
const apellido = s => {
  const t = sinSufijo(s).split(" ").filter(Boolean);
  return t[t.length - 1] || "";
};
const misma = (x, y) => {
  const a1 = sinSufijo(x.a), b1 = sinSufijo(x.b),
        a2 = sinSufijo(y.a_nombre), b2 = sinSufijo(y.b_nombre);
  const par = (p, q) => p === q || apellido(p) === apellido(q);
  return (par(a1, a2) && par(b1, b2)) || (par(a1, b2) && par(b1, a2));
};

// escribe de verdad, o solo cuenta lo que haría si estamos en seco
async function escribe(ruta, opts, queHaria) {
  if (SECO) { log(`  [en seco] ${queHaria}`); return [{}]; }
  return sb(ruta, opts);
}

async function guardar(velada) {
  // Una velada sin peleas SI se guarda, siempre que traiga fecha propia:
  // asi aparece en la app en cuanto la promotora anuncia el dia, y se va
  // llenando sola segun publica el cartel. Sin fecha no se crea (mas
  // abajo), porque una velada sin dia no se puede ni colocar en el
  // calendario ni exportar a la cartelera.
  if (!velada) return;
  const evs = await sb(`eventos?select=id,nombre,promotora,fecha,ext_id`);
  let ev = evs.find(e => e.ext_id === velada.ext);
  if (!ev && velada.fecha) {
    const d = velada.fecha.toISOString().slice(0, 10);
    ev = evs.find(e => (e.promotora || "").toUpperCase().includes(velada.promotora.split(" ")[0])
      && String(e.fecha).slice(0, 10) === d);
  }
  if (!ev) {
    // Por nombre, pero sin perder el numero: norm() se come los digitos y
    // "WOW 35 - Madrid" y "WOW 37 - Madrid" acabarian siendo el mismo.
    const llave = n => (n || "").normalize("NFD").replace(/[\u0300-\u036f]/g, "")
      .toLowerCase().replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();
    ev = velada.nombre && evs.find(e => llave(e.nombre) === llave(velada.nombre));
  }
  if (!ev) {
    if (!velada.fecha) { log(`  sin fecha y sin velada previa: no la creo`); return; }
    if (SECO) { log(`  [en seco] crearía la velada "${velada.nombre}" con sus ${velada.peleas.length} peleas`); return; }
    [ev] = await sb("eventos", { method: "POST", body: JSON.stringify({
      nombre: velada.nombre, promotora: velada.promotora, disciplina: "mma",
      fecha: velada.fecha.toISOString(), ext_id: velada.ext }) });
    log(`  velada creada: ${ev.nombre}`);
  } else {
    log(`  velada existente: ${ev.nombre}`);
    if (!ev.ext_id) await escribe(`eventos?id=eq.${ev.id}`,
      { method: "PATCH", body: JSON.stringify({ ext_id: velada.ext }) },
      `le pondría el código ${velada.ext}`);
  }

  const hay = await sb(`peleas?evento_id=eq.${ev.id}&select=id,a_nombre,b_nombre,ext_id,orden,ausencias,res_ganador,a_record,b_record,a_pais,b_pais`);

  // ---------- 1. peleas nuevas ----------
  let nuevas = 0, rangosAl = 0;
  for (const [n, p] of velada.peleas.entries()) {
    const ya = hay.find(h => misma(p, h));
    if (ya) {
      // Ya estaba: lo único que puede haber cambiado es el puesto en el
      // ranking, que se mueve después de cada velada.
      const cambio = {};
      if ((p.aRank || "") !== (ya.a_record || "")) cambio.a_record = p.aRank || "";
      if ((p.bRank || "") !== (ya.b_record || "")) cambio.b_record = p.bRank || "";
      // El pais se busca UNA sola vez por peleador: si ya lo tenemos
      // guardado, ni se mira la ficha. Por eso esto no cuesta nada en
      // las vueltas siguientes.
      // El sitio en el cartel. Las peleas que ya estaban conservaban su
      // numero viejo, asi que al rescatar peleas nuevas se mezclaban y
      // salian dos con el mismo numero. Se renumeran todas segun el orden
      // en que vienen en la pagina, pero SOLO si hemos leido al menos
      // tantas como hay guardadas: si una vez leemos de menos, mejor no
      // tocar nada que dejar el cartel peor.
      if (velada.peleas.length >= hay.length && ya.orden !== n) cambio.orden = n;
      if (!ya.a_pais) { const c = p.aPais || await paisDeFicha(p.aSlug) || await paisPorFichaSher(p.aFicha, p.a) || await paisPorNombreUFC(p.a) || await paisSherdog(p.a); if (c) cambio.a_pais = c; }
      if (!ya.b_pais) { const c = p.bPais || await paisDeFicha(p.bSlug) || await paisPorFichaSher(p.bFicha, p.b) || await paisPorNombreUFC(p.b) || await paisSherdog(p.b); if (c) cambio.b_pais = c; }
      if (Object.keys(cambio).length) {
        await escribe(`peleas?id=eq.${ya.id}`, { method: "PATCH", body: JSON.stringify(cambio) },
          `actualizaría ${Object.keys(cambio).join(", ")} de ${p.a} vs ${p.b}`);
        rangosAl++;
      }
      continue;
    }
    await escribe("peleas", { method: "POST", body: JSON.stringify({
      evento_id: ev.id, a_nombre: p.a, b_nombre: p.b,
      // La columna a_record guarda el puesto en el ranking, y NO admite
      // nulos. Un peleador sin ranking (los del WOW, y los de la UFC que
      // no estan clasificados) tiene que entrar como cadena vacia o la
      // base rechaza la pelea entera.
      // OJO: a_record, b_record y categoria son obligatorias. Tienen valor
      // por defecto (cadena vacia), pero mandarles null EXPLICITO se salta
      // el valor por defecto y la base rechaza la pelea entera. Asi que
      // aqui nunca va null: o el dato, o cadena vacia.
      a_record: p.aRank || "", b_record: p.bRank || "",
      a_pais: p.aPais || await paisDeFicha(p.aSlug) || await paisPorFichaSher(p.aFicha, p.a) || await paisPorNombreUFC(p.a) || await paisSherdog(p.a) || null,
      b_pais: p.bPais || await paisDeFicha(p.bSlug) || await paisPorFichaSher(p.bFicha, p.b) || await paisPorNombreUFC(p.b) || await paisSherdog(p.b) || null,
      categoria: p.categoria || "", titulo: !!p.titulo,
      // OJO con el orden: la app y el exportador ordenan de menor a mayor,
      // asi que el estelar tiene que llevar el numero MAS BAJO. Las peleas
      // se leen de la web con el estelar primero, o sea que vale el indice
      // tal cual. Antes aqui iba "length - n", que lo dejaba del reves y
      // sacaba la primera preliminar como si fuera el combate estelar.
      orden: n, fuente: "casa",
      ext_id: `${velada.ext}#${norm(p.a).replace(/ /g, "-")}-${norm(p.b).replace(/ /g, "-")}` }) },
      `metería: ${p.a} vs ${p.b}`);
    nuevas++;
  }
  log(`  peleas nuevas: ${nuevas} (ya estaban ${velada.peleas.length - nuevas})`);
  if (rangosAl) log(`  rankings actualizados: ${rangosAl}`);
  if (miradas) log(`  fichas de peleador miradas: ${miradas} (tope ${TOPE_FICHAS})`);
  if (miradasSher) log(`  consultas a Sherdog: ${miradasSher} (tope ${TOPE_SHERDOG})`);
  const sinRango = velada.peleas.filter(p => !p.aRank && !p.bRank).length;
  if (sinRango === velada.peleas.length && velada.peleas.length)
    log(`  ! ninguna pelea traía ranking: puede que la UFC haya cambiado la página`);
 

  // ---------- 2. peleas que se han caído del cartel ----------
  // Solo toco las que metió este robot. Las que has puesto tú a mano no
  // las cuenta: si tú la has metido, tú decides cuándo quitarla.
  const prefijo = velada.ext + "#";
  const mias = hay.filter(h => (h.ext_id || "").startsWith(prefijo) && !h.res_ganador);
  const futura = ev.fecha && new Date(ev.fecha).getTime() > Date.now();

  if (velada.peleas.length < 3) {
    log(`  solo he leído ${velada.peleas.length} peleas: no me fío, no anulo nada`);
  } else if (!futura) {
    log(`  velada ya empezada: no anulo nada`);
  } else {
    let anuladas = 0, vigiladas = 0, vueltas = 0;
    for (const h of mias) {
      const sigue = velada.peleas.some(p => misma(p, h));
      const n = Number(h.ausencias || 0);
      if (sigue) {
        if (n > 0) {
          await escribe(`peleas?id=eq.${h.id}`, { method: "PATCH", body: JSON.stringify({ ausencias: 0 }) },
            `ha vuelto al cartel: ${h.a_nombre} vs ${h.b_nombre}`);
          vueltas++;
        }
        continue;
      }
      const n2 = n + 1;
      if (n2 >= AUSENCIAS_MAX) {
        await escribe(`peleas?id=eq.${h.id}`, { method: "PATCH", body: JSON.stringify({
          res_ganador: "NC", res_detalle: "Combate caído del cartel", ausencias: n2 }) },
          `ANULARÍA: ${h.a_nombre} vs ${h.b_nombre}`);
        log(`  ✕ anulada: ${h.a_nombre} vs ${h.b_nombre}`);
        anuladas++;
      } else {
        await escribe(`peleas?id=eq.${h.id}`, { method: "PATCH", body: JSON.stringify({ ausencias: n2 }) },
          `la pondría en observación (${n2}/${AUSENCIAS_MAX}): ${h.a_nombre} vs ${h.b_nombre}`);
        log(`  ? ya no aparece (${n2}/${AUSENCIAS_MAX}): ${h.a_nombre} vs ${h.b_nombre}`);
        vigiladas++;
      }
    }
    if (anuladas || vigiladas || vueltas)
      log(`  caídas: ${anuladas} anuladas, ${vigiladas} en observación, ${vueltas} recuperadas`);
  }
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
  const wows = [];
  for (const s of await eventosWOW()) {
    const v = await veladaWOW(s);
    if (v) wows.push({ ...v, num: Number((s.match(/\d+/) || [0])[0]) });
  }
  // Si dos veladas dicen la misma fecha, esa fecha es el cartel de "próximo evento"
  // que la web repite en todas las páginas. Entonces solo vale la de número más alto.
  const porFecha = {};
  for (const v of wows) if (v.fecha) (porFecha[v.fecha.toISOString().slice(0,10)] ||= []).push(v);
  for (const [dia, lista] of Object.entries(porFecha)) {
    if (lista.length < 2) continue;
    // Antes me quedaba con la del numero mas alto, suponiendo que el cartel
    // de "proximo evento" era suyo. Eso es adivinar: si el proximo es el 36,
    // le estaba colgando su fecha al 37. Una fecha real en la velada que no
    // es confunde igual que una inventada. Asi que si varias paginas dicen
    // lo mismo, esa fecha no vale para ninguna: ya la pondran cuando la
    // publiquen de verdad.
    log(`\n  ${lista.length} veladas del WOW dicen la misma fecha (${dia}): no me fio de ninguna`);
    for (const v of lista) v.fecha = null;
  }
  // Sherdog suele publicar el cartel del WOW antes que la web oficial.
  // Se mira despues para que la oficial siga mandando en lo que coincida.
  log("\n================ SHERDOG (adelanto del WOW) ================");
  let juntas = wows;
  try {
    const sher = await veladasSherdog();
    if (sher.length) {
      log("\n--- juntando las dos fuentes ---");
      juntas = juntaWOW(wows, sher);
    }
  } catch (e) {
    log("  Sherdog ha fallado (" + String(e.message || e).slice(0, 120) + "). Sigo con la oficial.");
  }
  log(`\n  >>> SHERDOG: ${sherdogContesta === true ? "CONTESTA" : sherdogContesta === false ? "NO CONTESTA" : "no se ha llegado a probar"}`);

  for (const v of juntas) {
    if (v.fecha && v.fecha.getTime() < limite && v.fecha.getTime() > Date.now() - 2 * 864e5) todas.push(v);
    else log(`  ${v.nombre}: ya pasada, fuera de plazo o sin fecha fiable. La salto.`);
  }

  log("\n================ RESUMEN ================");
  for (const v of todas) {
    log(`\n${v.promotora} — ${v.nombre}${v.fecha ? " — " + v.fecha.toISOString().slice(0, 16).replace("T", " ") : ""}`);
    for (const p of v.peleas) log(`   ${p.a}  vs  ${p.b}${p.categoria ? "   [" + p.categoria + "]" : ""}${p.titulo ? " *título*" : ""}`);
  }

  log(SECO ? "\n========== LO QUE HARÍA (sin tocar nada) ==========" : "\n================ GUARDANDO ================");
  // Si una velada da problemas, se apunta y se sigue con las demas. Antes
  // un fallo tonto en la primera dejaba sin actualizar todo lo que venia
  // detras, y encima el robot salia con error.
  let fallos = 0;
  for (const v of todas) {
    log(`\n${v.promotora} — ${v.nombre}`);
    try { await guardar(v); }
    catch (e) { fallos++; log(`  FALLO guardando esta velada: ${String(e.message || e).slice(0, 900)}`); }
  }
  if (fallos) log(`\n  ${fallos} velada(s) no se han podido guardar. Las demas si.`);
}

main().catch(e => { console.error("ERROR:", e.message); process.exit(1); });
