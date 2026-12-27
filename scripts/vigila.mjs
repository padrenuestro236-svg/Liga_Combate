// =====================================================================
//  Liga Combate — el vigilante
//
//  Mirar a mano cada dia si los robots han hecho su trabajo es como no
//  mirarlo: un dia se te olvida y justo ese falla. Esto lo mira solo
//  cada manana y SOLO da guerra cuando hay algo roto.
//
//  Si falla, GitHub te manda un correo. Si no dice nada, es que va bien.
//  El silencio es la buena noticia.
//
//  Qué vigila:
//   1. Que haya veladas proximas (si no, el robot de carteleras murio).
//   2. Que las peleas cercanas tengan cuotas (si no, no se puede apostar).
//   3. Que las veladas pasadas esten resueltas (si no, el dinero no se
//      reparte y la clasificacion se congela).
//   4. Que el archivo de la cartelera este fresco.
// =====================================================================

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_KEY;

// Los limites. Si algo esta por debajo, salta.
const DIAS_SIN_VELADAS   = Number(process.env.DIAS_SIN_VELADAS   || 21);
const DIAS_EXIGIR_CUOTAS = Number(process.env.DIAS_EXIGIR_CUOTAS || 3);
const PCT_CUOTAS_MIN     = Number(process.env.PCT_CUOTAS_MIN     || 70);
const HORAS_RESOLVER     = Number(process.env.HORAS_RESOLVER     || 36);
// Margen antes de dar por muerto al robot de carteleras. Tiene que ser
// bastante mayor que el HORAS_LATIDO de exporta.mjs (6), o salta en falso.
const HORAS_CARTELERA    = Number(process.env.HORAS_CARTELERA    || 14);
// Dias a los que una velada todavia sin cartel pasa de aviso a fallo.
const DIAS_CARTEL_VACIO  = Number(process.env.DIAS_CARTEL_VACIO  || 1);

if (!SUPABASE_URL || !SERVICE_KEY) { console.error("Faltan credenciales"); process.exit(1); }

const pide = async ruta => {
  const r = await fetch(SUPABASE_URL + "/rest/v1/" + ruta,
    { headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY } });
  if (!r.ok) throw new Error(ruta + " → " + r.status);
  return r.json();
};

const ahora = Date.now();
const dias  = n => new Date(ahora - n * 864e5).toISOString().slice(0, 10);

const eventos = await pide("eventos?select=*,peleas(*)&fecha=gte." + dias(10) + "&order=fecha.asc");

const fallos = [], avisos = [];
const linea = (ev, txt) => "  · " + String(ev.fecha).slice(0, 10) + "  " +
  String(ev.nombre || "").slice(0, 40) + " — " + txt;

// --- 1) ¿hay futuro?
const futuras = eventos.filter(e => new Date(e.fecha).getTime() > ahora);
if (!futuras.length) {
  fallos.push("NO HAY NINGUNA VELADA PROXIMA. El robot de carteleras no esta trayendo nada.");
} else {
  const ultima = new Date(futuras[futuras.length - 1].fecha).getTime();
  const margen = Math.round((ultima - ahora) / 864e5);
  if (margen < DIAS_SIN_VELADAS)
    avisos.push("Solo hay veladas para " + margen + " dias. Normalmente deberia haber mas.");
}

// --- 2) las peleas cercanas, ¿tienen cuotas?
for (const ev of futuras) {
  const faltan = Math.round((new Date(ev.fecha).getTime() - ahora) / 864e5);
  const ps = (ev.peleas || []).filter(p => p.res_ganador !== "NC");
  // Una velada sin NINGUNA pelea casi siempre es que la promotora aun no
  // ha publicado el cartel (el WOW tarda semanas). Eso no es una averia:
  // la velada esta ahi a proposito, para ver como se va llenando. Solo es
  // un fallo de verdad si la velada es ya manana y sigue vacia, porque
  // entonces si que se ha roto algo.
  if (!ps.length) {
    if (faltan <= DIAS_CARTEL_VACIO)
      fallos.push(linea(ev, "en " + faltan + " dias y SIN NINGUNA PELEA."));
    else
      avisos.push(linea(ev, "sin cartel publicado todavia (en " + faltan + " dias)."));
    continue;
  }
  const con = ps.filter(p => Number(p.cuota_a) > 1 && Number(p.cuota_b) > 1).length;
  const pct = Math.round(100 * con / ps.length);
  if (faltan <= DIAS_EXIGIR_CUOTAS && pct < PCT_CUOTAS_MIN)
    fallos.push(linea(ev, "en " + faltan + " dias y solo " + pct + "% con cuotas (" +
      con + " de " + ps.length + "). No se puede apostar."));
  else if (faltan <= 7 && pct < 50)
    avisos.push(linea(ev, "en " + faltan + " dias y " + pct + "% con cuotas (" +
      con + " de " + ps.length + ")."));
}

// --- 3) lo pasado, ¿esta resuelto?
for (const ev of eventos) {
  const horas = (ahora - new Date(ev.fecha).getTime()) / 36e5;
  if (horas < HORAS_RESOLVER) continue;
  const ps = (ev.peleas || []).filter(p => p.res_ganador !== "NC");
  const sin = ps.filter(p => !p.res_ganador).length;
  if (sin) fallos.push(linea(ev, "acabo hace " + Math.round(horas) + " h y quedan " +
    sin + " de " + ps.length + " peleas SIN RESULTADO."));
}

// --- 4) el archivo
try {
  const r = await fetch("https://raw.githubusercontent.com/" +
    (process.env.GITHUB_REPOSITORY || "") + "/main/datos/cartelera.json?t=" + ahora,
    { cache: "no-store" });
  if (!r.ok) fallos.push("datos/cartelera.json no se puede leer (" + r.status + ").");
  else {
    const j = await r.json();
    // Ojo con el umbral: el exportador NO reescribe el archivo si los datos
    // son iguales, solo refresca el sello cada HORAS_LATIDO (6 por defecto).
    // Asi que un archivo de hace tres horas es completamente normal; lo raro
    // es que pase de un dia entero sin tocarse.
    const horas = (ahora - new Date(j.generado).getTime()) / 36e5;
    if (horas > HORAS_CARTELERA)
      fallos.push("datos/cartelera.json lleva " + horas.toFixed(1) +
                  " h sin refrescarse. El robot de carteleras no esta corriendo.");
    else console.log("Cartelera fresca: " + horas.toFixed(1) + " h, " + j.veladas + " veladas.");
  }
} catch (e) { avisos.push("No pude comprobar el archivo: " + e.message); }

// --- el parte
console.log("\n========= PARTE DEL " + new Date().toISOString().slice(0, 16).replace("T", " ") + " =========");
console.log("Veladas miradas: " + eventos.length + " (" + futuras.length + " por venir)\n");

if (avisos.length) { console.log("AVISOS (no urgente):"); avisos.forEach(a => console.log("  " + a)); console.log(""); }

if (fallos.length) {
  console.log("FALLOS:");
  fallos.forEach(f => console.log(f));
  console.log("\nAlgo no esta funcionando solo. Mira los robots.");
  process.exit(1);
}
console.log("Todo en orden. Los robots hacen su trabajo.");
