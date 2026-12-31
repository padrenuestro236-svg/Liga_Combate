// =====================================================================
//  Pruebas del estimador de cuotas
//
//  Se lanza a mano, sin credenciales ni internet:
//      node scripts/prueba_estimador.mjs
//
//  Comprueba dos cosas distintas:
//   1. Que sabemos leer de una ficha de Sherdog el record, la forma
//      reciente, la edad y los meses sin pelear (con HTML de muestra).
//      Si Sherdog cambia su web, esto NO se entera: lo que avisa es el
//      recuento que estima.mjs imprime al final de cada pasada.
//   2. Que las cuentas dan cuotas sensatas: dos clones a la par, el
//      bueno mas barato, nadie por debajo de 1.05, y la casa siempre
//      con su margen.
// =====================================================================
process.env.NODE_ENV = "test";
const M = await import("./estima.mjs");
let fallos = 0;
const ok = (c, t) => { console.log((c ? "  ok   " : "  FALLO") + "  " + t); if (!c) fallos++; };

// --- HTML parecido al de una ficha de Sherdog -----------------------
const fichaHTML = `
<h1><span class="fn">Ilia Topuria</span></h1>
<div class="bio"><span class="item birthday">AGE<b>29</b><span itemprop="birthDate">1997-01-21</span></span></div>
<div class="winloses win"><span>wins</span><span class="winsNumber">17</span></div>
<div class="winloses lose"><span>losses</span><span class="lossesNumber">1</span></div>
<table><tr><td><span class="final_result win">win</span></td><td><span class="sub_line">Jun / 28 / 2026</span></td></tr>
<tr><td><span class="final_result win">win</span></td><td><span class="sub_line">Oct / 26 / 2025</span></td></tr>
<tr><td><span class="final_result loss">loss</span></td><td><span class="sub_line">Feb / 17 / 2024</span></td></tr>
<tr><td><span class="final_result win">win</span></td><td><span class="sub_line">Dec / 10 / 2022</span></td></tr>
<tr><td><span class="final_result draw">draw</span></td><td><span class="sub_line">Mar / 05 / 2021</span></td></tr></table>`;

const HOY = Date.UTC(2026, 11, 31);

console.log("\n== leer la ficha ==");
const rec = M.recordDe(fichaHTML);
ok(rec && rec.v === 17 && rec.d === 1, `récord 17-1 (salió ${rec && rec.v}-${rec && rec.d})`);
const forma = M.formaDe(fichaHTML);
ok(JSON.stringify(forma) === JSON.stringify([1,1,0,1,0.5]), `forma V V D V - (salió ${JSON.stringify(forma)})`);
const edad = M.edadDe(fichaHTML, HOY);
ok(edad >= 29.8 && edad <= 30.1, `edad ~29.9 (salió ${edad})`);
const meses = M.mesesSinPelear(fichaHTML, HOY);
ok(meses === 6, `6 meses desde junio de 2026 (salió ${meses})`);

console.log("\n== si cambian la web, el otro camino ==");
const soloTexto = `<span class="algo">final_result</span>
<div class="final_result">Win</div><div class="final_result">Loss</div>`;
ok(JSON.stringify(M.formaDe(soloTexto)) === JSON.stringify([1,0]), "lee la forma por el texto");
ok(M.formaDe("<p>nada de nada</p>") === null, "sin historial devuelve null, no un array vacío");
ok(M.edadDe("<p>nada</p>") === null, "sin fecha de nacimiento devuelve null");
ok(M.mesesSinPelear("<p>nada</p>") === null, "sin fechas devuelve null");
ok(M.edadDe('<span itemprop="birthDate">1800-01-01</span>', HOY) === null, "descarta una edad imposible");
ok(M.mesesSinPelear('<span>Jun / 28 / 2099</span>', HOY) === null, "no cuenta una pelea futura como la última");

console.log("\n== las cuentas ==");
const par = (a, b) => {
  const { p, de } = M.probabilidad({ fichaA: a, fichaB: b });
  return { ca: M.cuotaDe(p), cb: M.cuotaDe(1 - p), p, de };
};
const iguales = par({ v: 10, d: 5, forma: [1,0,1,0,1] }, { v: 10, d: 5, forma: [1,0,1,0,1] });
ok(iguales.ca === iguales.cb, `dos clones salen a la par (${iguales.ca} / ${iguales.cb})`);
ok(Math.abs(iguales.ca - 1.89) < 0.02, `y a 1.89 (salió ${iguales.ca})`);

const nadie = par(null, null);
ok(nadie.ca === 1.89 && nadie.cb === 1.89, `dos desconocidos a 1.89 / 1.89 (salió ${nadie.ca} / ${nadie.cb})`);

const claro = par({ v: 20, d: 2, forma: [1,1,1,1,1] }, { v: 3, d: 8, forma: [0,0,0,0,1] });
ok(claro.ca < claro.cb, `el bueno sale más barato (${claro.ca} vs ${claro.cb})`);
ok(claro.p <= 0.82, `y tope en 82% (salió ${(claro.p*100).toFixed(0)}%)`);

const soloUno = par({ v: 15, d: 2, forma: [1,1,1,1,1] }, null);
ok(soloUno.ca < 1.89 && soloUno.ca > 1.3,
   `con media ficha vacía se queda a medio camino (${soloUno.ca} / ${soloUno.cb})`);

console.log("\n== la forma reciente cambia la cuota ==");
const subiendo = par({ v: 12, d: 6, forma: [1,1,1,1,1] }, { v: 12, d: 6, forma: [0,0,0,0,0] });
ok(subiendo.ca < subiendo.cb,
   `mismo récord, pero el que viene ganando manda (${subiendo.ca} vs ${subiendo.cb})`);

