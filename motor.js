// =====================================================================
//  Motor de simulación de peleas - Modo Manager
//  Traducción exacta de motor.py, ya calibrado contra datos reales
//  de la UFC: 33% KO, 20% sumisión, 46% decisión, 27% acaban en el 1º.
//
//  No toca la base de datos ni la pantalla. Solo pelea y cuenta.
// =====================================================================

const P = {
  INTERCAMBIOS: 10,        // por asalto (5 min / 30 s)
  GOLPE_BASE: 0.46,        // prob. de acertar entre iguales
  DANO_MIN: 1.5,
  DANO_MAX: 11.0,
  KO_BASE: 0.0163,
  DANO_KO: 100.0,
  DERRIBO_INTENTO: 0.30,
  DERRIBO_BASE: 0.40,
  SUELO_DANO: 0.45,
  SUB_INTENTO: 0.23,
  SUB_BASE: 0.215,
  ESCAPE_BASE: 0.64,
  CARDIO_COSTE: 5.2,
  SUELO_COSTE: 2.3,
  GUARDIA: 0.58,
  FALLO_COSTE: 6.0,
  CONTRA_ACIERTO: 0.60,
  CONTRA_DANO: 1.45,
  CONTRA_KO: 2.10,
  MOMENTOS_MAX: 3,          // como mucho tres por pelea: si salen siempre, dejan de ser momentos
  MOMENTO_ENTRADA: 0.16,
  MOMENTO_TOCADO: 0.42,
  MOMENTO_APURADO: 0.26,
};

// Se sale con más chispa al principio: algo más de la mitad de los
// finales reales caen en el primer asalto.
const FRESCURA = { 1: 1.45, 2: 1.00, 3: 0.82, 4: 0.75, 5: 0.70 };

// Las instrucciones de esquina. Se eligen entre asaltos.
export const ESQUINAS = {
  suelo:   { etiqueta: "Búscale el suelo",     estilo: -0.35, salida: 1.00, koX: 1.00, recibeX: 1.00 },
  pie:     { etiqueta: "De pie y a por él",    estilo: +0.35, salida: 1.15, koX: 1.10, recibeX: 1.10 },
  aguanta: { etiqueta: "Aguanta y recupera",   estilo:  0.00, salida: 0.70, koX: 0.85, recibeX: 0.85, fuelle: 10 },
  remate:  { etiqueta: "Está tocado, remátalo", estilo: +0.25, salida: 1.30, koX: 1.45, recibeX: 1.35 },
};
const NEUTRA = { estilo: 0, salida: 1, koX: 1, recibeX: 1, fuelle: 0 };

// El remate solo se ofrece si el rival viene muy castigado.
export function hayRemate(danoRival, umbralRival) {
  return danoRival / umbralRival >= 0.36;
}

const sig = (d, k) => 1 / (1 + Math.exp(-d / k));
const uni = (a, b) => a + Math.random() * (b - a);

// =====================================================================
//  El corte de peso. Se aplica al peleador ANTES de la pelea.
//    kg = cuántos kilos baja respecto a su peso natural.
// =====================================================================
export function aplicarCorte(p, kg, dioPeso = true) {
  let xPeg = 1, xLuc = 1, menosCardio = 0;
  if (kg >= 7)      { xPeg = 1.17; xLuc = 1.13; menosCardio = 34; }
  else if (kg >= 3) { xPeg = 1.09; xLuc = 1.07; menosCardio = 15; }
  if (!dioPeso) { xPeg *= 0.84; menosCardio += 38; }
  return {
    ...p,
    pegada: Math.min(99, Math.round(p.pegada * xPeg)),
    lucha:  Math.min(99, Math.round(p.lucha * xLuc)),
    cardio: Math.max(20, p.cardio - menosCardio),
  };
}

// Probabilidad de dar el peso. Depende del corte, del cardio y del mentón.
export function riesgoPesaje(p, kg) {
  if (kg < 3) return 0;
  const dureza = (p.cardio + p.menton) / 2;
  const base = kg <= 6 ? 0.06 : 0.26;
  return Math.max(0.01, Math.min(0.60, base * (75 / Math.max(35, dureza))));
}

