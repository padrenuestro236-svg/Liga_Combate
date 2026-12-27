// =====================================================================
//  Liga Combate — el repartidor de la cartelera
//
//  Las veladas, las peleas, las cuotas y los resultados son IDÉNTICOS
//  para todo el mundo. Si cada móvil se los pide a Supabase, con muchos
//  usuarios eso son cientos de gigas al mes de servir cien mil veces lo
//  mismo, y la base de datos acaba haciendo de servidor de archivos.
//
//  Esto deja un datos/cartelera.json en el repositorio. GitHub lo sirve
//  desde su red de distribución, que está hecha justo para esto y no
//  cuesta nada. La base de datos se queda para lo que de verdad es de
//  cada uno: sus ligas, sus miembros y sus apuestas.
//
//  Se ejecuta solo, desde GitHub Actions, detrás de los otros robots.
// =====================================================================

import { writeFile, mkdir, readFile } from "node:fs/promises";

const SUPABASE_URL = process.env.SUPABASE_URL;
const SERVICE_KEY  = process.env.SUPABASE_SERVICE_KEY;
const SALIDA       = "datos/cartelera.json";
// Las veladas viejas no le interesan a nadie y engordan el archivo.
const DIAS_ATRAS   = Number(process.env.DIAS_ATRAS || 60);

if (!SUPABASE_URL || !SERVICE_KEY) {
  console.error("Faltan SUPABASE_URL o SUPABASE_SERVICE_KEY");
  process.exit(1);
}

async function pide(ruta) {
  const r = await fetch(SUPABASE_URL + "/rest/v1/" + ruta, {
    headers: { apikey: SERVICE_KEY, Authorization: "Bearer " + SERVICE_KEY },
  });
  if (!r.ok) throw new Error(ruta + " → " + r.status + " " + (await r.text()).slice(0, 200));
  return r.json();
}

const desde = new Date(Date.now() - DIAS_ATRAS * 864e5).toISOString().slice(0, 10);

console.log("Leyendo veladas desde", desde);
const eventos = await pide(
  "eventos?select=*,peleas(*)&fecha=gte." + desde + "&order=fecha.asc"
);

// Se ordenan las peleas dentro de cada velada, como las espera la app.
for (const ev of eventos) {
  (ev.peleas || []).sort((a, b) => (a.orden || 0) - (b.orden || 0));
}

const salida = {
  // 'generado' le dice a la app si el archivo se ha quedado viejo.
  generado: new Date().toISOString(),
  veladas: eventos.length,
  peleas: eventos.reduce((n, e) => n + (e.peleas || []).length, 0),
  eventos,
};

const texto = JSON.stringify(salida);

// Si no ha cambiado nada, no se toca: así no se hace un commit cada diez
// minutos ensuciando el historial.
//
// Pero con una excepción: si el sello 'generado' se queda muy viejo, no
// hay forma de distinguir "no ha cambiado nada" de "el robot está muerto".
// Así que cada HORAS_LATIDO se reescribe igualmente, aunque los datos sean
// idénticos. Es un commit al día, y a cambio el sello sirve de señal de
// vida de verdad.
const HORAS_LATIDO = Number(process.env.HORAS_LATIDO || 6);
let igual = false;
try {
  const viejo = JSON.parse(await readFile(SALIDA, "utf8"));
  const { generado: _a, ...restoViejo } = viejo;
  const { generado: _b, ...restoNuevo } = salida;
  igual = JSON.stringify(restoViejo) === JSON.stringify(restoNuevo);
  if (igual) {
    const horas = (Date.now() - new Date(viejo.generado).getTime()) / 36e5;
    if (!(horas < HORAS_LATIDO)) {
      igual = false;
      console.log("Sin cambios, pero el sello lleva " + horas.toFixed(1) +
                  " h: lo refresco para que se sepa que esto sigue vivo.");
    }
  }
} catch (e) {}

if (igual) {
  console.log("Sin cambios: no se reescribe.");
  process.exit(0);
}

await mkdir("datos", { recursive: true });
await writeFile(SALIDA, texto);
console.log(
  "Escrito " + SALIDA + " · " + salida.veladas + " veladas, " +
  salida.peleas + " peleas, " + (texto.length / 1024).toFixed(1) + " KB"
);