console.log("\n== la edad y el parón ==");
const viejo = par({ v: 20, d: 5, edad: 40 }, { v: 20, d: 5, edad: 27 });
ok(viejo.ca > viejo.cb, `a los 40 se paga más (${viejo.ca} vs ${viejo.cb})`);
const joven = par({ v: 20, d: 5, edad: 31 }, { v: 20, d: 5, edad: 27 });
ok(joven.ca === joven.cb, `a los 31 todavía no se toca nada (${joven.ca} vs ${joven.cb})`);
const parado = par({ v: 20, d: 5, meses: 40 }, { v: 20, d: 5, meses: 4 });
ok(parado.ca > parado.cb, `tres años parado se paga más (${parado.ca} vs ${parado.cb})`);
const fresco = par({ v: 20, d: 5, meses: 10 }, { v: 20, d: 5, meses: 4 });
ok(fresco.ca === fresco.cb, `diez meses no es parón (${fresco.ca} vs ${fresco.cb})`);

console.log("\n== el ranking sigue mandando ==");
const r = M.probabilidad({ rankA: "C", rankB: "10" });
ok(r.p > 0.6 && r.p < 0.78, `campeón contra el #10 ≈ 70% (salió ${(r.p*100).toFixed(0)}%)`);
const r2 = M.probabilidad({ rankA: "3", rankB: "11" });
ok(r2.p > 0.55 && r2.p < 0.68, `#3 contra #11 ≈ 60% (salió ${(r2.p*100).toFixed(0)}%)`);
ok(M.valorRanking("C") === 0 && M.valorRanking("#7") === 7 && M.valorRanking("") === null,
   "el ranking se lee bien");

console.log("\n== el caso Rodríguez / Soldić ==");
// Rodriguez esta en el ranking (#15) pero tiene 40 anos y viene irregular.
// Soldic no esta en el ranking (llego de otra promotora) pero tiene 31 y
// viene de ganar cuatro de cinco. No puede salir favorito Rodriguez.
const rod = { v: 20, d: 6, forma: [0,1,1,1,0], edad: 40, meses: 5 };
const sol = { v: 22, d: 4, forma: [1,1,0,1,1], edad: 31, meses: 3 };
const rs = M.probabilidad({ rankA: "#15", rankB: "", fichaA: rod, fichaB: sol });
const cRod = M.cuotaDe(rs.p), cSol = M.cuotaDe(1 - rs.p);
ok(cSol < cRod, `Soldić sale favorito pese a no tener ranking (${cRod} vs ${cSol})`);
ok(cSol > 1.15 && cSol < 1.6, `y a un precio sensato, no disparatado (${cSol})`);
// Pero el ranking no se tira a la basura: con dos fichas calcadas, manda.
const mismo = { v: 15, d: 5, forma: [1,1,0,1,1], edad: 29, meses: 6 };
const emp = M.probabilidad({ rankA: "#2", rankB: "", fichaA: mismo, fichaB: { ...mismo } });
ok(emp.p > 0.5 && emp.p < 0.62, `a igualdad de ficha, el del ranking manda un poco (${(emp.p*100).toFixed(0)}%)`);
// Y si de Sherdog no sabemos nada, se vuelve al ranking de siempre.
const solo = M.probabilidad({ rankA: "#3", rankB: "" });
ok(solo.p > 0.5, `sin fichas, el del ranking sigue siendo favorito (${(solo.p*100).toFixed(0)}%)`);

console.log("\n== a quién le ponemos cuota ya y a quién no ==");
const ext = (...ids) => ids.map(id => ({ ext_id: id }));
ok(M.nadieLaCotiza(ext("wow:wow-36-bilbao#a-b", "wow:wow-36-bilbao#c-d")),
   "una velada entera del WOW: cuota ya");
ok(!M.nadieLaCotiza(ext("ufc:ufc-337#a-b", "ufc:ufc-337#c-d")),
   "una de UFC sacada de su web: esperar, que la casa la cotizará");
ok(!M.nadieLaCotiza(ext("oddsapi:abc", "oddsapi:def")),
   "una que ya trae The Odds API: esperar");
ok(!M.nadieLaCotiza(ext("wow:a", "oddsapi:b")),
   "si una sola pelea la cotizan, se espera con toda la velada");
ok(!M.nadieLaCotiza(ext("wow:a", null)),
   "si a una le falta el ext_id, se espera (en la duda, no inventar)");
ok(!M.nadieLaCotiza([]), "una velada sin peleas no se toca");

console.log("\n== que ninguna cuota sea absurda ==");
let raras = 0, sinMargen = 0;
for (let i = 0; i < 300; i++) {
  const f = () => ({ v: (Math.random()*30)|0, d: (Math.random()*15)|0,
    forma: Array.from({length:(Math.random()*6)|0}, () => Math.random() < 0.5 ? 1 : 0),
    edad: 20 + (Math.random()*25)|0, meses: (Math.random()*50)|0 });
  const { p } = M.probabilidad({ fichaA: f(), fichaB: f() });
  const ca = M.cuotaDe(p), cb = M.cuotaDe(1 - p);
  if (!(ca >= 1.05 && cb >= 1.05 && ca < 12 && cb < 12)) raras++;
  if (1/ca + 1/cb <= 1.0) sinMargen++;
}
ok(raras === 0, `300 peleas al azar y ninguna cuota rara (${raras} raras)`);
ok(sinMargen === 0, `y en todas la casa se queda su margen (${sinMargen} sin margen)`);

console.log(fallos ? `\n>>> ${fallos} FALLOS\n` : "\n>>> TODO BIEN\n");
process.exit(fallos ? 1 : 0);