// =====================================================================
class Estado {
  constructor(p) {
    this.p = p;
    this.dano = 0;
    this.stam = 100;
    this.puntos = 0;
    this.mod = NEUTRA;
  }
  umbral() {
    return P.DANO_KO * (0.72 + 0.52 * this.p.menton / 75);
  }
  forma() {
    const fStam = 0.45 + 0.55 * (this.stam / 100);
    const fDano = 1 - 0.30 * (this.dano / this.umbral());
    return Math.max(0.25, fStam * fDano);
  }
  estilo() {
    return Math.max(0.05, Math.min(0.95, this.p.estilo + this.mod.estilo));
  }
}

export class Pelea {
  constructor(pa, pb, asaltos = 3) {
    this.a = new Estado(pa);
    this.b = new Estado(pb);
    this.asaltos = asaltos;
    this.asalto = 0;
    this.suelo = null;          // null = de pie; si no, [arriba, abajo]
    this.tarjetas = [0, 0];
    this.total = [0, 0];      // puntos de toda la pelea, para desempatar
    this.i = 0;               // intercambio dentro del asalto
    this.momento = null;      // momento esperando tu respuesta
    this.momentosUsados = 0;
    this.enfriamiento = { entrada: 0, tocado: 0, apurado: 0 };
    this.eventos = [];
    this.fin = null;            // {gana, metodo, asalto}
  }

  ev(tipo, extra = {}) {
    this.eventos.push({ tipo, asalto: this.asalto, ...extra });
  }

  fresca() { return FRESCURA[this.asalto] || 0.70; }

  // ---------------------------------------------------- de pie
  intercambioPie() {
    const orden = Math.random() < 0.5 ? [[this.a, this.b], [this.b, this.a]]
                                      : [[this.b, this.a], [this.a, this.b]];

    for (const [att, def] of orden) {
      const ganas = P.DERRIBO_INTENTO * (1 - att.estilo());
      if (Math.random() < ganas) {
        const pexito = P.DERRIBO_BASE * 2 * sig(att.p.lucha - def.p.lucha, 32);
        att.stam -= P.CARDIO_COSTE * 1.3 * (140 - att.p.cardio) / 70;
        if (Math.random() < pexito) {
          att.puntos += 1.2;
          this.ev("derribo", { quien: att.p.nombre, rival: def.p.nombre });
          this.suelo = [att, def];
          return null;
        }
        // derribo fallado: queda vendido y se come el contragolpe
        def.puntos += 0.5;
        att.stam -= P.FALLO_COSTE;
        this.ev("derribo_fallado", { quien: att.p.nombre, rival: def.p.nombre });
        if (Math.random() < P.CONTRA_ACIERTO * def.forma()) {
          let d = uni(P.DANO_MIN, P.DANO_MAX) * P.CONTRA_DANO;
          d *= Math.pow(def.p.pegada / 70, 0.90) * def.forma();
          att.dano += d;
          def.puntos += d / 8;
          let pko = P.KO_BASE * P.CONTRA_KO * this.fresca();
          pko *= Math.pow(def.p.pegada / 70, 1.40);
          pko *= (1 + att.dano / 85) * (72 / Math.max(30, att.p.menton));
          pko *= def.mod.koX * att.mod.recibeX;
          this.ev("contra", { quien: def.p.nombre, rival: att.p.nombre, dano: d });
          if (Math.random() < pko) {
            this.ev("ko", { quien: def.p.nombre, rival: att.p.nombre });
            return ["ko", def];
          }
          if (att.dano >= att.umbral()) return ["ko", def];
        }
        return null;
      }
    }

    // si no, se pegan
    for (const [att, def] of orden) {
      let pacierto = P.GOLPE_BASE * 2 * sig(att.p.tecnica - def.p.tecnica, 44);
      pacierto *= att.forma() * att.mod.salida;
      if (Math.random() < pacierto) {
        let d = uni(P.DANO_MIN, P.DANO_MAX);
        d *= Math.pow(att.p.pegada / 70, 0.90) * att.forma();
        def.dano += d;
        att.puntos += d / 8;
        this.ev("golpe", { quien: att.p.nombre, rival: def.p.nombre, dano: d });
        let pko = P.KO_BASE * this.fresca() * Math.pow(att.p.pegada / 70, 1.40);
        pko *= (1 + def.dano / 85) * (72 / Math.max(30, def.p.menton));
        pko *= att.mod.koX * def.mod.recibeX;
        if (Math.random() < pko) {
          this.ev("ko", { quien: att.p.nombre, rival: def.p.nombre });
          return ["ko", att];
        }
        if (def.dano >= def.umbral()) return ["ko", att];
      }
      att.stam -= P.CARDIO_COSTE * (140 - att.p.cardio) / 100;
    }
    return null;
  }

