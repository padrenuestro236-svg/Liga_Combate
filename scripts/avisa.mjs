// =====================================================================
//  Liga Combate — los avisos
//
//  Mira cada cuarto de hora si hay algo que contarle a alguien y se lo
//  manda al móvil. Solo tres cosas, para no convertirse en un pesado:
//
//   1. Empieza una velada dentro de poco y tú no has apostado nada.
//      (Y si encima tienes carta sin jugar, te lo dice en la misma.)
//   2. Alguien te ha retado y no has contestado.
//   3. Ya se sabe quién se llevó el cinturón de la noche.
//
//  Lo que ya se ha mandado queda apuntado en avisos_enviados, así que
//  aunque esto se ejecute mil veces, a nadie le llega dos veces lo mismo.
//
//  Si una suscripción devuelve 404 o 410, ese móvil ya no existe
//  (app desinstalada, permisos quitados) y se borra.
// =====================================================================
import { manda } from "./push.mjs";

const URL_SB = process.env.SUPABASE_URL;
const KEY    = process.env.SUPABASE_SERVICE_KEY;
const LLAVES = { publica: process.env.VAPID_PUBLIC, privada: process.env.VAPID_PRIVATE,
                 correo: process.env.VAPID_SUBJECT || "mailto:liga@combate.app" };
const ENSAYO = process.env.ENSAYO === "1";          // probar sin mandar nada
const AVISO_MINUTOS = Number(process.env.AVISO_MINUTOS || 90);

if (!URL_SB || !KEY)                       { console.error("Faltan credenciales de Supabase"); process.exit(1); }
if (!LLAVES.publica || !LLAVES.privada)    { console.error("Faltan las llaves VAPID");        process.exit(1); }

const log = (...a) => console.log(...a);

const pide = async ruta => {
  const r = await fetch(URL_SB + "/rest/v1/" + ruta,
    { headers: { apikey: KEY, Authorization: "Bearer " + KEY } });
  if (!r.ok) throw new Error(ruta + " → " + r.status + " " + (await r.text()).slice(0, 120));
  return r.json();
};
const escribe = async (ruta, opc) => {
  const r = await fetch(URL_SB + "/rest/v1/" + ruta, { ...opc, headers: {
    apikey: KEY, Authorization: "Bearer " + KEY, "Content-Type": "application/json",
    Prefer: "return=minimal,resolution=ignore-duplicates", ...(opc.headers || {}) } });
  if (!r.ok && r.status !== 409) throw new Error(ruta + " → " + r.status + " " + (await r.text()).slice(0, 120));
  return r;
};

const ahora = Date.now();
const nombre = (ms, id) => (ms.find(x => x.usuario_id === id) || {}).apodo || "alguien";

// ---------------------------------------------------------------------
//  La cola de avisos. Cada uno lleva su clave para no repetirse nunca.
// ---------------------------------------------------------------------
const cola = [];
const pon = (usuario, clave, titulo, cuerpo, tag) =>
  cola.push({ usuario, clave, titulo, cuerpo, tag: tag || "liga" });

// Si una parte falla, se apunta y se sigue con las demas: mas vale mandar
// dos de los tres avisos que caerse entero y no mandar ninguno.
const fallos = [];
const intenta = async (que, fn) => {
  try { await fn(); } catch (e) { fallos.push(que + ": " + String(e.message || e).slice(0, 160)); }
};

// ---------------------------------------------------------------------
//  Las veladas NO son de una liga: son comunes a todas. Asi que cargamos
//  las ligas y sus miembros una vez, y luego cada velada se mira contra
//  todas las ligas.
// ---------------------------------------------------------------------
let miembros = [], ligas = [], eventos = [];
await intenta("cargar las ligas", async () => {
  ligas = await pide("ligas?select=id,nombre");
  if (ligas.length) miembros = await pide(`miembros?select=liga_id,usuario_id,apodo`);
});
await intenta("cargar las veladas", async () => {
  const desde = new Date(ahora - 3 * 864e5).toISOString();
  const hasta = new Date(ahora + 2 * 864e5).toISOString();
  eventos = await pide(`eventos?select=id,nombre,fecha,peleas(id,res_ganador)` +
                       `&fecha=gte.${desde}&fecha=lte.${hasta}&order=fecha.asc`);
});
log(`ligas: ${ligas.length} · miembros: ${miembros.length} · veladas en ventana: ${eventos.length}`);

// ---------------------------------------------------------------------
//  1. Empieza una velada y tu no has apostado
// ---------------------------------------------------------------------
for (const ev of eventos) {
  const faltan = (new Date(ev.fecha).getTime() - ahora) / 60000;
  if (faltan <= 0 || faltan > AVISO_MINUTOS) continue;
  const ids = (ev.peleas || []).map(p => p.id);
  if (!ids.length || !miembros.length) continue;

  await intenta(`la velada ${ev.nombre}`, async () => {
    // Quien ha apostado algo de esa velada, y en que liga.
    const sels = await pide(`selecciones?select=pelea_id,apuestas!inner(jugador_id,liga_id)` +
                            `&pelea_id=in.(${ids.join(",")})`);
    const conApuesta = new Set(sels
      .map(s => s.apuestas && (s.apuestas.liga_id + "|" + s.apuestas.jugador_id))
      .filter(Boolean));
    // Quien tiene todavia la carta en la mano, por si se le ha olvidado.
    let enMano = new Set();
    try {
      const cs = await pide(`cartas?select=liga_id,jugador_id,estado&evento_id=eq.${ev.id}`);
      enMano = new Set(cs.filter(c => c.estado === "mano").map(c => c.liga_id + "|" + c.jugador_id));
    } catch (e) { /* si aun no esta el SQL de cartas, da igual */ }

    for (const m of miembros) {
      const yo = m.liga_id + "|" + m.usuario_id;
      if (conApuesta.has(yo)) continue;
      const carta = enMano.has(yo) ? " Y tienes carta sin jugar." : "";
      pon(m.usuario_id, `cierra:${ev.id}:${m.liga_id}:${m.usuario_id}`,
          ev.nombre + " empieza ya",
          `Cierra en ${Math.round(faltan)} min y no has apostado nada.${carta}`,
          "cierra:" + ev.id);
    }
  });
}

