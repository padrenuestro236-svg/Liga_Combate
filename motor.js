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
  jugarAsalto(instruccionA = null, instruccionB = null) {
    if (this.fin) return this.fin;
    this.asalto += 1;
    this.a.puntos = this.b.puntos = 0;
    this.a.mod = ESQUINAS[instruccionA] || NEUTRA;
    this.b.mod = ESQUINAS[instruccionB] || NEUTRA;

    for (let i = 0; i < P.INTERCAMBIOS; i++) {
      const r = this.suelo === null ? this.intercambioPie() : this.intercambioSuelo();
      if (r && (r[0] === "ko" || r[0] === "sub")) {
        this.fin = {
          gana: r[1].p,
          metodo: r[0] === "ko" ? "KO/TKO" : "Sumision",
          asalto: this.asalto,
        };
        return this.fin;
      }
      this.a.stam = Math.max(0, this.a.stam);
      this.b.stam = Math.max(0, this.b.stam);
    }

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
}

// Pelea entera de una sentada. esquinaA/esquinaB son funciones que
// reciben el resumen del asalto y devuelven la instrucción siguiente.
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