  // ---------------------------------------------------- en el suelo
  intercambioSuelo() {
    const [arriba, abajo] = this.suelo;
    arriba.puntos += 0.55;
    arriba.stam -= P.SUELO_COSTE * (140 - arriba.p.cardio) / 70;
    abajo.stam  -= P.SUELO_COSTE * 1.4 * (140 - abajo.p.cardio) / 70;

    // sumisión desde arriba
    if (Math.random() < P.SUB_INTENTO * (arriba.p.suelo / 75)) {
      let px = P.SUB_BASE * 2 * sig(arriba.p.suelo - abajo.p.suelo, 30);
      px *= this.fresca() * (1 + abajo.dano / 90);
      px *= (1 + (100 - abajo.stam) / 160);
      px *= Math.pow(72 / Math.max(30, abajo.p.menton), 0.60);
      if (Math.random() < Math.min(px, 0.22)) {
        this.ev("sumision", { quien: arriba.p.nombre, rival: abajo.p.nombre, desde: "arriba" });
        return ["sub", arriba];
      }
    }

    // y desde la guardia: el de abajo también es peligroso
    if (Math.random() < P.SUB_INTENTO * P.GUARDIA * (abajo.p.suelo / 75)) {
      let px = P.SUB_BASE * 2 * sig(abajo.p.suelo - arriba.p.suelo, 30);
      px *= this.fresca() * (1 + arriba.dano / 90);
      px *= Math.pow(72 / Math.max(30, arriba.p.menton), 0.60);
      if (Math.random() < Math.min(px, 0.22)) {
        this.ev("sumision", { quien: abajo.p.nombre, rival: arriba.p.nombre, desde: "guardia" });
        return ["sub", abajo];
      }
    }

    // golpes desde arriba
    if (Math.random() < 0.55 * arriba.forma()) {
      let d = uni(P.DANO_MIN, P.DANO_MAX) * P.SUELO_DANO;
      d *= Math.pow(arriba.p.pegada / 70, 0.90) * arriba.forma();
      abajo.dano += d;
      arriba.puntos += d / 8;
      let pko = P.KO_BASE * 0.8 * this.fresca() * Math.pow(arriba.p.pegada / 70, 1.40);
      pko *= (1 + abajo.dano / 85) * (72 / Math.max(30, abajo.p.menton));
      if (Math.random() < pko) {
        this.ev("ko", { quien: arriba.p.nombre, rival: abajo.p.nombre });
        return ["ko", arriba];
      }
      if (abajo.dano >= abajo.umbral()) return ["ko", arriba];
    }

    // ¿se levanta?
    let pesc = P.ESCAPE_BASE * 2 *
      sig(abajo.p.lucha * 0.75 + abajo.p.suelo * 0.25 - arriba.p.suelo, 34);
    pesc = Math.max(0.20, pesc);
    if (Math.random() < pesc) {
      abajo.puntos += 0.4;
      this.ev("levanta", { quien: abajo.p.nombre });
      this.suelo = null;
    }
    return null;
  }