// ---------------------------------------------------------------------
//  2. Retos sin contestar
// ---------------------------------------------------------------------
await intenta("los retos", async () => {
  const duelos = await pide("duelos?select=id,retador_id,retado_id,importe,liga_id&estado=eq.abierto");
  for (const d of duelos) {
    const suyos = miembros.filter(m => m.liga_id === d.liga_id);
    pon(d.retado_id, `reto:${d.id}`, "Te han retado",
        `${nombre(suyos, d.retador_id)} te reta por ${Number(d.importe).toFixed(0)}. Entra y contesta.`,
        "reto");
  }
});

// ---------------------------------------------------------------------
//  3. Una velada ya resuelta: ya se sabe quien se lleva el cinturon
//     (quien lo gana lo calcula la app; aqui solo avisamos)
// ---------------------------------------------------------------------
for (const ev of eventos) {
  const ps = ev.peleas || [];
  if (!ps.length || ps.some(p => !p.res_ganador)) continue;
  if (new Date(ev.fecha).getTime() > ahora) continue;
  for (const m of miembros)
    pon(m.usuario_id, `cinturon:${ev.id}:${m.liga_id}:${m.usuario_id}`,
        "Ya hay cinturón", `${ev.nombre} está resuelta. Entra a ver cómo quedó la noche.`,
        "cinturon:" + ev.id);
}

if (fallos.length) for (const f of fallos) log("  ! " + f);

// ---------------------------------------------------------------------
//  Quitar lo que ya se mandó y repartir lo que queda
// ---------------------------------------------------------------------
log(`candidatos: ${cola.length}`);
if (!cola.length) { log("nada que mandar"); process.exit(0); }

const claves = [...new Set(cola.map(c => c.clave))];
// Las claves llevan dos puntos y guiones, asi que hay que escaparlas o
// PostgREST se come media clave y creeria que no se ha mandado nada.
const enLista = v => encodeURIComponent('"' + String(v).replace(/"/g, '\\"') + '"');
const yaIdos = new Set((await pide(
  `avisos_enviados?select=clave&clave=in.(${claves.map(enLista).join(",")})`)).map(x => x.clave));
const porMandar = cola.filter(c => !yaIdos.has(c.clave));
log(`nuevos: ${porMandar.length}`);
if (!porMandar.length) process.exit(0);

const usuarios = [...new Set(porMandar.map(c => c.usuario))];
const subs = await pide(`suscripciones?select=*&usuario_id=in.(${usuarios.join(",")})`);
log(`móviles apuntados: ${subs.length}`);

let bien = 0, muertos = 0, mal = 0;
// Un movil que ya ha dicho que no existe no se vuelve a intentar en esta
// vuelta: si no, el mismo endpoint muerto se reintenta por cada aviso.
const caducados = new Set();
for (const c of porMandar) {
  const suyos = subs.filter(s => s.usuario_id === c.usuario && !caducados.has(s.endpoint));
  if (!suyos.length) {            // no tiene avisos puestos: lo damos por visto
    if (!ENSAYO) await escribe("avisos_enviados", { method: "POST", body: JSON.stringify({ clave: c.clave }) });
    continue;
  }
  let alguno = false;
  for (const s of suyos) {
    if (ENSAYO) { log(`  (ensayo) ${c.titulo} → ${s.endpoint.slice(0, 48)}…`); alguno = true; continue; }
    try {
      const cod = await manda(s, JSON.stringify({ titulo: c.titulo, cuerpo: c.cuerpo, tag: c.tag }), LLAVES);
      if (cod === 404 || cod === 410) {
        await escribe(`suscripciones?endpoint=eq.${encodeURIComponent(s.endpoint)}`, { method: "DELETE" });
        caducados.add(s.endpoint); muertos++;
      } else if (cod >= 200 && cod < 300) { bien++; alguno = true; }
      else { mal++; log(`  ! ${cod} en ${s.endpoint.slice(0, 48)}…`); }
    } catch (e) { mal++; log("  ! " + String(e.message || e).slice(0, 120)); }
  }
  if (alguno && !ENSAYO)
    await escribe("avisos_enviados", { method: "POST", body: JSON.stringify({ clave: c.clave }) });
}
log(`enviados: ${bien} · móviles caducados: ${muertos} · fallos: ${mal}`);
// A proposito no se devuelve error: un aviso que no sale no es una averia,
// y cada fallo aqui te llenaba el correo de "All jobs have failed".