  // ---------------------------------------------------- un asalto
  // Devuelve el resumen del asalto, o el final si se acabó la pelea.
  // instruccionA / instruccionB: claves de ESQUINAS, o null.
  // ------------------------------------------------- los momentos
  // Dos o tres veces por pelea, la cosa se para y decides tú.
  // Solo le pasan al jugador, que siempre es el peleador A.
  momentoPosible() {
    if (this.momentosUsados >= P.MOMENTOS_MAX) return null;
    if (this.asalto === 0) return null;
    const yo = this.a, el = this.b;

    // 1) Te entran a por las piernas
    if (this.suelo === null && this.enfriamiento.entrada <= 0 &&
        Math.random() < P.MOMENTO_ENTRADA * (1 - el.estilo())) {
      return {
        tipo: "entrada",
        titulo: el.p.nombre + " se tira a por tus piernas",
        opciones: [
          { k: "sprawl",     et: "Sprawl",            dice: "Dejar caer el peso y aguantar. Lo normal." },
          { k: "rodilla",    et: "Rodillazo",         dice: "Si le pillas entrando, se acabó. Si fallas, estás debajo." },
          { k: "guillotina", et: "Buscar guillotina", dice: "Le dejas entrar y le cierras el cuello." },
        ],
      };
    }

    // 2) Lo tienes tocado
    if (this.enfriamiento.tocado <= 0 && el.dano / el.umbral() >= 0.52 &&
        Math.random() < P.MOMENTO_TOCADO) {
      return {
        tipo: "tocado",
        titulo: el.p.nombre + " está tocado y lo sabe",
        opciones: [
          { k: "encima",  et: "Echársele encima", dice: "Todo o nada. Si no lo acabas, te quedas vacío." },
          { k: "medir",   et: "Medirlo",          dice: "Esperar el tiro limpio. Menos riesgo, menos prisa." },
          { k: "derribo", et: "Llevarlo al suelo", dice: "No falla casi nunca con él así, y desde arriba se remata." },
        ],
      };
    }

    // 3) Te están apretando una sumisión
    if (this.suelo && this.suelo[1] === yo && this.enfriamiento.apurado <= 0 &&
        Math.random() < P.MOMENTO_APURADO * (this.suelo[0].p.suelo / 75)) {
      return {
        tipo: "apurado",
        titulo: "Te ha cogido el cuello. Se cierra.",
        opciones: [
          { k: "girar",    et: "Girar hacia dentro", dice: "Fuerza bruta. Si no sale, lo pierdes todo." },
          { k: "mano",     et: "Pelear la mano",     dice: "Técnico. Ganas tiempo." },
          { k: "aguantar", et: "Aguantar hasta la campana", dice: "Corazón y poco más." },
        ],
      };
    }
    return null;
  }

  // Resuelve el momento con lo que has elegido. Cuenta como un intercambio.
  responder(k) {
    const m = this.momento;
    this.momento = null;
    this.momentosUsados++;
    const yo = this.a, el = this.b;
    const suerte = (prob) => Math.random() < prob;
    const dif = (mio, suyo, k2 = 26) => sig(mio - suyo, k2);

    if (m.tipo === "entrada") {
      this.enfriamiento.entrada = 3;
      if (k === "sprawl") {
        const p = 0.45 + 0.5 * dif(yo.p.lucha, el.p.lucha);
        if (suerte(p)) {
          this.ev("momento", { txt: "Dejas caer el peso encima y se queda con las manos vacías." });
          el.stam -= 9; yo.puntos += 0.8;
        } else {
          this.ev("momento", { txt: "No llegas a tiempo. Te lleva al suelo." });
          this.suelo = [el, yo]; el.puntos += 1.2;
        }
      } else if (k === "rodilla") {
        const p = 0.20 + 0.34 * dif(yo.p.tecnica, el.p.tecnica);
        if (suerte(p)) {
          const d = uni(14, 26) * Math.pow(yo.p.pegada / 70, 0.9);
          el.dano += d; yo.puntos += 2.5;
          this.ev("momento", { txt: "¡Le metes la rodilla entrando! Se le van las piernas." });
          if (el.dano >= el.umbral() || suerte(0.30 * Math.pow(yo.p.pegada / 70, 1.4))) {
            this.ev("ko", { quien: yo.p.nombre, rival: el.p.nombre });
            return ["ko", yo];
          }
        } else {
          this.ev("momento", { txt: "Fallas la rodilla y te lleva al suelo con todo." });
          this.suelo = [el, yo]; el.puntos += 1.5; yo.stam -= 7;
        }
      } else {
        const p = 0.11 + 0.26 * dif(yo.p.suelo, el.p.suelo, 22);
        if (suerte(p)) {
          this.ev("sumision", { quien: yo.p.nombre, rival: el.p.nombre, desde: "guillotina" });
          return ["sub", yo];
        }
        this.ev("momento", { txt: "Se te escapa el cuello y acabas debajo." });
        this.suelo = [el, yo]; el.puntos += 1.2;
      }
    }

    else if (m.tipo === "tocado") {
      this.enfriamiento.tocado = 4;
      if (k === "encima") {
        const p = 0.19 + 0.26 * dif(yo.p.pegada, el.p.menton, 30);
        yo.stam -= 16;
        if (suerte(p)) {
          this.ev("ko", { quien: yo.p.nombre, rival: el.p.nombre });
          return ["ko", yo];
        }
        this.ev("momento", { txt: "Te lanzas a rematarlo y aguanta. Y tú te has vaciado." });
        yo.dano += uni(3, 9); el.stam -= 6;
      } else if (k === "medir") {
        const p = 0.11 + 0.22 * dif(yo.p.tecnica, el.p.tecnica);
        if (suerte(p)) {
          this.ev("ko", { quien: yo.p.nombre, rival: el.p.nombre });
          return ["ko", yo];
        }
        this.ev("momento", { txt: "Lo mides, no acaba de entrar, pero no te has gastado nada." });
        el.dano += uni(4, 11); yo.puntos += 1.2;
      } else {
        const p = 0.62 + 0.3 * dif(yo.p.lucha, el.p.lucha);
        if (suerte(p)) {
          this.ev("momento", { txt: "Lo llevas al suelo con él tocado. Ahí tienes el trabajo hecho." });
          this.suelo = [yo, el]; yo.puntos += 1.8; el.dano += uni(2, 7);
        } else {
          this.ev("momento", { txt: "Se agarra como puede y no lo tiras." });
          yo.stam -= 8;
        }
      }
    }

    else {
      this.enfriamiento.apurado = 5;
      const arriba = this.suelo[0];
      let p;
      if (k === "girar")      p = 0.52 + 0.34 * dif(yo.p.lucha, arriba.p.suelo, 24);
      else if (k === "mano")  p = 0.60 + 0.30 * dif(yo.p.suelo, arriba.p.suelo, 22);
      else                    p = 0.50 + 0.38 * dif(yo.p.menton, arriba.p.suelo, 28);
      if (suerte(p)) {
        this.ev("momento", { txt: k === "girar" ? "Giras hacia dentro y te zafas." :
                                  k === "mano" ? "Le peleas la mano y pierde el agarre." :
                                                 "Aprietas los dientes y aguantas." });
        if (k === "girar") this.suelo = null;
        yo.stam -= k === "aguantar" ? 12 : 7;
      } else if (Math.random() < 0.55) {
        this.ev("sumision", { quien: arriba.p.nombre, rival: yo.p.nombre, desde: "arriba" });
        return ["sub", arriba];
      } else {
        this.ev("momento", { txt: "Se te va el aire, pero llegas al final del agarre." });
        yo.stam -= 18; yo.dano += uni(2, 7); arriba.puntos += 1.4;
      }
    }
    return null;
  }

  abreAsalto(instruccionA = null, instruccionB = null) {
    this.asalto += 1;
    this.a.puntos = this.b.puntos = 0;
    this.a.mod = ESQUINAS[instruccionA] || NEUTRA;
    this.b.mod = ESQUINAS[instruccionB] || NEUTRA;
    this.i = 0;
  }

  // Un intercambio. Devuelve {momento} si hay que preguntarte,
  // {fin} si se acabó, {finAsalto} si terminó el asalto, o null.
  paso() {
    if (this.fin) return { fin: this.fin };
    if (this.i >= P.INTERCAMBIOS) return { finAsalto: this.cierraAsalto() };

    if (!this.momento) {
      const m = this.momentoPosible();
      if (m) { this.momento = m; return { momento: m }; }
    }
    const r = this.suelo === null ? this.intercambioPie() : this.intercambioSuelo();
    this.i++;
    for (const key in this.enfriamiento) this.enfriamiento[key]--;
    this.a.stam = Math.max(0, this.a.stam);
    this.b.stam = Math.max(0, this.b.stam);
    if (r && (r[0] === "ko" || r[0] === "sub")) {
      this.fin = { gana: r[1].p, metodo: r[0] === "ko" ? "KO/TKO" : "Sumision", asalto: this.asalto };
      return { fin: this.fin };
    }
    if (this.i >= P.INTERCAMBIOS) return { finAsalto: this.cierraAsalto() };
    return null;
  }

  // Igual que paso(), pero con tu respuesta al momento.
  pasoConRespuesta(k) {
    const r = this.responder(k);
    this.i++;
    for (const key in this.enfriamiento) this.enfriamiento[key]--;
    this.a.stam = Math.max(0, this.a.stam);
    this.b.stam = Math.max(0, this.b.stam);
    if (r && (r[0] === "ko" || r[0] === "sub")) {
      this.fin = { gana: r[1].p, metodo: r[0] === "ko" ? "KO/TKO" : "Sumision", asalto: this.asalto };
      return { fin: this.fin };
    }
    if (this.i >= P.INTERCAMBIOS) return { finAsalto: this.cierraAsalto() };
    return null;
  }

  cierraAsalto() {
    // tarjetas del asalto
    this.total[0] += this.a.puntos;
    this.total[1] += this.b.puntos;
    if (this.a.puntos > this.b.puntos) this.tarjetas[0] += 1;
    else if (this.b.puntos > this.a.puntos) this.tarjetas[1] += 1;
    else { this.tarjetas[0] += 0.5; this.tarjetas[1] += 0.5; }

    const resumen = {
      asalto: this.asalto,
      danoA: Math.round(this.a.dano), danoB: Math.round(this.b.dano),
      stamA: Math.round(this.a.stam), stamB: Math.round(this.b.stam),
      tarjetas: [...this.tarjetas],
      // ¿se le ofrece el botón de rematar al jugador?
      remateA: hayRemate(this.b.dano, this.b.umbral()),
      remateB: hayRemate(this.a.dano, this.a.umbral()),
    };
    this.ev("fin_asalto", resumen);

    // descanso: se recupera fuelle y se baja algo el castigo
    for (const e of [this.a, this.b]) {
      const extra = e.mod.fuelle || 0;
      e.stam = Math.min(100, e.stam + (14 + extra) * (e.p.cardio / 75)
                                      * (0.75 + 0.45 * e.p.menton / 75));
      e.dano *= 0.82;
    }

    if (this.asalto >= this.asaltos) {
      // Empatados a asaltos (pasa mucho en peleas a 2), los jueces miran
      // lo que ha hecho cada uno en toda la pelea. Empate de verdad casi nunca.
      let ganador = null;
      if (this.tarjetas[0] !== this.tarjetas[1]) {
        ganador = this.tarjetas[0] > this.tarjetas[1] ? this.a.p : this.b.p;
      } else if (Math.abs(this.total[0] - this.total[1]) > 0.01) {
        ganador = this.total[0] > this.total[1] ? this.a.p : this.b.p;
      }
      this.fin = ganador
        ? { gana: ganador, metodo: "Decision", asalto: this.asalto }
        : { gana: null, metodo: "Empate", asalto: this.asalto };
      return this.fin;
    }
    return resumen;
  }


  // Asalto entero de golpe, para los simuladores. Si sale un momento,
  // lo resuelve una política automática (así el rival nunca se queda parado).
  jugarAsalto(instruccionA = null, instruccionB = null, politica = null) {
    if (this.fin) return this.fin;
    this.abreAsalto(instruccionA, instruccionB);
    for (;;) {
      const r = this.paso();
      if (r && r.fin) return r.fin;
      if (r && r.finAsalto) return r.finAsalto;
      if (r && r.momento) {
        const k = politica ? politica(r.momento, this) : autoMomento(r.momento, this);
        const r2 = this.pasoConRespuesta(k);
        if (r2 && r2.fin) return r2.fin;
        if (r2 && r2.finAsalto) return r2.finAsalto;
      }
    }
  }
}

// Pelea entera de una sentada. esquinaA/esquinaB son funciones que
// reciben el resumen del asalto y devuelven la instrucción siguiente.
// Qué elige la máquina cuando el momento no es del jugador.
export function autoMomento(m, f) {
  if (m.tipo === "entrada") {
    if (f.a.p.lucha >= f.b.p.lucha) return "sprawl";
    return f.a.p.suelo > f.a.p.pegada ? "guillotina" : "rodilla";
  }
  if (m.tipo === "tocado") {
    return f.a.stam > 55 ? "encima" : "medir";
  }
  return f.a.p.suelo >= f.a.p.lucha ? "mano" : "girar";
}

export function pelear(pa, pb, asaltos = 3, esquinaA = null, esquinaB = null) {
  const f = new Pelea(pa, pb, asaltos);
  let insA = null, insB = null;
  while (!f.fin) {
    const r = f.jugarAsalto(insA, insB);
    if (f.fin) break;
    insA = esquinaA ? esquinaA(r) : null;
    insB = esquinaB ? esquinaB(r) : null;
  }
  return { ...f.fin, eventos: f.eventos, tarjetas: f.tarjetas };
}
