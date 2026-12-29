// =====================================================================
//  Liga Combate — capa de datos sobre Supabase
// =====================================================================
import { createClient } from "https://cdn.jsdelivr.net/npm/@supabase/supabase-js@2/+esm";


// Iconos de línea en vez de emojis. Un emoji grande en el centro de una
// pantalla vacía convierte la app en un juguete; una línea fina, no.
const ICOV = (() => {
  const w = d => '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" ' +
    'stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' + d + '</svg>';
  return {
    apuesta:  w('<path d="M4 7h16v4a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4V7z"/><path d="M14 7v12" stroke-dasharray="2 2.5"/>'),
    calendar: w('<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>'),
    ranking:  w('<path d="M4 20h4v-7H4zM10 20h4V5h-4zM16 20h4v-11h-4z"/>'),
    historia: w('<path d="M4 18l5-6 4 3 7-8"/><path d="M4 4v16h16"/>'),
    candado:  w('<rect x="4.5" y="10.5" width="15" height="10" rx="2.5"/><path d="M8 10.5V7.5a4 4 0 0 1 8 0v3"/>'),
    octo:     w('<path d="M8.2 3h7.6L21 8.2v7.6L15.8 21H8.2L3 15.8V8.2z"/><path d="M12 8.5v7M8.5 12h7"/>'),
  };
})();

const SUPABASE_URL = "https://bleemrijqpdzpjvaamiv.supabase.co";
const SUPABASE_KEY = "sb_publishable_hbuEsmva8RP5h54K-b7EzQ_xBtqXdjP";
const sb = createClient(SUPABASE_URL, SUPABASE_KEY);

/* ---------- utilidades ---------- */
const $ = s => document.querySelector(s);
function esc(s){return String(s==null?"":s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]))}
function n2(v){return (Math.round(Number(v)*100)/100).toFixed(2)}
function money(v){const x=Number(v)||0;return (x<0?"-":"")+n2(Math.abs(x)).replace(".",",")}
function sgn(v){const x=Number(v)||0;return (x>0?"+":x<0?"-":"")+n2(Math.abs(x)).replace(".",",")}
const MES=["enero","febrero","marzo","abril","mayo","junio","julio","agosto","septiembre","octubre","noviembre","diciembre"];
function mesKey(d){const x=new Date(d);return isNaN(x)?mesKey(new Date()):x.getFullYear()+"-"+String(x.getMonth()+1).padStart(2,"0")}
function mesNom(k){const p=String(k||"").split("-");return (MES[(parseInt(p[1],10)||1)-1]||"")+" "+(p[0]||"")}
function fFecha(s){const d=new Date(s);if(isNaN(d))return String(s||"");
  const dias=["dom","lun","mar","mié","jue","vie","sáb"];
  return dias[d.getDay()]+" "+d.getDate()+" "+MES[d.getMonth()].slice(0,3)+" · "+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");}
function fCorta(t){const d=new Date(t);if(isNaN(d))return "";
  return d.getDate()+" "+MES[d.getMonth()].slice(0,3)+" "+String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");}
function col(seed){let h=0;const s=String(seed||"x");for(let i=0;i<s.length;i++)h=(h*31+s.charCodeAt(i))>>>0;return "hsl("+(h%360)+" 72% 62%)"}
function ini(nm){const p=String(nm||"?").trim().split(/\s+/);return ((p[0]||"?")[0]+(p[1]?p[1][0]:"")).toUpperCase()}
function lunesDe(t){const x=new Date(t);if(isNaN(x))return lunesDe(Date.now());
  x.setHours(0,0,0,0);x.setDate(x.getDate()-((x.getDay()+6)%7));return x;}
function semKey(t){const l=lunesDe(t);return l.getFullYear()+"-"+String(l.getMonth()+1).padStart(2,"0")+"-"+String(l.getDate()).padStart(2,"0");}
function semNom(k){const l=new Date(k+"T00:00:00");if(isNaN(l))return k;
  const f=new Date(l);f.setDate(f.getDate()+6);
  return l.getDate()+" "+MES[l.getMonth()].slice(0,3)+" – "+f.getDate()+" "+MES[f.getMonth()].slice(0,3);}

/* ---------- estado ---------- */
const S={uid:null,email:null,esAdmin:false,
  // Tus ligas y en cuál estás jugando. Antes la app era de una sola.
  ligas:[],ligaId:null,canal:null,reloj:null,posAnt:null,mando:false,
  cartas:[], duelos:[], ventas:{},
  liga:{nombre:"Liga Combate",bancoInicial:1000,apuestaMax:250,moneda:"€",topeJornadaPct:25,precioCarta:75},
  eventos:[],jugadores:[],resumen:{},
  tab:"peleas",evFil:"prox",betFil:"pend",ligaFil:"mes",mesVista:mesKey(new Date()),
  slip:[],slipModo:"combi",abiertos:{},evAbiertos:{},btAbiertos:{},editando:null,cargando:false,fallo:null};

const MLBL={KO:"KO/TKO",SUB:"Sumisión",DEC:"Decisión"};
// Cuántas peleas de cada categoría llegan a las tarjetas de los jueces.
// Tiene que coincidir con tasa_decision() del servidor.
function sinTildes(x){return (x||"").normalize("NFD").replace(/[\u0300-\u036f]/g,"").toLowerCase();}
function tasaDecision(cat,disc){
  const c=sinTildes(cat);
  if(disc==="boxeo")return 0.55;
  if(c.includes("semipesado"))return 0.36;
  if(c.includes("pesado"))return 0.32;
  if(c.includes("medio"))return 0.40;
  if(c.includes("lter"))return 0.47;
  if(c.includes("ligero"))return 0.47;
  if(c.includes("pluma"))return 0.52;
  if(c.includes("gallo"))return 0.53;
  if(c.includes("mosca"))return 0.54;
  if(c.includes("paja"))return 0.62;
  return 0.47;}
// Solo en veladas de la UFC: fuera de ahí no hay datos fiables de la categoría.
// Mercado retirado: las cuotas estimadas se desviaban demasiado de las reales.
// Para reactivarlo, quita la línea de abajo y vuelve a ejecutar el SQL 12.
const DISTANCIA_ACTIVA=false;
function distancia(f,ev){
  if(!DISTANCIA_ACTIVA)return null;
  if(!conMercado(f))return null;
  if(!/ufc/i.test((ev&&ev.promotora)||""))return null;
  const p=tasaDecision(f.categoria,ev&&ev.disciplina),mg=1.09;
  const q=x=>Math.max(1.05,Math.round((1/(x*mg))*100)/100);
  return {SI:q(p),NO:q(1-p)};}
const STL={pendiente:["p","En juego"],ganada:["g","Ganada"],perdida:["l","Perdida"],anulada:["a","Anulada"]};

/* ---------- cuotas de método (misma fórmula que el servidor) ---------- */
function reparto(disc){return disc==="boxeo"?{KO:.45,SUB:0,DEC:.55}:{KO:.42,SUB:.20,DEC:.38}}
function metodos(f,ev){
  const dA=Number(f.cuotaA)||0,dB=Number(f.cuotaB)||0,dX=Number(f.cuotaX)||0;
  if(dA<=1||dB<=1)return null;
  const iA=1/dA,iB=1/dB,iX=dX>1?1/dX:0,tot=iA+iB+iX;
  const pA=iA/tot,pB=iB/tot,r=reparto(ev&&ev.disciplina),out={},mg=1.09;
  for(const m of ["KO","SUB","DEC"]){
    if(!r[m])continue;
    out["A-"+m]=Math.max(1.05,Math.round((1/(pA*r[m]*mg))*100)/100);
    out["B-"+m]=Math.max(1.05,Math.round((1/(pB*r[m]*mg))*100)/100);}
  return out;}

/* ---------- acceso a peleas ---------- */
function findFight(fid){
  for(const e of S.eventos) for(const f of (e.peleas||[])) if(f.id===fid) return {ev:e,f:f};
  return null;}
function cierreDe(ev,f){ return (f&&f.cierre)||ev.fecha; }
// El mercado de una velada se cierra entero con su primera pelea: así todos
// apuestan con la misma información. Las anuladas no cuentan para esa hora.
function cierreEv(ev){
  let t=new Date(ev.fecha).getTime(); if(isNaN(t))t=Infinity;
  for(const f of (ev.peleas||[])){
    if(f.resultado||!f.cierre)continue;
    const d=new Date(f.cierre).getTime();
    if(!isNaN(d)&&d<t)t=d;}
  return t;}
function cerrada(ev,f){ if(f.resultado)return true;
  const t=cierreEv(ev); return isFinite(t)&&t<=Date.now();}
function conMercado(f){ return Number(f.cuotaA)>1 && Number(f.cuotaB)>1; }
// las anuladas (cambio de rival, caídas del cartel) no cuentan para nada:
// ni se enseñan ni deciden si la velada está en juego
function anulada(f){ return !!(f.resultado&&f.resultado.ganador==="NC"); }
function vivas(ev){ return (ev.peleas||[]).filter(f=>!anulada(f)); }
function evEstado(ev){
  const ps=vivas(ev),res=ps.filter(f=>f.resultado).length;
  if(ps.length&&res===ps.length)return "fin";
  if(ps.some(f=>cerrada(ev,f)))return "curso";
  const d=new Date(ev.fecha);
  return (!isNaN(d)&&d.getTime()<=Date.now())?"curso":"prox";}
function etiqueta(f,mer,pick){
  if(mer==="ganador")return "Gana "+(pick==="A"?f.a.nombre:pick==="B"?f.b.nombre:"empate");
  if(mer==="distancia")return pick==="SI"?"Llega al final":"Acaba antes del final";
  const p=pick.split("-");return (p[0]==="A"?f.a.nombre:f.b.nombre)+" por "+(MLBL[p[1]]||p[1]);}
function subtexto(ev,f){return f.a.nombre+" vs "+f.b.nombre+" · "+ev.nombre}
function cuotaDe(ev,f,mer,pick){
  if(mer==="ganador")return pick==="A"?f.cuotaA:pick==="B"?f.cuotaB:f.cuotaX;
  if(mer==="distancia"){const d=distancia(f,ev);return d?d[pick]:null;}
  const mk=metodos(f,ev);return mk?mk[pick]:null;}

/* ---------- resolución ---------- */
function resolSel(s){
  const h=findFight(s.fid); if(!h)return "anula";
  const r=h.f.resultado; if(!r)return "pend";
  if(r.ganador==="NC")return "anula";
  if(s.mercado==="ganador")return r.ganador===s.pick?"gana":"pierde";
  const p=String(s.pick).split("-");
  if(r.ganador!==p[0])return "pierde";
  if(!r.metodo)return "anula";
  return r.metodo===p[1]?"gana":"pierde";}
function resolBet(b){
  const legs=[];let pend=false,perd=false,cuota=1;
  for(const s of (b.sel||[])){const e=resolSel(s);legs.push(e);
    if(e==="pend")pend=true;else if(e==="pierde")perd=true;
    if(e==="gana")cuota*=Number(s.cuota)||1;}
  let estado=perd?"perdida":pend?"pendiente":"ganada";
  if(!perd&&!pend&&legs.length&&legs.every(e=>e==="anula"))estado="anulada";
  const retorno=estado==="ganada"?(Number(b.importe)||0)*cuota:estado==="anulada"?(Number(b.importe)||0):0;
  return {estado,legs,retorno};}

function betsDe(j){return (j&&j.apuestas)||[]}
// Si la liga no se reinicia cada mes, el saldo es el de toda la
// temporada: filtrar por mes dejaria a todo el mundo a 1000 el dia 1.
function stats(j,mes){
  if(mes&&S.liga&&S.liga.reinicioMensual===false)mes=null;
  let imp=0,ret=0,pendImp=0,nP=0,nG=0,nL=0;
  for(const b of betsDe(j)){
    if(mes&&b.mes!==mes)continue;
    const r=resolBet(b),i=Number(b.importe)||0;
    if(r.estado==="pendiente"){pendImp+=i;nP++;continue;}
    imp+=i;ret+=r.retorno;
    if(r.estado==="ganada")nG++;else if(r.estado==="perdida")nL++;}
  // los boletos en juego de los demás no se ven: el servidor nos da el total
  const rs=S.resumen[j.id];
  if(rs&&j.id!==S.uid){pendImp=Number(rs.importe_pendiente)||0;nP=Number(rs.n_pendientes)||0;}
  const banco=Number(S.liga.bancoInicial)||1000;
  // los duelos ganados o perdidos si mueven dinero de verdad
  const du=saldoDuelos(j.id,mes,null);
  // y lo que haya sacado vendiendo cartas
  const vn=((S.ventas||{})[j.id]||{}).total||0;
  return {saldo:banco+ret-imp+du+vn,disp:banco+ret-imp+du+vn-pendImp,
          benef:ret-imp+du+vn,pendImp,nP,nG,nL,vendidas:((S.ventas||{})[j.id]||{}).n||0};}
function mesesActivos(){const m={};
  for(const j of S.jugadores) for(const b of betsDe(j)) if(b.mes)m[b.mes]=1;
  m[mesKey(new Date())]=1;return Object.keys(m).sort().reverse();}
function ranking(mes){
  const arr=S.jugadores.map(j=>({j,s:stats(j,mes)}));
  arr.sort((a,b)=>(b.s.saldo-a.s.saldo)||((new Date(a.j.alta))-(new Date(b.j.alta))));return arr;}
function general(){
  const mesAct=mesKey(new Date()),ms=mesesActivos().filter(m=>m<mesAct),gan={};
  for(const m of ms){const r=ranking(m);if(r.length&&r[0].s.benef!==0)gan[r[0].j.id]=(gan[r[0].j.id]||0)+1;}
  const arr=S.jugadores.map(j=>({j,s:stats(j,null),meses:gan[j.id]||0}));
  arr.sort((a,b)=>(b.meses-a.meses)||(b.s.benef-a.s.benef));return arr;}
function nombreDe(j){return (j&&j.apodo)||"Jugador"}
function yo(){return S.jugadores.find(j=>j.id===S.uid)}

/* Los boletos de los demás se tapan hasta que cierran sus peleas. La
   excepción es el careo: si una carta jugada señala este boleto, está
   destapado para toda la liga aunque el mercado siga abierto. */
function destapadoPorCareo(id){
  return (S.cartas||[]).some(c=>c.tipo==="prensa"&&c.estado==="jugada"&&c.apuesta_id===id);}
function destapada(b){
  if(!b||!b.sel||!b.sel.length)return true;
  if(destapadoPorCareo(b.id))return true;
  return b.sel.every(s=>{const h=findFight(s.fid);return h?cerrada(h.ev,h.f):true});}
function editableBoleto(b){
  if(!b||!b.sel||!b.sel.length)return false;
  return b.sel.every(s=>{const h=findFight(s.fid);return h&&!cerrada(h.ev,h.f)});}
function pctJornada(){const p=Number(S.liga.topeJornadaPct);return p>0?p:0}
function presupuesto(j){const p=pctJornada();if(!p)return Infinity;
  return Math.max(0,Math.round(stats(j,mesKey(new Date())).saldo*p)/100);}
function gastadoJornada(j,sem,excl){let t=0;
  for(const b of betsDe(j)){if(excl&&b.id===excl)continue;if(b.semana===sem)t+=Number(b.importe)||0}
  return t;}
function dispMio(){
  const me=yo();let d=me?stats(me,mesKey(new Date())).disp:(Number(S.liga.bancoInicial)||1000);
  if(S.editando&&me){const ob=betsDe(me).find(x=>x.id===S.editando);if(ob)d+=Number(ob.importe)||0;}
  return d;}

/* ---------- carga de datos ---------- */
async function cargar(){
  // Sin liga elegida no hay nada que cargar: en el lobby esto petaba y,
  // al enseñar el error, volvia a destapar la pantalla de la liga.
  if(!S.ligaId)return;
  if(S.cargando)return; S.cargando=true;
  try{
    // Si una consulta se queda colgada, antes te dejaba los recuadros
    // vacíos para siempre y parecía que estaba cargando. Ahora se rinde.
    const conPlazo=(p,seg=20)=>Promise.race([p,
      new Promise((_,no)=>setTimeout(()=>no(new Error("tardó más de "+seg+"s")),seg*1000))]);
    // Todo lo de la liga en la que estás. Las veladas son comunes: todas
    // las ligas apuestan sobre los mismos combates de verdad.
    // La cartelera, del archivo si está al día; si no, de la base.
    const delArchivo=await pideCartelera();
    const [evs,jugs,aps,res,lig,crt,dls,vts]=await conPlazo(Promise.all([
      delArchivo
        ? Promise.resolve({data:delArchivo,error:null})
        : sb.from("eventos").select("*, peleas(*)").order("fecha",{ascending:true}),
      sb.from("miembros").select("*").eq("liga_id",S.ligaId),
      // el servidor ya las manda de la mas nueva a la mas vieja
      sb.rpc("apuestas_de",{p_liga:S.ligaId}),
      sb.rpc("resumen_liga",{p_liga:S.ligaId}),
      sb.from("ligas").select("*").eq("id",S.ligaId).maybeSingle(),
      sb.rpc("cartas_de",{p_liga:S.ligaId}),
      sb.rpc("duelos_de",{p_liga:S.ligaId}),
      sb.rpc("ventas_de",{p_liga:S.ligaId})
    ]));
    const cfg={data:null,error:null};
    // Una consulta puede volver con error sin reventar: hay que mirarlo.
    for(const [et,r] of [["eventos",evs],["miembros",jugs],
                         ["apuestas",aps],["resumen",res]])
      if(r&&r.error)throw new Error(et+": "+(r.error.message||r.error.code||"error"));

    // Los ajustes ya no son de la app entera: son de esta liga.
    // La fila de verdad de la liga: mis_ligas no trae los ajustes y antes
    // se quedaban todos en el valor por defecto sin que se notara.
    const L=(lig&&lig.data)||S.ligas.find(x=>x.id===S.ligaId);
    if(L)S.liga={precioCarta:Number(L.precio_carta)||75,
      nombre:L.nombre,bancoInicial:Number(L.banco_inicial),
      apuestaMax:Number(L.apuesta_max),moneda:L.moneda||"€",
      topeJornadaPct:Number(L.tope_jornada_pct),codigo:L.codigo,abierta:L.abierta,
      reinicioMensual:L.reinicio_mensual!==false,
      apuestasAbiertas:!!L.apuestas_abiertas,
      combinadas:L.combinadas!==false,
      cuotaMax:Number(L.cuota_max)||0};

    S.eventos=(evs.data||[]).map(e=>({
      id:e.id,nombre:e.nombre,promotora:e.promotora,disciplina:e.disciplina,fecha:e.fecha,lugar:e.lugar,
      peleas:(e.peleas||[]).sort((a,b)=>(a.orden-b.orden)).map(p=>({
        id:p.id,a:{nombre:p.a_nombre,record:p.a_record,pais:p.a_pais},
              b:{nombre:p.b_nombre,record:p.b_record,pais:p.b_pais},
        categoria:p.categoria,
        cuotaA:p.cuota_a==null?null:Number(p.cuota_a),
        cuotaB:p.cuota_b==null?null:Number(p.cuota_b),
        cuotaX:p.cuota_x==null?null:Number(p.cuota_x),
        cierre:p.cierre||null,titulo:p.titulo,fuente:p.fuente,
        resultado:p.res_ganador?{ganador:p.res_ganador,metodo:p.res_metodo,detalle:p.res_detalle}:null}))
    }));

    // Las cartas y los duelos son opcionales: si todavia no has pasado el
    // SQL nuevo, la app sigue funcionando sin ellos.
    S.cartas=(crt&&!crt.error&&crt.data)||[];
    S.duelos=(dls&&!dls.error&&dls.data)||[];
    // lo que ha ganado cada uno vendiendo cartas
    S.ventas={};
    for(const v of ((vts&&!vts.error&&vts.data)||[]))
      S.ventas[v.jugador_id]={n:Number(v.cuantas)||0,total:Number(v.total)||0};

    S.resumen={};
    for(const r of (res.data||[]))S.resumen[r.jugador_id]=r;

    const porJugador={};
    for(const a of (aps.data||[])){
      const sel=(a.selecciones||[]).map(s=>{
        const h=findFight(s.pelea_id);
        return {fid:s.pelea_id,mercado:s.mercado,pick:s.pick,cuota:Number(s.cuota),
          etq:h?etiqueta(h.f,s.mercado,s.pick):"(pelea borrada)",
          sub:h?subtexto(h.ev,h.f):""};});
      (porJugador[a.jugador_id]=porJugador[a.jugador_id]||[]).push(
        {id:a.id,importe:Number(a.importe),mes:a.mes,semana:a.semana,ts:a.creada,sel});}

    S.jugadores=(jugs.data||[]).map(j=>({id:j.usuario_id,apodo:j.apodo,alta:j.alta,
      apuestas:porJugador[j.usuario_id]||[]}));
    if(!S.jugadores.some(j=>j.id===S.uid))S.jugadores.push({id:S.uid,apodo:"",alta:new Date().toISOString(),apuestas:[]});

    // Manda quien creó la liga, no un admin de toda la aplicación.
    // Dos cosas distintas que antes eran la misma, y eso era un agujero:
    //  · esAdmin: quien lleva la cartelera para TODAS las ligas. Crea
    //    eventos, mete resultados. Eso no puede tocarlo cualquiera que
    //    se cree una liga, o te borra las peleas de todo el mundo.
    //  · mando: quien creó esta liga. Manda en SU liga y en nada más.
    S.mando=!!(L&&L.soy_admin);
    try{ const adm=await sb.rpc("es_admin"); S.esAdmin=!!adm.data; }
    catch(e){ S.esAdmin=false; }
  }catch(e){ console.error(e); S.fallo=e&&e.message||String(e); }
  S.cargando=false;
  // Mientras haya velada, la app se queda escuchando; cuando acaba, se apaga.
  try{ if(hayDirecto()&&!S.canal&&!S.reloj)arranqueDirecto();
       else if(!hayDirecto())pararDirecto(); }catch(e){}
  try{ renderAll(); }catch(e){ console.error(e); S.fallo=S.fallo||("al pintar: "+(e&&e.message||e)); }
  if(S.fallo)avisaFallo(S.fallo);
  // La primera vez que entras en una liga, te la enseñamos por encima.
  try{ if(!S.fallo)arrancaTut(); }catch(e){}}

// El error, en la pantalla y en cristiano. Que no haya que abrir la consola
// del navegador en un móvil para saber qué ha pasado.
function avisaFallo(txt){
  const a=$("#app"); if(!a)return;
  a.classList.remove("hide");
  const prev=$("#falloBox"); if(prev)prev.remove();
  const d=document.createElement("div");
  d.id="falloBox"; d.className="box";
  d.style.cssText="margin:10px 0;border-color:var(--red,#e8705f)";
  d.innerHTML='<b style="color:var(--red,#e8705f)">No he podido cargar la liga</b>'+
    '<div style="font-size:13px;color:var(--tx2);margin:6px 0 10px;line-height:1.5">'+
    String(txt).replace(/[<>]/g,"")+'</div>'+
    '<button class="btn mini" id="falloOtra">Probar otra vez</button>';
  a.insertBefore(d,a.firstChild);
  const b=$("#falloOtra");
  if(b)b.onclick=()=>{S.fallo=null;d.remove();cargar();};
}

/* ---------- boleto ---------- */
function enSlip(fid,mer,pick){return S.slip.some(s=>s.fid===fid&&s.mercado===mer&&s.pick===pick)}
function toggleSel(ev,f,mer,pick){
  const i=S.slip.findIndex(s=>s.fid===f.id&&s.mercado===mer&&s.pick===pick);
  if(i>=0)S.slip.splice(i,1);
  else{
    const cu=Number(cuotaDe(ev,f,mer,pick));
    // Lo mismo que comprueba el servidor, pero avisando antes de que te
    // lleves el chasco al confirmar.
    const tope=Number(S.liga&&S.liga.cuotaMax)||0;
    if(tope>0&&cu>tope)
      return alertBox("En esta liga la cuota máxima es "+n2(tope).replace(".",",")+
        ". Esa va a "+n2(cu).replace(".",",")+".");
    if(S.liga&&S.liga.combinadas===false&&S.slip.length>=1&&!S.slip.some(s=>s.fid===f.id))
      return alertBox("En esta liga solo se permiten apuestas simples. Quita la otra para poner esta.");
    S.slip=S.slip.filter(s=>s.fid!==f.id);
    S.slip.push({fid:f.id,mercado:mer,pick,cuota:cu,
      etq:etiqueta(f,mer,pick),sub:subtexto(ev,f)});}
  renderSlip();renderPeleas();}
function slipCuota(){let c=1;for(const s of S.slip)c*=Number(s.cuota)||1;return c}
function semSlip(sels){let t=0;
  for(const s of sels){const h=findFight(s.fid);if(h){const d=new Date(cierreDe(h.ev,h.f));if(!isNaN(d))t=Math.max(t,d.getTime())}}
  return semKey(t||Date.now());}

function renderSlip(){
  const bar=$("#slipBar"),n=S.slip.length;
  if(!n){bar.classList.add("hide");document.body.style.paddingBottom="calc(80px + var(--sa))";}
  else{bar.classList.remove("hide");document.body.style.paddingBottom="calc(150px + var(--sa))";
    $("#sbN").textContent=n+(n===1?" selección":" selecciones");
    $("#sbC").textContent=(S.slipModo==="combi"&&n>1)?("cuota combinada "+n2(slipCuota())):(n>1?"apuestas simples":"cuota "+n2(slipCuota()));}
  const box=$("#shItems");
  box.innerHTML=S.slip.map((s,k)=>'<div class="sl-it"><div class="m"><div>'+esc(s.etq)+'</div><div class="sub">'+esc(s.sub)+
    '</div></div><div class="cq">'+n2(s.cuota)+'</div><button class="x" data-rm="'+k+'" aria-label="Quitar">✕</button></div>').join("")
    ||'<div class="empty" style="padding:22px"><div class="big">'+ICOV.apuesta+'</div>Toca una cuota para empezar</div>';
  box.querySelectorAll("[data-rm]").forEach(b=>b.onclick=()=>{S.slip.splice(+b.dataset.rm,1);renderSlip();renderPeleas();});
  const ed=$("#shEdit"); if(ed)ed.classList.toggle("hide",!S.editando);
  const go=$("#shGo"); if(go)go.textContent=S.editando?"Guardar cambios":"Confirmar apuesta";
  if(!S.slip.length)S.editando=null;
  $("#shTog").style.display=S.slip.length>1?"":"none";
  $("#shTog").querySelectorAll("button").forEach(b=>b.setAttribute("aria-pressed",String(b.dataset.m===S.slipModo)));
  calcSheet();}

function calcSheet(){
  const imp=parseFloat($("#shStake").value)||0,n=S.slip.length,combi=(S.slipModo==="combi"||n<2);
  const me=yo(),disp=dispMio(),total=combi?imp:imp*n,c=slipCuota();
  $("#shLbl").textContent=combi?"Cuota total":"Importe total ("+n+" × "+money(imp)+")";
  $("#shOdd").textContent=combi?n2(c):money(total)+S.liga.moneda;
  let win=0;
  if(combi)win=imp*c-imp; else for(const s of S.slip)win+=imp*(Number(s.cuota)||1)-imp;
  $("#shWin").textContent="+"+money(win)+S.liga.moneda;

  let err="",info="";const max=Number(S.liga.apuestaMax)||0;
  if(!n)err="Añade al menos una selección.";
  else if(imp<1)err="Importe mínimo 1"+S.liga.moneda+".";
  else if(max&&imp>max)err="Máximo "+money(max)+S.liga.moneda+" por apuesta.";
  else if(total>disp+0.001)err="No te llega el saldo: te quedan "+money(disp)+S.liga.moneda+".";
  else if(combi&&n>12)err="Máximo 12 selecciones por combinada.";
  if(!err&&me&&pctJornada()){
    const add={};
    if(combi){const k=semSlip(S.slip);add[k]=(add[k]||0)+imp;}
    else for(const x of S.slip){const k=semSlip([x]);add[k]=(add[k]||0)+imp;}
    const pres=presupuesto(me);
    for(const k of Object.keys(add)){
      if(err)break;
      const ya=gastadoJornada(me,k,S.editando),queda=pres-ya;
      if(add[k]>queda+0.001)err="Jornada "+semNom(k)+": tu tope es "+money(pres)+S.liga.moneda+" ("+pctJornada()+"% de tu patrimonio) y ya llevas "+money(ya)+S.liga.moneda+". Te quedan "+money(Math.max(0,queda))+S.liga.moneda+".";
      else info="Jornada "+semNom(k)+": te quedarán "+money(queda-add[k])+S.liga.moneda+" de "+money(pres)+S.liga.moneda+".";}}
  const e=$("#shErr");e.textContent=err;e.classList.toggle("hide",!err);
  const iE=$("#shInfo");if(iE){iE.textContent=err?"":info;iE.classList.toggle("hide",!!err||!info);}
  $("#shGo").disabled=!!err;}

function abrirSheet(){if(S.slip.length){const e=$("#sheet");e.classList.remove("yendo");e.classList.add("on");renderSlip();}}

/* Cuánto dura la salida. Si el móvil tiene puesto "reducir movimiento",
   no animamos nada y se cierra al instante. */
const SIN_MOVIMIENTO = () => {
  try{ return matchMedia("(prefers-reduced-motion: reduce)").matches; }catch(e){ return false; }};
function cierraConGracia(el,luego){
  if(!el)return luego&&luego();
  if(SIN_MOVIMIENTO()){ el.classList.remove("on"); el.classList.remove("yendo"); return luego&&luego(); }
  el.classList.add("yendo");
  setTimeout(()=>{ el.classList.remove("on"); el.classList.remove("yendo"); if(luego)luego(); },240);}
function cerrarSheet(){ cierraConGracia($("#sheet")); }

async function confirmar(){
  const btn=$("#shGo");btn.disabled=true;btn.textContent="Guardando…";
  const imp=parseFloat($("#shStake").value)||0;
  const combi=(S.slipModo==="combi"||S.slip.length<2);
  const paq=s=>({pelea:s.fid,mercado:s.mercado,pick:s.pick});
  try{
    if(S.editando){
      const {error}=await sb.rpc("editar_apuesta",{p_id:S.editando,p_importe:imp,p_selecciones:S.slip.map(paq)});
      if(error)throw error;
    }else if(combi){
      const {error}=await sb.rpc("crear_apuesta",{p_importe:imp,p_selecciones:S.slip.map(paq)});
      if(error)throw error;
    }else{
      for(const s of S.slip){
        const {error}=await sb.rpc("crear_apuesta",{p_importe:imp,p_selecciones:[paq(s)]});
        if(error)throw error;}
    }
    S.editando=null;S.slip=[];cerrarSheet();
    await cargar();
    S.tab="apuestas";S.betFil="pend";renderNav();renderTab();
  }catch(e){
    const er=$("#shErr");er.textContent=(e&&(e.message||e.hint))||"No se pudo guardar la apuesta.";er.classList.remove("hide");
  }
  btn.textContent=S.editando?"Guardar cambios":"Confirmar apuesta";calcSheet();}

/* ---------- diálogos ---------- */
function mini(html,cb){
  const d=document.createElement("div");d.className="sheet on";
  d.innerHTML='<div class="bd"></div><div class="pn"><div class="pn-in"><div class="grab"></div>'+html+'</div></div>';
  document.body.appendChild(d);
  const close=v=>{
    if(SIN_MOVIMIENTO()){ d.remove(); if(cb)cb(v); return; }
    d.classList.add("yendo");
    setTimeout(()=>{ d.remove(); if(cb)cb(v); },240);};
  d.querySelector(".bd").onclick=()=>close(false);
  d.querySelectorAll("[data-x]").forEach(b=>b.onclick=()=>close(b.dataset.x==="1"));}
function alertBox(msg){mini('<div style="font-size:14px;margin-bottom:14px">'+esc(msg)+'</div><button class="btn" data-x="1">Vale</button>')}
function confirmar2(msg){return new Promise(res=>mini('<div style="font-size:14px;margin-bottom:14px">'+esc(msg)+
  '</div><div class="g2"><button class="btn sec" data-x="0">Cancelar</button><button class="btn dgr" data-x="1">Sí, borrar</button></div>',res))}

/* ---------- peleas ---------- */
const MESC=["ENE","FEB","MAR","ABR","MAY","JUN","JUL","AGO","SEP","OCT","NOV","DIC"];

/* "30 ENE · 23:00". Si no hay fecha de verdad, no se inventa. */
function diaCorto(fecha){
  const d=new Date(fecha);
  if(isNaN(d))return "fecha por confirmar";
  return d.getDate()+" "+MESC[d.getMonth()]+" \u00b7 "+
    String(d.getHours()).padStart(2,"0")+":"+String(d.getMinutes()).padStart(2,"0");}

/* El título de la velada. Los numerados ya se llaman "UFC 336: Van vs Kape",
   así que nos quedamos con lo de antes de los dos puntos; el combate va
   debajo, sacado de la cartelera de verdad. */
function tituloVelada(ev){
  const n=String(ev.nombre||"").trim();
  const i=n.indexOf(":");
  return i>0 ? n.slice(0,i).trim() : n;}

/* El estelar: la primera pelea del cartel, con sus banderas. No se saca del
   nombre, se saca de la cartelera, así que siempre cuadra. */
function estelar(ev,peleas){
  const f=(peleas&&peleas.length?peleas:(ev.peleas||[]))[0];
  if(!f||!f.a||!f.b)return '<div class="sub vacio">Cartel por publicar</div>';
  const bA=bandera(f.a.pais),bB=bandera(f.b.pais);
  return '<div class="sub">'+(bA?'<i>'+bA+'</i>':'')+'<b>'+esc(apellido(f.a.nombre))+'</b>'+
    '<span class="ve">VS</span><b>'+esc(apellido(f.b.nombre))+'</b>'+(bB?'<i>'+bB+'</i>':'')+'</div>';}

/* Solo el apellido: en una línea no caben dos nombres completos. */
function apellido(n){
  const p=String(n||"").trim().split(/\s+/);
  return p.length>1 ? p.slice(1).join(" ") : (p[0]||"");}

/* "mañana" se entiende mejor que una fecha. */
function cuantoFalta(fecha){
  const ms=new Date(fecha).getTime()-Date.now();
  if(!isFinite(ms))return "";
  if(ms<0)return "ya ha pasado";
  const h=ms/36e5;
  if(h<1)return "en "+Math.max(1,Math.round(ms/6e4))+" min";
  if(h<24)return "en "+Math.round(h)+(Math.round(h)===1?" hora":" horas");
  const dd=Math.round(h/24);
  return dd===1?"mañana":"en "+dd+" días";}

function renderPeleas(){
  const seg=$("#segEv"),fils=[["prox","Próximos"],["todos","Todos"],["fin","Resueltos"]];
  seg.innerHTML=fils.map(f=>'<button data-f="'+f[0]+'" aria-pressed="'+(S.evFil===f[0])+'">'+f[1]+'</button>').join("");
  seg.querySelectorAll("button").forEach(b=>b.onclick=()=>{S.evFil=b.dataset.f;renderPeleas()});

  let evs=S.eventos.slice().sort((a,b)=>new Date(a.fecha)-new Date(b.fecha));
  evs=evs.filter(e=>{const st=evEstado(e);return S.evFil==="todos"?true:S.evFil==="fin"?st==="fin":st!=="fin"});
  const box=$("#listaPeleas"),me=yo();
  olvidaVeladas();
  let ban="";
  ban+=pintaMiCarta()+pintaRetos()+pintaBloqueos();
  const falt=meFaltan();
  if(falt){
    const h=Math.round(falt.dias*24);
    const cuando=h<1?"está empezando":h<24?("empieza en "+h+(h===1?" hora":" horas"))
                    :("empieza en "+Math.round(falt.dias)+" días");
    ban+='<div class="falt"><b>'+esc(falt.ev.nombre)+'</b> '+esc(cuando)+
      ' y no has apostado nada.</div>';}
  if(me&&pctJornada()){const sk=semKey(Date.now()),pr=presupuesto(me),ga=gastadoJornada(me,sk);
    ban+='<div class="note"><b>Jornada '+esc(semNom(sk))+'</b><br>Tope '+money(pr)+S.liga.moneda+' ('+pctJornada()+'% de tu patrimonio) · gastado '+money(ga)+S.liga.moneda+' · te quedan <b>'+money(Math.max(0,pr-ga))+S.liga.moneda+'</b></div>';}
  const cablea=()=>{
    const dv=$("#daleVuelta");
    if(dv)dv.onclick=()=>{
      const id=dv.dataset.cid;
      dv.disabled=true;
      // El giro se enseña ya, sin esperar al servidor: si algo falla,
      // la carta se queda como estaba y no pasa nada.
      const acaba=()=>{
        try{
          const c=(S.cartas||[]).find(x=>x.id===id); if(c)c.vista=true;
          renderPeleas();
          const n=$("#verCarta"); if(n)n.classList.add("recien");
        }catch(e){ console.error(e); dv.disabled=false; }};
      // Ojo: lo que devuelve sb.rpc NO es una promesa de verdad (tiene then
      // pero no catch), así que hay que envolverlo o esto revienta y la
      // carta se queda pillada sin girar.
      Promise.resolve(sb.rpc("destapa_carta",{p_carta:id})).catch(()=>{});
      if(SIN_MOVIMIENTO())return acaba();
      dv.classList.add("girando");
      setTimeout(acaba,330);};
    const vc=$("#verCarta"); if(vc)vc.onclick=hojaCarta;
    box.querySelectorAll("[data-si]").forEach(b=>b.onclick=()=>respondeReto(b.dataset.si,true));
    box.querySelectorAll("[data-no]").forEach(b=>b.onclick=()=>respondeReto(b.dataset.no,false));};
  if(!evs.length){box.innerHTML=ban+'<div class="empty"><div class="big">'+ICOV.calendar+'</div><div>No hay eventos aquí.</div>'+
    (S.esAdmin?'<div style="font-size:12px;margin-top:6px">Añádelos desde Admin.</div>':'')+'</div>';cablea();return;}

  let h=ban;
  for(const [iEv,ev] of evs.entries()){
    const st=evEstado(ev),todas=ev.peleas||[];
    // las peleas anuladas (cambio de rival, caídas del cartel) no se enseñan:
    // ensucian la cartelera y ya no se puede apostar a ellas. El boleto de quien
    // la tuviera sí la sigue mostrando, con su devolución.
    const peleas=vivas(ev);
    if(!peleas.length&&todas.length)continue;
    // la primera velada viene abierta; las demás, cerradas hasta que las toques
    const abierta=S.evAbiertos[ev.id]!==undefined?S.evAbiertos[ev.id]:(iEv===0);
    const conCuota=peleas.filter(f=>conMercado(f)&&!cerrada(ev,f)).length;
    const tc=cierreEv(ev);
    h+='<div class="ev'+(st==="curso"?" vivo":"")+(abierta?" ab":"")+'">'+
      '<div class="ev-h" role="button" tabindex="0" data-ev="'+esc(ev.id)+'" '+
      'aria-expanded="'+abierta+'">'+
      '<div class="over"><div class="izq">'+
        (ev.promotora?'<b>'+esc(ev.promotora)+'</b> \u00b7 ':'')+
        esc(diaCorto(ev.fecha))+'</div>'+
        '<div class="der'+(st==="curso"?" viva":"")+'">'+
        (st==="curso"?"en juego":st==="fin"?"final":esc(cuantoFalta(ev.fecha)))+'</div></div>'+
      '<div class="tit">'+esc(tituloVelada(ev))+'</div>'+
      estelar(ev,peleas)+
      '<div class="pie">'+
        (peleas.length?'<span class="mini">'+peleas.length+(peleas.length===1?" pelea":" peleas")+'</span>':'')+
        (peleas.length&&!conCuota&&st!=="fin"?'<span class="mini alerta">sin cuotas a\u00fan</span>':'')+
        (ev.lugar?'<span class="mini">'+esc(ev.lugar)+'</span>':'')+
        '<span class="chev'+(abierta?" ab":"")+'">\u203a</span>'+
      '</div></div>';
    if(!abierta){h+='</div>';continue;}
    if(!peleas.length)h+='<div class="note">Cartelera por confirmar.</div>';
    for(const f of peleas){
      const cer=cerrada(ev,f),mk=conMercado(f)?metodos(f,ev):null,open=!!S.abiertos[f.id],tres=Number(f.cuotaX)>1;
      h+='<div class="ft'+(f.titulo?" ttlft":"")+'"><div class="ft-top"><span class="ft-cat">'+esc(f.categoria||"")+'</span><span>'+
         (f.titulo?'<span class="pill ttl">título</span> ':'')+
         (f.fuente==="estimada"?'<span class="pill est">cuota estimada</span>':'')+'</span></div>';
      const bA=bandera(f.a.pais),bB=bandera(f.b.pais);
      h+='<div class="ft-row"><div><div class="ft-nm">'+
         (bA?'<span class="bnd">'+bA+'</span> ':'')+esc(f.a.nombre)+'</div>'+
         (f.a.record?'<div class="ft-rec">'+esc(f.a.record)+'</div>':'')+'</div>'+
         '<div class="vs">VS</div><div><div class="ft-nm r">'+esc(f.b.nombre)+
         (bB?' <span class="bnd">'+bB+'</span>':'')+'</div>'+
         (f.b.record?'<div class="ft-rec" style="text-align:right">'+esc(f.b.record)+'</div>':'')+'</div></div>';
      const ob=(mer,pick,cu,kk)=>{
        if(!(Number(cu)>1))return "";
        return '<button class="ob" aria-pressed="'+enSlip(f.id,mer,pick)+'" '+(cer?'disabled':'')+
          ' data-ft="'+esc(f.id)+'" data-mer="'+mer+'" data-pk="'+esc(pick)+'">'+
          '<span class="k">'+esc(kk)+'</span><span class="o">'+n2(cu)+'</span></button>';};
      if(!conMercado(f)){
        h+='<div class="odds" style="grid-template-columns:1fr"><div class="ob" style="opacity:.7;cursor:default">'+
           '<span class="k">Mercado por abrir</span><span class="o" style="font-size:13px;color:var(--tx3)">sin cuotas todavía</span></div></div>';
      }else{
        h+='<div class="odds '+(tres?"c3":"c2")+'">'+ob("ganador","A",f.cuotaA,f.a.nombre)+
           (tres?ob("ganador","X",f.cuotaX,"Empate"):"")+ob("ganador","B",f.cuotaB,f.b.nombre)+'</div>';
      }
      const dist=cer?null:distancia(f,ev);
      if((mk||dist)&&!cer){
        h+='<button class="mtog" data-tg="'+esc(f.id)+'">Más mercados<span>'+(open?"▲":"▼")+'</span></button>';
        if(open){
          h+='<div class="mwrap">';
          if(dist){
            h+='<p class="mlbl">¿Llega al final?</p><div class="mgrid">'+
               ob("distancia","SI",dist.SI,"Sí, decisión")+ob("distancia","NO",dist.NO,"No, KO o sumisión")+'</div>';}
          if(mk)for(const sd of [["A",f.a.nombre],["B",f.b.nombre]]){
            h+='<p class="mlbl">Gana '+esc(sd[1])+' por…</p><div class="mgrid">';
            for(const m of ["KO","SUB","DEC"]){const k=sd[0]+"-"+m;if(mk[k])h+=ob("metodo",k,mk[k],MLBL[m]);}
            h+='</div>';}
          h+='<div style="font-size:11px;color:var(--tx3)">'+
             (mk?"Cuotas de método calculadas a partir de la del ganador. ":"")+
             (dist?"La de llegar al final sale del histórico de la categoría de peso.":"")+'</div></div>';}}
      if(f.resultado){
        const r=f.resultado,gn=r.ganador==="A"?f.a.nombre:r.ganador==="B"?f.b.nombre:r.ganador==="X"?"Empate":"Sin resultado";
        h+='<div class="res">Resultado: <b>'+esc(gn)+'</b>'+(r.metodo?' · '+esc(MLBL[r.metodo]||r.metodo):'')+(r.detalle?' · '+esc(r.detalle):'')+'</div>';}
      h+='</div>';}
    h+='</div>';}
  box.innerHTML=h;
  box.querySelectorAll(".ob").forEach(b=>{if(b.disabled)return;
    b.onclick=()=>{const hit=findFight(b.dataset.ft);if(hit)toggleSel(hit.ev,hit.f,b.dataset.mer,b.dataset.pk);};});
  box.querySelectorAll("[data-tg]").forEach(b=>b.onclick=()=>{S.abiertos[b.dataset.tg]=!S.abiertos[b.dataset.tg];renderPeleas()});
  box.querySelectorAll("[data-ev]").forEach((b,i)=>{
    const abre=()=>{const id=b.dataset.ev;
      const ahora=S.evAbiertos[id]!==undefined?S.evAbiertos[id]:(i===0);
      S.evAbiertos[id]=!ahora;renderPeleas();};
    b.onclick=abre;
    b.onkeydown=e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();abre();}};});
  cablea();}

/* ---------- tarjeta de boleto ---------- */
function cableaBoletos(box,volverADibujar){
  box.querySelectorAll("[data-bt]").forEach(b=>b.onclick=()=>{
    const k=b.dataset.bt;S.btAbiertos[k]=!S.btAbiertos[k];volverADibujar();});}

function tarjetaApuesta(b,r,titulo,pref){
  let cu=1;for(const s of (b.sel||[]))cu*=Number(s.cuota)||1;
  const st=STL[r.estado]||STL.pendiente;
  const sels=b.sel||[],clave=(pref||"m")+":"+b.id;
  // las simples se ven enteras; las combinadas vienen plegadas para que quepan
  const plegable=sels.length>1, abierto=!plegable||!!S.btAbiertos[clave];
  let h='<div class="bt"><div class="bt-h"><span class="t">'+titulo+'</span><span class="st '+st[0]+'">'+st[1]+'</span></div>';
  // El medico: si una pelea se cae del cartel, esa parte no cuenta.
  // Si se caen todas, te devolvemos lo que pusiste.
  if(r.estado==="anulada")
    h+='<div class="med">\u2695\ufe0f Se cay\u00f3 del cartel. Te devolvemos tus '+
       money(b.importe)+S.liga.moneda+' enteros.</div>';
  else if((r.legs||[]).some(e=>e==="anula"))
    h+='<div class="med">\u2695\ufe0f Una pelea se cay\u00f3 del cartel: esa parte no cuenta '+
       'y el boleto sigue vivo con el resto.</div>';
  if(plegable){
    const g=(r.legs||[]).filter(e=>e==="gana").length,pe=(r.legs||[]).filter(e=>e==="pierde").length;
    const res=r.estado==="pendiente"?(g?g+" de "+sels.length+" ya acertadas":sels.length+" selecciones")
      :(pe?pe+(pe===1?" fallada":" falladas")+" de "+sels.length:sels.length+" selecciones");
    h+='<button class="mtog" data-bt="'+esc(clave)+'">'+esc(res)+'<span>'+(abierto?"▲":"▼")+'</span></button>';}
  if(abierto)sels.forEach((s,i)=>{
    const e=(r.legs||[])[i],cl=e==="gana"?"g":e==="pierde"?"l":e==="anula"?"a":"";
    const marca=e==="gana"?' <span class="mark">✓</span>':e==="pierde"?' <span class="mark">✕</span>':e==="anula"?' <span class="mark">devuelta</span>':"";
    h+='<div class="leg '+cl+'"><span class="dot"></span><span style="flex:1;min-width:0"><div class="nm">'+esc(s.etq)+marca+
       '</div><div class="sub">'+esc(s.sub)+'</div></span><span class="cq">'+n2(s.cuota)+'</span></div>';});
  h+='<div class="bt-f"><span>Importe<b>'+money(b.importe)+S.liga.moneda+'</b></span><span>'+
     ((b.sel||[]).length>1?"Cuota total":"Cuota")+'<b>'+n2(cu)+'</b></span>'+
     '<span class="'+(r.estado==="ganada"?"win":"")+'" style="margin-left:auto;text-align:right">'+
     (r.estado==="pendiente"?"Posible retorno<b>"+money(b.importe*cu)+S.liga.moneda+"</b>":"Retorno<b>"+money(r.retorno)+S.liga.moneda+"</b>")+
     '</span></div></div>';
  return h;}

/* ---------- mis boletos ---------- */
function renderApuestas(){
  const seg=$("#segBet"),fils=[["pend","Pendientes"],["res","Resueltas"],["todas","Todas"]];
  seg.innerHTML=fils.map(f=>'<button data-f="'+f[0]+'" aria-pressed="'+(S.betFil===f[0])+'">'+f[1]+'</button>').join("");
  seg.querySelectorAll("button").forEach(b=>b.onclick=()=>{S.betFil=b.dataset.f;renderApuestas()});
  const me=yo(),bs=betsDe(me).slice().sort((a,b)=>new Date(b.ts)-new Date(a.ts));
  const out=[];
  for(const b of bs){const r=resolBet(b);
    if(S.betFil==="pend"&&r.estado!=="pendiente")continue;
    if(S.betFil==="res"&&r.estado==="pendiente")continue;
    out.push([b,r]);}
  const box=$("#listaApuestas");
  const pre=S.slip.length?'<button class="btn" id="verBoleto" style="margin:10px 0 14px">Ver mi boleto ('+S.slip.length+')</button>':"";
  const wire=()=>{const v=$("#verBoleto");if(v)v.onclick=abrirSheet;
    box.querySelectorAll("[data-bo]").forEach(b=>b.onclick=()=>borrarBoleto(b.dataset.bo));
    box.querySelectorAll("[data-ed]").forEach(b=>b.onclick=()=>editarBoleto(b.dataset.ed));
    cableaBoletos(box,renderApuestas);};
  if(!out.length){box.innerHTML=pre+'<div class="empty"><div class="big">'+ICOV.apuesta+'</div><div>Aquí no hay nada todavía.</div>'+
    '<div style="font-size:12px;margin-top:6px">Ve a Peleas y toca una cuota.</div></div>';wire();return;}
  let h="";
  for(const [b,r] of out){
    h+=tarjetaApuesta(b,r,((b.sel.length>1?"Combinada · "+b.sel.length:"Simple")+" · "+esc(fCorta(b.ts)))+
      (destapada(b)?"":' · <span style="color:var(--amb)">tapado</span>'));
    if(r.estado==="pendiente"){
      h+= editableBoleto(b)
        ? '<div style="display:flex;gap:8px;margin:-4px 0 12px"><button class="btn sec" data-ed="'+esc(b.id)+'" style="padding:9px">Editar</button><button class="btn dgr" data-bo="'+esc(b.id)+'" style="padding:9px">Borrar</button></div>'
        : '<div style="margin:-4px 0 12px;font-size:11.5px;color:var(--tx3)">Mercado cerrado: ya no se puede tocar.</div>';}}
  box.innerHTML=pre+h;wire();}

async function borrarBoleto(id){
  const me=yo(),b=betsDe(me).find(x=>x.id===id); if(!b)return;
  if(!editableBoleto(b))return alertBox("Ese mercado ya está cerrado: el boleto no se puede borrar.");
  if(!(await confirmar2("¿Borrar este boleto de "+money(b.importe)+S.liga.moneda+"? Se te devuelve el dinero.")))return;
  const {error}=await sb.rpc("borrar_apuesta",{p_id:id});
  if(error)return alertBox(error.message||"No se pudo borrar el boleto.");
  if(S.editando===id)S.editando=null;
  await cargar();}

function editarBoleto(id){
  const me=yo(),b=betsDe(me).find(x=>x.id===id); if(!b)return;
  if(!editableBoleto(b))return alertBox("Ese mercado ya está cerrado: el boleto no se puede editar.");
  let fuera=0;const nuevo=[];
  for(const s of b.sel){
    const h=findFight(s.fid);
    if(!h||cerrada(h.ev,h.f)){fuera++;continue;}
    const c=cuotaDe(h.ev,h.f,s.mercado,s.pick);
    if(!(Number(c)>1)){fuera++;continue;}
    nuevo.push({fid:s.fid,mercado:s.mercado,pick:s.pick,cuota:Number(c),
      etq:etiqueta(h.f,s.mercado,s.pick),sub:subtexto(h.ev,h.f)});}
  if(!nuevo.length)return alertBox("Ninguna de esas selecciones sigue abierta.");
  S.slip=nuevo;S.editando=id;S.slipModo=nuevo.length>1?"combi":"simple";
  $("#shStake").value=b.importe;
  renderSlip();renderPeleas();abrirSheet();
  if(fuera)setTimeout(()=>alertBox("He quitado "+fuera+" selección(es) porque su mercado ya cerró."),400);}

/* ---------- liga ---------- */
function fila(x,i,saldo,benef,sub,meses){
  const nm=nombreDe(x.j),me=x.j.id===S.uid;
  const right = saldo!=null
    ? '<div class="a num">'+money(saldo)+S.liga.moneda+'</div><div class="d num '+(benef>0?"up":benef<0?"dn":"fl")+'">'+sgn(benef)+'</div>'
    : '<div class="a num">'+(meses||0)+'</div><div class="d num '+(benef>0?"up":benef<0?"dn":"fl")+'">'+sgn(benef)+S.liga.moneda+'</div>';
  return '<div class="rw '+(me?"me ":"")+"p"+(i+1)+'"><div class="pos">'+(i+1)+'</div>'+
    '<div class="av" style="background:'+col(x.j.id)+'">'+esc(ini(nm))+'</div>'+
    '<div class="who"><div class="n">'+esc(nm)+(me?' <span style="color:var(--tx3);font-size:11px">· tú</span>':'')+
    '</div><div class="s">'+esc(sub)+'</div></div><div class="amt">'+right+'</div></div>';}

/* ===================== LAS CARTAS Y LOS DUELOS =====================
   Las cartas se juegan por el cinturón: pueden costarte la noche, pero
   NO tocan el dinero de nadie. Los duelos sí mueven dinero, porque son
   una apuesta entre dos personas, no un poder.
   El efecto se calcula aquí, no se guarda: si mañana cambiamos el 1,5
   del finalizador, no hay nada que recalcular.                        */

const CARTAS={
  corte:{n:"El corte",i:"\u2702\uFE0F",c:"Ataque",col:["#f0545a","#9b1c22"],pide:["rival"],
    d:"A un rival, su resultado de la noche cuenta la mitad. Su dinero no se toca."},
  atraco:{n:"El atraco",i:"\uD83E\uDD77",c:"Ataque",col:["#a07bff","#4c1d95"],pide:["rival"],
    d:"Apuestas por qui\u00e9n va a ganar la velada. Si aciertas, el cintur\u00f3n es tuyo en vez de suyo."},
  bloqueo:{n:"El bloqueo",i:"\uD83D\uDD12",c:"Ataque",col:["#ff9143","#b4480c"],pide:["jugada"],
    d:"Reservas una jugada: nadie m\u00e1s puede apostarla. Se publica al momento."},
  guardia:{n:"La guardia",i:"\uD83D\uDEE1\uFE0F",c:"Defensa",col:["#4b94ff","#1a3fa8"],pide:[],
    d:"Esta velada ninguna carta te toca. Si te cortan o te atracan, rebota."},
  chivato:{n:"La esquina",i:"\uD83E\uDDE4",c:"Info",col:["#1fd1b4","#0b6157"],pide:["pelea"],
    d:"Tu esquina te sopla lo que ha apostado la liga en una pelea, con tiempo de copiar."},
  prensa:{n:"El careo",i:"\uD83D\uDC41\uFE0F",c:"Cara a cara",col:["#f5c518","#8a5c06"],pide:["rival"],
    d:"Eliges a un rival y se le destapa un boleto entero. Cu\u00e1l, lo decide el azar: t\u00fa eliges a qui\u00e9n miras, no qu\u00e9 le pillas."},
  finalizador:{n:"El finalizador",i:"\uD83D\uDCA5",c:"De la casa",col:["#ff5fa8","#8d1049"],pide:["pelea"],
    d:"Si esa pelea acaba antes de las tarjetas, tu resultado de la noche se multiplica por 1,5."},
  doble:{n:"Doble o nada",i:"\uD83C\uDFB2",c:"Riesgo",col:["#3ddc73","#136b33"],pide:["boleto"],
    d:"Uno de tus boletos cuenta el doble para la velada, gane o pierda."}};

function cartasVelada(evId){
  return (S.cartas||[]).filter(c=>c.evento_id===evId&&c.estado==="jugada");}
function miCarta(){
  return (S.cartas||[]).find(c=>c.mia&&c.estado==="mano")||null;}
function eventoDe(evId){ return S.eventos.find(e=>e.id===evId)||null; }
function nombrePorId(id){
  const j=S.jugadores.find(x=>x.id===id); return j?nombreDe(j):"alguien";}

/* Lo que se puede bloquear en una pelea: el ganador y los m\u00e9todos. */
function opcionesDe(ev,f){
  const o=[];
  if(Number(f.cuotaA)>1)o.push(["ganador","A"]);
  if(Number(f.cuotaX)>1)o.push(["ganador","X"]);
  if(Number(f.cuotaB)>1)o.push(["ganador","B"]);
  const mk=metodos(f,ev);
  if(mk)for(const k of Object.keys(mk))o.push(["metodo",k]);
  return o;}

/* ---------- duelos ---------- */
function resolDuelo(d){
  const h=findFight(d.pelea_id); if(!h)return "sin";
  const r=h.f.resultado; if(!r)return "pend";
  if(r.ganador==="NC")return "nulo";
  if(d.mercado==="ganador")return r.ganador===d.pick?"retador":"retado";
  const p=String(d.pick).split("-");
  if(r.ganador!==p[0])return "retado";
  if(!r.metodo)return "nulo";
  return r.metodo===p[1]?"retador":"retado";}

function duelosAceptados(){ return (S.duelos||[]).filter(d=>d.estado==="aceptado"); }

/* Lo que te han dado o quitado los duelos. Con mes o con velada, o todo. */
function saldoDuelos(jid,mes,evId){
  let t=0;
  for(const d of duelosAceptados()){
    if(d.retador_id!==jid&&d.retado_id!==jid)continue;
    const h=findFight(d.pelea_id); if(!h)continue;
    if(evId&&h.ev.id!==evId)continue;
    if(mes&&mesKey(h.ev.fecha)!==mes)continue;
    const r=resolDuelo(d); if(r!=="retador"&&r!=="retado")continue;
    const gane=(r==="retador")===(d.retador_id===jid);
    t+=gane?Number(d.importe)||0:-(Number(d.importe)||0);}
  return t;}

function misRetos(){
  return (S.duelos||[]).filter(d=>d.estado==="abierto"&&d.retado_id===S.uid&&
    (()=>{const h=findFight(d.pelea_id);return h&&!cerrada(h.ev,h.f);})());}

/* ---------- la chapa de la carta que tienes en mano ---------- */
/* ¿Ya le he dado la vuelta a esta carta? Esto lo manda el servidor, no el
   móvil: así el momento de descubrirla pasa UNA vez y punto, entres desde
   donde entres. Si el SQL nuevo todavía no está pasado, el campo no viene
   y damos la carta por vista, que es como funcionaba antes. */
function cartaVista(c){ return !c || c.vista !== false; }

function pintaMiCarta(){
  const c=miCarta(); if(!c)return "";
  const d=CARTAS[c.tipo]; if(!d)return "";
  const ev=eventoDe(c.evento_id);
  // Boca abajo hasta que la toques. Es su momento: no se le quita.
  if(!cartaVista(c))
    return '<button class="crt tapada" id="daleVuelta" data-cid="'+esc(c.id)+'">'+
      '<span class="oct8 dorso"><span class="marca"></span></span>'+
      '<span class="ct"><b>Carta nueva</b>'+
      '<span>T\u00f3cala para darle la vuelta'+(ev?' \u00b7 '+esc(ev.nombre):'')+'</span>'+
      '</span><span class="cf">\u21bb</span></button>';
  return '<button class="crt" id="verCarta" style="'+estiloCarta(c.tipo)+'">'+
    '<span class="oct8"><span class="ic">'+d.i+'</span></span>'+
    '<span class="ct"><b>'+esc(d.n)+'</b><span>T\u00f3cala para jugarla'+
    (ev?' \u00b7 '+esc(ev.nombre):'')+'</span></span>'+
    '<span class="cf">&rsaquo;</span></button>';}

/* La bandera sale del codigo de pais, sin imagenes: "ES" son las dos
   letras convertidas a los simbolos regionales que el movil dibuja como
   bandera. Si el codigo no vale, no se pinta nada y ya esta. */
function bandera(cod){
  const c=String(cod||"").trim().toUpperCase();
  if(!/^[A-Z]{2}$/.test(c))return "";
  return String.fromCodePoint(0x1F1E6+c.charCodeAt(0)-65,
                              0x1F1E6+c.charCodeAt(1)-65);}

/* El color propio de cada carta, para que se reconozca de un vistazo
   sin leer el nombre. */
function estiloCarta(tipo){
  const d=CARTAS[tipo]; if(!d||!d.col)return "";
  return "--c1:"+d.col[0]+";--c2:"+d.col[1];}

/* La baraja entera, en rejilla. Se usa en Cómo va para que se vea de
   golpe lo que hay, en vez de una lista de texto. */
function rejillaCartas(){
  return '<div class="baraja">'+Object.keys(CARTAS).map(k=>{
    const d=CARTAS[k];
    return '<button class="bcar" data-bc="'+k+'" style="'+estiloCarta(k)+'">'+
      '<span class="cuerpo"></span><span class="dentro">'+
      '<span class="bi">'+d.i+'</span><b>'+esc(d.n)+'</b>'+
      '<em>'+esc(d.c)+'</em></span></button>';}).join("")+'</div>';}

/* Tocas una carta de la rejilla y te cuenta qué hace. */
function hojaQueHace(tipo){
  const d=CARTAS[tipo]; if(!d)return;
  mini('<div class="ckTop" style="'+estiloCarta(tipo)+'"><span class="ckI">'+d.i+'</span>'+
    '<div><b>'+esc(d.n)+'</b><em>'+esc(d.c)+'</em></div></div>'+
    '<p class="ckD">'+esc(d.d)+'</p>'+
    '<button class="btn sec" data-x="0">Cerrar</button>');}

/* ---------- lo que hay bloqueado ahora mismo ---------- */
function pintaBloqueos(){
  const bs=(S.cartas||[]).filter(c=>c.tipo==="bloqueo"&&c.estado==="jugada"&&c.pelea_id);
  const vivos=bs.filter(c=>{const h=findFight(c.pelea_id);return h&&!cerrada(h.ev,h.f);});
  if(!vivos.length)return "";
  return '<div class="blq"><span class="bt">Bloqueado</span>'+vivos.map(c=>{
    const h=findFight(c.pelea_id);
    return '<div class="bl"><b>'+esc(etiqueta(h.f,c.mercado,c.pick))+'</b>'+
      '<span>'+esc(h.f.a.nombre+" vs "+h.f.b.nombre)+' \u00b7 lo reserv\u00f3 '+
      esc(nombrePorId(c.jugador_id))+'</span></div>';}).join("")+'</div>';}

/* ---------- los retos que tienes pendientes de contestar ---------- */
function pintaRetos(){
  const rs=misRetos(); if(!rs.length)return "";
  return rs.map(d=>{
    const h=findFight(d.pelea_id);
    return '<div class="reto"><div class="rt"><b>'+esc(nombrePorId(d.retador_id))+
      ' te reta</b><span>'+money(d.importe)+esc(S.liga.moneda)+' a que '+
      esc(h?etiqueta(h.f,d.mercado,d.pick):"...")+'</span></div>'+
      '<div class="rb"><button class="si" data-si="'+esc(d.id)+'">Acepto</button>'+
      '<button class="no" data-no="'+esc(d.id)+'">Paso</button></div></div>';}).join("");}

/* ---------- las cartas que se destaparon en la \u00faltima velada ---------- */
function pintaCartasVelada(ev){
  if(!ev)return "";
  const cs=cartasVelada(ev.id).filter(c=>c.tipo!=="bloqueo");
  if(!cs.length)return "";
  return '<div class="cvs"><div class="cvt">Cartas de '+esc(ev.nombre)+'</div>'+
    cs.map(c=>{const d=CARTAS[c.tipo];if(!d)return "";
      let q=esc(nombrePorId(c.jugador_id))+" jug\u00f3 "+esc(d.n);
      if(c.tipo==="prensa"&&c.objetivo_id)
        return '<div class="cv"><span class="cvi" style="'+estiloCarta(c.tipo)+'">'+d.i+
          '</span><div>'+q+' y le destap\u00f3 un boleto a '+
          esc(nombrePorId(c.objetivo_id))+'</div></div>';
      if(c.objetivo_id)q+=" contra "+esc(nombrePorId(c.objetivo_id));
      if(c.pelea_id){const h=findFight(c.pelea_id);
        if(h)q+=" en "+esc(h.f.a.nombre+" vs "+h.f.b.nombre);}
      return '<div class="cv"><span class="cvi" style="'+estiloCarta(c.tipo)+'">'+d.i+
        '</span><div>'+q+'</div></div>';}).join("")+'</div>';}

/* ---------- los duelos de la liga ---------- */
function pintaDuelos(){
  const ds=(S.duelos||[]).filter(d=>d.estado!=="rechazado");
  if(!ds.length)return "";
  ds.sort((a,b)=>new Date(b.creado)-new Date(a.creado));
  return '<div class="duls"><div class="cvt">Retos</div>'+ds.slice(0,8).map(d=>{
    const h=findFight(d.pelea_id);
    const r=resolDuelo(d);
    const mio=d.retador_id===S.uid||d.retado_id===S.uid;
    const gano=(r==="retador")===(d.retador_id===S.uid);
    let est,cls="";
    if(d.estado==="abierto")est=d.retado_id===S.uid?"te toca contestar":"esperando respuesta";
    else if(r==="pend")est="en juego";
    else if(r==="nulo")est="anulado, no paga nadie";
    else {const g=r==="retador"?d.retador_id:d.retado_id;
      est="gan\u00f3 "+nombrePorId(g); cls=mio?(gano?" gana":" pierde"):"";}
    return '<div class="dul'+cls+'"><div class="dt"><b>'+
      esc(nombrePorId(d.retador_id))+' vs '+esc(nombrePorId(d.retado_id))+'</b>'+
      '<span>'+money(d.importe)+esc(S.liga.moneda)+' \u00b7 '+
      esc(h?etiqueta(h.f,d.mercado,d.pick):"pelea borrada")+' \u00b7 '+esc(est)+'</span></div>'+
      (d.estado==="abierto"&&d.retado_id===S.uid
        ? '<div class="rb"><button class="si" data-si="'+esc(d.id)+'">Acepto</button>'+
          '<button class="no" data-no="'+esc(d.id)+'">Paso</button></div>' : "")+
      '</div>';}).join("")+'</div>';}

/* ---------- jugar la carta ---------- */
function selHTML(id,et,ops,vacio){
  if(!ops.length)return '<div class="fld"><label>'+esc(et)+'</label>'+
    '<div class="nt">'+esc(vacio||"No hay nada que elegir.")+'</div></div>';
  return '<div class="fld"><label>'+esc(et)+'</label><select id="'+id+'">'+
    ops.map(o=>'<option value="'+esc(o[0])+'">'+esc(o[1])+'</option>').join("")+
    '</select></div>';}

function opsPelea(ev,fid){
  const h=findFight(fid); if(!h)return [];
  return opcionesDe(ev,h.f).map(([m,p])=>[m+"|"+p,etiqueta(h.f,m,p)]);}

async function recargaCartas(){
  try{
    const [c,d]=await Promise.all([
      sb.rpc("cartas_de",{p_liga:S.ligaId}),
      sb.rpc("duelos_de",{p_liga:S.ligaId})]);
    if(!c.error)S.cartas=c.data||[];
    if(!d.error)S.duelos=d.data||[];
  }catch(e){}}

function hojaCarta(){
  const c=miCarta(); if(!c)return;
  const d=CARTAS[c.tipo]; if(!d)return;
  const ev=eventoDe(c.evento_id);
  const peleas=ev?vivas(ev).filter(f=>conMercado(f)&&!cerrada(ev,f)):[];
  const rivales=S.jugadores.filter(j=>j.id!==S.uid);
  const me=yo();
  const mios=(me?betsDe(me):[]).filter(b=>{const v=veladaDeBoleto(b);return ev&&v&&v.id===ev.id;});
  const opP=peleas.map(f=>[f.id,f.a.nombre+" vs "+f.b.nombre]);

  let h='<div class="ckTop" style="'+estiloCarta(c.tipo)+'"><span class="ckI">'+d.i+'</span>'+
        '<div><b>'+esc(d.n)+'</b><em>'+esc(d.c)+'</em></div></div>'+
        '<p class="ckD">'+esc(d.d)+'</p>';
  // Al rival se le elige tocándole la cara, no en un desplegable: es a una
  // persona a quien se la vas a jugar, no una opción de un formulario.
  if(d.pide.includes("rival"))
    h+= rivales.length
      ? '<div class="fld"><label>Contra qui\u00e9n</label>'+
        '<div class="caras" id="ckCaras">'+rivales.map((j,i)=>
          '<button type="button" class="cara'+(i===0?" el":"")+'" data-r="'+esc(j.id)+'">'+
          '<span class="av" style="background:'+col(j.id)+'">'+esc(ini(nombreDe(j)))+'</span>'+
          '<span class="nm">'+esc(nombreDe(j))+'</span></button>').join("")+
        '</div><input type="hidden" id="ckRival" value="'+esc(rivales[0].id)+'"></div>'
      : '<div class="fld"><label>Contra qui\u00e9n</label>'+
        '<div class="vacio">Est\u00e1s solo en la liga: invita a alguien primero.</div></div>';
  // La pelea se elige en una lista de verdad, con las dos esquinas y sus
  // banderas, no en un desplegable donde pone "A vs B" y a ver quién es quién.
  if(d.pide.includes("pelea")||d.pide.includes("jugada"))
    h+= peleas.length
      ? '<div class="fld"><label>En qu\u00e9 pelea</label><div class="lsp" id="ckPeleas">'+
        peleas.map((f,i)=>{
          const bA=bandera(f.a.pais),bB=bandera(f.b.pais);
          return '<button type="button" class="pel'+(i===0?" el":"")+'" data-p="'+esc(f.id)+'">'+
            '<span class="lado">'+(bA?'<i class="bnd">'+bA+'</i>':'')+
              '<b>'+esc(f.a.nombre)+'</b></span>'+
            '<span class="ve">vs</span>'+
            '<span class="lado d"><b>'+esc(f.b.nombre)+'</b>'+
              (bB?'<i class="bnd">'+bB+'</i>':'')+'</span></button>';}).join("")+
        '</div><input type="hidden" id="ckPelea" value="'+esc(peleas[0].id)+'"></div>'
      : '<div class="fld"><label>En qu\u00e9 pelea</label>'+
        '<div class="vacio">No queda ninguna pelea abierta.</div></div>';
  if(d.pide.includes("jugada"))
    h+='<div id="ckOpsBox"></div>';
  if(d.pide.includes("boleto"))
    h+=selHTML("ckBol","Qu\u00e9 boleto",mios.map(b=>[b.id,
        (b.sel.length>1?"Combinada de "+b.sel.length:(b.sel[0]?b.sel[0].etq:"boleto"))+
        " \u00b7 "+money(b.importe)+S.liga.moneda]),
        "No tienes boletos en esta velada todav\u00eda.");
  const pv=Number(S.liga.precioCarta)||75;
  h+='<div class="lbMsg" id="ckMsg"></div>'+
     '<button class="btn" id="ckVa">Jugar la carta</button>'+
     '<button class="btn sec" data-x="0" style="margin-top:8px">Ahora no</button>'+
     // Si la carta no te sirve, la sueltas por dinero. Vender es definitivo,
     // asi que hay que tocar dos veces: no se vende una carta sin querer.
     '<button class="vnd" id="ckVnd" data-paso="0">Venderla por '+
     money(pv)+S.liga.moneda+'</button>';
  mini(h);
  // elegir cara
  const caras=document.querySelectorAll("#ckCaras .cara");
  caras.forEach(b=>b.onclick=()=>{
    caras.forEach(x=>x.classList.remove("el"));
    b.classList.add("el");
    const hid=$("#ckRival"); if(hid)hid.value=b.dataset.r;});

  const pintaOps=()=>{
    const box=document.getElementById("ckOpsBox"),ps=document.getElementById("ckPelea");
    if(!box||!ps)return;
    box.innerHTML=selHTML("ckOp","Qu\u00e9 jugada reservas",opsPelea(ev,ps.value));};
  // elegir pelea tocándola
  const pels=document.querySelectorAll("#ckPeleas .pel");
  pels.forEach(b=>b.onclick=()=>{
    pels.forEach(x=>x.classList.remove("el"));
    b.classList.add("el");
    const hid=$("#ckPelea"); if(hid)hid.value=b.dataset.p;
    if(d.pide.includes("jugada"))pintaOps();});
  if(d.pide.includes("jugada"))pintaOps();

  // vender
  const vb=document.getElementById("ckVnd");
  if(vb)vb.onclick=async()=>{
    if(vb.dataset.paso==="0"){
      vb.dataset.paso="1";
      vb.classList.add("avisa");
      vb.textContent="Vender es definitivo \u00b7 toca otra vez";
      return;}
    const msg=document.getElementById("ckMsg");
    vb.disabled=true; if(bt)bt.disabled=true; msg.textContent="Vendiendo\u2026";
    const {data,error}=await sb.rpc("vende_carta",{p_carta:c.id});
    if(error){ msg.textContent=error.message||"No se ha podido vender.";
      vb.disabled=false; if(bt)bt.disabled=false;
      vb.dataset.paso="0"; vb.classList.remove("avisa");
      vb.textContent="Venderla por "+money(pv)+S.liga.moneda; return; }
    await cargar();
    celebra("\uD83D\uDCB0","Carta vendida",
      "Te has embolsado "+money(Number(data)||pv)+S.liga.moneda+
      ". En la siguiente velada te tocar\u00e1 otra.");};

  const bt=document.getElementById("ckVa");
  bt.onclick=async()=>{
    const msg=document.getElementById("ckMsg");
    const v=id=>{const e=document.getElementById(id);return e?e.value:null;};
    const args={p_carta:c.id,p_objetivo:null,p_pelea:null,p_mercado:null,p_pick:null,p_apuesta:null};
    if(d.pide.includes("rival")){ args.p_objetivo=v("ckRival");
      if(!args.p_objetivo)return msg.textContent="Elige a un rival."; }
    if(d.pide.includes("pelea")||d.pide.includes("jugada")){ args.p_pelea=v("ckPelea");
      if(!args.p_pelea)return msg.textContent="Elige una pelea."; }
    if(d.pide.includes("jugada")){ const o=v("ckOp");
      if(!o)return msg.textContent="Elige qu\u00e9 jugada reservas.";
      const p=o.split("|"); args.p_mercado=p[0]; args.p_pick=p[1]; }
    if(d.pide.includes("boleto")){ args.p_apuesta=v("ckBol");
      if(!args.p_apuesta)return msg.textContent="Elige uno de tus boletos."; }
    bt.disabled=true; msg.textContent="Jugando\u2026";
    // En el careo eliges al rival; que boleto le toca lo sortea el servidor.
    const {error}= c.tipo==="prensa"
      ? await sb.rpc("juega_careo",{p_carta:c.id,p_rival:args.p_objetivo})
      : await sb.rpc("jugar_carta",args);
    bt.disabled=false;
    if(error)return msg.textContent=error.message||"No se pudo jugar.";
    await recargaCartas();
    if(c.tipo==="prensa"){
      const ya=(S.cartas||[]).find(x=>x.id===c.id);
      const de=ya&&ya.objetivo_id?nombrePorId(ya.objetivo_id):"un rival";
      celebra(d.i,"Le has visto el boleto a "+de,
        "Est\u00e1 destapado para toda la liga, en el Muro. Y \u00e9l no se entera.");
    }else{
      celebra(d.i, d.n+" jugada",
        c.tipo==="bloqueo" ? "Ya est\u00e1 publicado para toda la liga: nadie puede repetir esa jugada." :
        c.tipo==="chivato"  ? "Mira la pelea: ya ves lo que ha puesto cada uno." :
                              "Nadie lo sabe todav\u00eda. Se destapa cuando empiece la velada.");}
    renderAll();};}

/* El premio: en vez de cerrar la hoja y soltar un aviso seco, la propia
   hoja se transforma en la celebración. */
function celebra(icono,titulo,texto){
  const sh=document.querySelector(".sheet.on:not(.yendo)");
  const dentro=sh&&sh.querySelector(".pn-in");
  if(!dentro)return alertBox(titulo+". "+texto);
  dentro.innerHTML='<div class="grab"></div>'+
    '<div class="fiesta"><div class="anillo"><span class="fi">'+icono+'</span></div>'+
    '<b>'+esc(titulo)+'</b><p>'+esc(texto)+'</p></div>'+
    '<button class="btn" data-x="1" style="margin-top:18px">Listo</button>';
  const cierra=()=>cierraConGracia(sh,()=>sh.remove());
  const b=dentro.querySelector("[data-x]"); if(b)b.onclick=cierra;
  const bd=sh.querySelector(".bd"); if(bd)bd.onclick=cierra;}

/* ---------- retar a alguien ---------- */
function hojaRetar(){
  const abiertas=[];
  for(const ev of S.eventos){
    if(evEstado(ev)==="fin")continue;
    for(const f of vivas(ev)) if(conMercado(f)&&!cerrada(ev,f))
      abiertas.push([f.id,f.a.nombre+" vs "+f.b.nombre]);}
  const rivales=S.jugadores.filter(j=>j.id!==S.uid);
  if(!abiertas.length)return alertBox("No hay ninguna pelea abierta para retar.");
  if(!rivales.length)return alertBox("Est\u00e1s solo en la liga: invita a alguien primero.");
  mini('<div style="font-size:14px;margin-bottom:12px"><b>Retar a un amigo</b><br>'+
    '<span style="color:var(--tx2);font-size:12.5px">Si acierta, se lleva tu dinero. '+
    'Si falla, se lo llevas t\u00fa. Tiene que aceptarlo antes de que cierre la pelea.</span></div>'+
    selHTML("rtRival","A qui\u00e9n retas",rivales.map(j=>[j.id,nombreDe(j)]))+
    selHTML("rtPelea","En qu\u00e9 pelea",abiertas)+
    '<div id="rtOpsBox"></div>'+
    '<div class="fld"><label>Cu\u00e1nto</label>'+
    '<input id="rtImp" type="number" inputmode="decimal" min="1" step="1" value="50"></div>'+
    '<div class="lbMsg" id="rtMsg"></div>'+
    '<button class="btn" id="rtVa">Lanzar el reto</button>'+
    '<button class="btn sec" data-x="0" style="margin-top:8px">Dejarlo</button>');
  const pintaOps=()=>{
    const box=document.getElementById("rtOpsBox"),ps=document.getElementById("rtPelea");
    if(!box||!ps)return;
    const h=findFight(ps.value);
    box.innerHTML=selHTML("rtOp","Qu\u00e9 dices t\u00fa",h?opsPelea(h.ev,ps.value):[]);};
  const ps=document.getElementById("rtPelea"); if(ps){pintaOps();ps.onchange=pintaOps;}
  const bt=document.getElementById("rtVa");
  bt.onclick=async()=>{
    const msg=document.getElementById("rtMsg"),v=id=>{const e=document.getElementById(id);return e?e.value:null;};
    const o=String(v("rtOp")||"").split("|");
    if(o.length<2)return msg.textContent="Elige qu\u00e9 dices t\u00fa.";
    const imp=Number(v("rtImp"));
    if(!(imp>0))return msg.textContent="Pon una cantidad.";
    bt.disabled=true; msg.textContent="Lanzando\u2026";
    const {error}=await sb.rpc("retar",{p_liga:S.ligaId,p_pelea:v("rtPelea"),
      p_retado:v("rtRival"),p_mercado:o[0],p_pick:o[1],p_importe:imp});
    bt.disabled=false;
    if(error)return msg.textContent=error.message||"No se pudo lanzar el reto.";
    await recargaCartas();
    celebra("\u2694\ufe0f","Reto lanzado",
      "Ahora le toca a \u00e9l: o lo acepta, o pasa. Si no contesta antes de que "+
      "cierre el mercado, se cae solo.");
    renderAll();};}

async function respondeReto(id,acepta){
  const {error}=await sb.rpc("responder_duelo",{p_duelo:id,p_acepta:acepta});
  if(error)return alertBox(error.message||"No se pudo responder.");
  await recargaCartas();
  alertBox(acepta?"Reto aceptado. A ver qu\u00e9 pasa.":"Reto rechazado.");
  renderAll();}

/* ---------- la caja de ideas y fallos ---------- */
function hojaSugerir(){
  mini('<div style="font-size:14px;margin-bottom:10px"><b>Cu\u00e9ntanos una idea o una duda</b><br>'+
    '<span style="color:var(--tx2);font-size:12.5px">Si algo no va o se te ocurre algo, escr\u00edbelo aqu\u00ed.</span></div>'+
    '<div class="fld"><textarea id="sgTx" rows="5" placeholder="Lo que sea\u2026"></textarea></div>'+
    '<div class="lbMsg" id="sgMsg"></div>'+
    '<button class="btn" id="sgVa">Enviar</button>'+
    '<button class="btn sec" data-x="0" style="margin-top:8px">Cerrar</button>');
  const bt=document.getElementById("sgVa");
  bt.onclick=async()=>{
    const tx=document.getElementById("sgTx"),msg=document.getElementById("sgMsg");
    const t=String(tx.value||"").trim();
    if(t.length<3)return msg.textContent="Escribe un poco m\u00e1s.";
    bt.disabled=true; msg.textContent="Enviando\u2026";
    const {error}=await sb.rpc("sugerir",{p_texto:t,p_liga:S.ligaId,p_version:CACHE_VER});
    bt.disabled=false;
    if(error)return msg.textContent=error.message||"No se pudo enviar.";
    celebra("\ud83d\udce8","Enviado",
      "Gracias. Lo leo todo, aunque no conteste una por una.");};}
const CACHE_VER="v65";

/* ===================== LOS AVISOS AL MÓVIL =====================
   Para que te salte el aviso de que empieza la velada y aún no has
   apostado, de que te han retado o de quién se llevó el cinturón.
   En el iPhone solo funcionan si la app está añadida a la pantalla de
   inicio: es cosa de Apple, no nuestra, y por eso se avisa antes.      */
const VAPID_PUB = "BFVuvFWned4WCzSOcKxDHokVKxu8hxWXhDohOSpvHDdEYNIr_rDTALa9T6SDqUxQ6bmhH4Jvuvwb5UhfWEEVqCg";

function b64aBytes(s){
  const r=(s+"=".repeat((4-s.length%4)%4)).replace(/-/g,"+").replace(/_/g,"/");
  const b=atob(r),u=new Uint8Array(b.length);
  for(let i=0;i<b.length;i++)u[i]=b.charCodeAt(i);
  return u;}
function bytesAb64(buf){
  const u=new Uint8Array(buf); let s="";
  for(let i=0;i<u.length;i++)s+=String.fromCharCode(u[i]);
  return btoa(s).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");}

const hayPush = () => !!(window.Notification && window.PushManager && navigator.serviceWorker);
const esIOS   = () => /iphone|ipad|ipod/i.test(navigator.userAgent||"");
const enPantallaInicio = () =>
  window.matchMedia("(display-mode: standalone)").matches || navigator.standalone===true;

/* Lo que hay que enseñar en el botón ahora mismo. */
async function estadoAvisos(){
  if(!hayPush())return {estado:"no-va", txt:"Este navegador no manda avisos"};
  if(esIOS()&&!enPantallaInicio())
    return {estado:"inicio", txt:"Añade la app a la pantalla de inicio para recibir avisos"};
  if(Notification.permission==="denied")
    return {estado:"bloqueado", txt:"Has bloqueado los avisos en los ajustes del navegador"};
  try{
    // Si el service worker no arranca (modo incógnito, navegador raro), no
    // nos quedamos esperando para siempre: a los 3 segundos seguimos.
    const reg=await Promise.race([navigator.serviceWorker.ready,
      new Promise(r=>setTimeout(()=>r(null),3000))]);
    if(!reg)return {estado:"no-va", txt:"Este navegador no manda avisos"};
    const sub=await reg.pushManager.getSubscription();
    if(sub)return {estado:"on", txt:"Avisos activados en este móvil", sub};
  }catch(e){}
  return {estado:"off", txt:"Avísame en este móvil"};}

async function activaAvisos(){
  const per=await Notification.requestPermission();
  if(per!=="granted")return alertBox("No nos has dado permiso para avisarte.");
  const reg=await navigator.serviceWorker.ready;
  let sub=await reg.pushManager.getSubscription();
  if(!sub)sub=await reg.pushManager.subscribe({userVisibleOnly:true,
    applicationServerKey:b64aBytes(VAPID_PUB)});
  const k=sub.toJSON().keys||{};
  const {error}=await sb.rpc("apunta_movil",{p_endpoint:sub.endpoint,
    p_p256dh:k.p256dh,p_auth:k.auth,p_agente:(navigator.userAgent||"").slice(0,120)});
  if(error)return alertBox(error.message);
  await pintaAvisos();
  alertBox("Listo. Te avisamos cuando haga falta.");}

async function apagaAvisos(){
  try{
    const reg=await navigator.serviceWorker.ready;
    const sub=await reg.pushManager.getSubscription();
    if(sub){ await sb.rpc("quita_movil",{p_endpoint:sub.endpoint}); await sub.unsubscribe(); }
  }catch(e){}
  await pintaAvisos();}

async function pintaAvisos(){
  const caja=$("#avCaja"); if(!caja)return;
  const e=await estadoAvisos();
  const puede=e.estado==="off"||e.estado==="on";
  caja.innerHTML='<div class="avT">'+esc(e.txt)+'</div>'+
    (puede?'<button class="btn '+(e.estado==="on"?"sec":"")+'" id="avBt">'+
      (e.estado==="on"?"Dejar de avisarme":"Activar los avisos")+'</button>':'')+
    (e.estado==="inicio"?'<div class="avN">Compartir → Añadir a pantalla de inicio. '+
      'Luego abres la app desde ahí y vuelves aquí.</div>':'')+
    '<div class="avN">Te avisamos de tres cosas: que empieza una velada y aún no has '+
    'apostado, que alguien te ha retado, y quién se llevó el cinturón de la noche. '+
    'Nada más.</div>';
  const b=$("#avBt");
  if(b)b.onclick=()=>{ b.disabled=true;
    (e.estado==="on"?apagaAvisos():activaAvisos()).catch(x=>alertBox(String(x&&x.message||x)))
      .finally(()=>{b.disabled=false;}); };}

/* ===================== EL TUTORIAL DE LA PRIMERA VEZ =====================
   Se enseña encima de la pantalla de verdad, no en una pantalla de mentira:
   así lo que ve es exactamente lo que se va a encontrar luego. Una vez visto,
   no vuelve a salir (se guarda en el móvil, por liga).                      */
const TUT_CLAVE = l => "lcTut:" + l;
function tutVisto(){ try{ return !!localStorage.getItem(TUT_CLAVE(S.ligaId)); }catch(e){ return true; } }
function marcaTut(){ try{ localStorage.setItem(TUT_CLAVE(S.ligaId),"1"); }catch(e){} }

/* Cada paso: a qué apunta, qué pestaña hay que abrir y qué le cuenta. */
function pasosTut(){
  const p=[
    {t:"liga", q:null,        ti:"Bienvenido a "+(S.liga.nombre||"la liga"),
     d:"Dinero de mentira, picarse de verdad. Te enseño esto en diez segundos."},
    {t:"peleas",q:"#hdTira",  ti:"Esto es lo que tienes",
     d:"Empiezas con "+money(S.liga.bancoInicial)+S.liga.moneda+". No es dinero real: es tu marcador."},
    {t:"peleas",q:".ob",      ti:"Así se apuesta",
     d:"Tocas la cuota que quieras, pones cuánto y listo. Si tocas varias, se te hace una combinada."},
    {t:"peleas",q:".crt",     ti:"Tu carta de la velada",
     d:"Cada velada te toca una. O la juegas antes de que empiece la primera pelea, o se pierde."},
    {t:"liga",  q:".cint",    ti:"El cinturón",
     d:"Cada velada se lo lleva quien más dinero gane esa noche. Dos seguidas y es una defensa."},
    {t:"liga",  q:'[data-t="liga"]', ti:"Y aquí se ve todo",
     d:"La clasificación, las cartas que ha jugado cada uno y los retos. Ya está, a apostar."}];
  return p;}

let _tutI=0,_tutP=[];
function arrancaTut(){
  if(tutVisto()||!S.ligaId)return;
  _tutP=pasosTut(); if(_tutP.length<2){marcaTut();return;}
  _tutI=0; pintaTut();}

/* Si un paso apunta a algo que esta liga todavía no tiene (no hay cartas,
   no hay cinturón aún), nos lo saltamos en vez de enseñar un hueco vacío. */
function tutSalta(){ _tutI++; if(_tutI>=_tutP.length)cierraTut(); else pintaTut(); }

function cierraTut(){
  marcaTut();
  const o=$("#tutCapa"); if(o)o.remove();
  document.body.classList.remove("tutOn");}

function pintaTut(){
  const p=_tutP[_tutI]; if(!p)return cierraTut();
  if(p.t&&S.tab!==p.t){ S.tab=p.t; renderAll(); }
  // esperamos a que la pestaña esté pintada para medir el hueco
  setTimeout(()=>{
    let o=$("#tutCapa");
    if(!o){ o=document.createElement("div"); o.id="tutCapa"; o.className="tutCapa";
      document.body.appendChild(o); document.body.classList.add("tutOn"); }
    const el=p.q?document.querySelector(p.q):null;
    if(p.q&&!el)return tutSalta();
    let hueco="";
    if(el){ el.scrollIntoView({block:"center",behavior:"instant"});
      const r=el.getBoundingClientRect(),m=6;
      hueco='<div class="tutHue" style="top:'+(r.top-m)+'px;left:'+(r.left-m)+'px;width:'+
            (r.width+m*2)+'px;height:'+(r.height+m*2)+'px"></div>';}
    const ult=_tutI===_tutP.length-1;
    o.innerHTML=hueco+
      '<div class="tutCaja">'+
      '<b>'+esc(p.ti)+'</b><p>'+esc(p.d)+'</p>'+
      '<div class="tutBt"><button class="btn" id="tutSig">'+(ult?"Entendido":"Siguiente")+'</button>'+
      (ult?"":'<button class="btn sec" id="tutFin">Me lo salto</button>')+'</div></div>';
    const sig=$("#tutSig"); if(sig)sig.onclick=()=>{ _tutI++; if(_tutI>=_tutP.length)cierraTut(); else pintaTut(); };
    const fin=$("#tutFin"); if(fin)fin.onclick=cierraTut;
  },60);}

/* ===================== EL CINTURÓN, LAS VICTORIAS Y LAS RACHAS =====================
   Todo esto se saca de lo que la app ya tiene cargado. No hay tablas nuevas
   ni nada guardado: si mañana se corrige un resultado, se recalcula solo y
   el cinturón cambia de dueño sin que nadie toque nada.                        */

let _cv={};                      // cuentas por velada, para no recalcular
function olvidaVeladas(){ _cv={}; }

/* A qué velada pertenece un boleto: la del evento cuya pelea cierra la
   última. Una combinada que mezcla dos veladas se decide en la segunda. */
function veladaDeBoleto(b){
  let ev=null,t=-1;
  for(const s of (b.sel||[])){
    const h=findFight(s.fid); if(!h)continue;
    const d=new Date(cierreDe(h.ev,h.f)).getTime();
    if(isFinite(d)&&d>t){t=d;ev=h.ev;}}
  return ev;}

/* Las veladas ya terminadas, de la más vieja a la más nueva. */
function veladasFin(){
  return S.eventos.filter(e=>evEstado(e)==="fin")
    .slice().sort((a,b)=>new Date(a.fecha)-new Date(b.fecha));}

/* Lo que ganó o perdió cada uno en una velada. Las anuladas (devoluciones)
   ni suman ni restan, igual que en el resto de la app. */
function cuentaVelada(ev){
  if(_cv[ev.id])return _cv[ev.id];
  const cs=cartasVelada(ev.id);
  const guardia=new Set(cs.filter(c=>c.tipo==="guardia").map(c=>c.jugador_id));
  const dobles=new Set(cs.filter(c=>c.tipo==="doble"&&c.apuesta_id).map(c=>c.apuesta_id));
  const out={};
  for(const j of S.jugadores)
    out[j.id]={j,benef:0,boletos:0,acertados:0,mejor:0,pend:false,
               cortado:false,finaliza:false,doble:false};
  for(const j of S.jugadores){
    const o=out[j.id];
    for(const b of betsDe(j)){
      const v=veladaDeBoleto(b); if(!v||v.id!==ev.id)continue;
      const r=resolBet(b),i=Number(b.importe)||0;
      if(r.estado==="pendiente"){o.pend=true;continue;}
      if(r.estado==="anulada")continue;
      o.boletos++;
      let d=r.retorno-i;
      if(dobles.has(b.id)){d*=2;o.doble=true;}   // doble o nada
      o.benef+=d;
      if(r.estado==="ganada"){ o.acertados++;
        const c=i>0?r.retorno/i:0; if(c>o.mejor)o.mejor=c; }}
    // los duelos de esa noche tambien son dinero de esa noche
    const du=saldoDuelos(j.id,null,ev.id);
    if(du){ o.benef+=du; if(!o.boletos)o.boletos=1; }}
  // y ahora lo que hacen las cartas. Como son multiplicaciones, da igual
  // el orden en que se jueguen: siempre sale el mismo numero.
  for(const c of cs){
    if(c.tipo==="finalizador"&&c.pelea_id){
      const h=findFight(c.pelea_id),o=out[c.jugador_id],r=h&&h.f.resultado;
      if(o&&r&&r.ganador!=="NC"&&r.metodo&&r.metodo!=="DEC"){ o.benef*=1.5; o.finaliza=true; }}
    if(c.tipo==="corte"&&c.objetivo_id){
      const o=out[c.objetivo_id];
      if(o&&!guardia.has(c.objetivo_id)){ o.benef/=2; o.cortado=true; }}}
  _cv[ev.id]=out; return out;}

/* Quien gana la velada es quien más dinero hizo esa noche. Hay que haber
   jugado algo: el que no apuesta no gana por quedarse quieto. Empate, al
   que lleva más tiempo en la liga. */
function ganadorVelada(ev){
  const c=cuentaVelada(ev); let mej=null;
  for(const k in c){ const o=c[k];
    if(!o.boletos)continue;
    if(!mej||o.benef>mej.benef||
       (o.benef===mej.benef&&new Date(o.j.alta)<new Date(mej.j.alta))) mej=o;}
  if(!mej)return null;
  // El atraco: si alguien aposto por el ganador, le quita el cinturon.
  // La guardia del ganador lo impide.
  const cs=cartasVelada(ev.id);
  const guardia=new Set(cs.filter(x=>x.tipo==="guardia").map(x=>x.jugador_id));
  const rob=cs.find(x=>x.tipo==="atraco"&&x.objetivo_id===mej.j.id&&
                       !guardia.has(mej.j.id)&&c[x.jugador_id]);
  if(rob)return Object.assign({},c[rob.jugador_id],{robado:mej.j});
  return mej;}

/* El cinturón lo tiene quien ganó la última velada. Las defensas son las
   veladas seguidas que lleva sin que se lo quiten. */
function cinturon(){
  const vs=veladasFin(),victorias={},hist=[];
  for(const ev of vs){
    const g=ganadorVelada(ev); hist.push({ev,g});
    if(g)victorias[g.j.id]=(victorias[g.j.id]||0)+1;}
  let campeon=null,seguidas=0;
  for(let i=hist.length-1;i>=0;i--){
    const g=hist[i].g; if(!g)continue;
    if(!campeon){campeon=g.j;seguidas=1;continue;}
    if(g.j.id===campeon.id)seguidas++; else break;}
  return {campeon,defensas:Math.max(0,seguidas-1),victorias,hist};}

/* Veladas seguidas acabando en positivo, contando hacia atrás. */
function rachaDe(jid){
  const vs=veladasFin(); let n=0;
  for(let i=vs.length-1;i>=0;i--){
    const o=cuentaVelada(vs[i])[jid];
    if(!o||!o.boletos||o.benef<=0)break;
    n++;}
  return n;}

/* El palo de la noche: la cuota más alta que entró en esa velada. */
function paloDeLaNoche(ev){
  const c=cuentaVelada(ev); let mej=null;
  for(const k in c){ const o=c[k];
    if(o.mejor>1&&(!mej||o.mejor>mej.mejor))mej=o;}
  return mej;}

/* Tus números, para la ficha. */
function fichaDe(j){
  let boletos=0,acert=0,mejor=0;
  for(const b of betsDe(j)){
    const r=resolBet(b);
    if(r.estado==="pendiente"||r.estado==="anulada")continue;
    boletos++;
    if(r.estado==="ganada"){ acert++;
      const i=Number(b.importe)||0,c=i>0?r.retorno/i:0;
      if(c>mejor)mejor=c;}}
  const ci=cinturon();
  return {boletos,acert,pct:boletos?Math.round(acert*100/boletos):0,mejor,
          victorias:ci.victorias[j.id]||0,racha:rachaDe(j.id),
          campeon:!!(ci.campeon&&ci.campeon.id===j.id)};}

/* Peleas de la próxima velada en las que todavía no has puesto nada. */
/* Esto NO es para darte la tabarra con las peleas que te faltan: nadie
   apuesta a las diez de un cartel. Solo salta si no has puesto NADA y la
   velada está encima. Si ya has apostado algo, calladito. */
function meFaltan(){
  const me=yo(); if(!me)return null;
  const prox=S.eventos.filter(e=>evEstado(e)!=="fin")
    .sort((a,b)=>new Date(a.fecha)-new Date(b.fecha))[0];
  if(!prox)return null;
  const dias=(new Date(prox.fecha).getTime()-Date.now())/864e5;
  if(dias>3)return null;                       // todavía queda mucho
  const suyas=new Set(vivas(prox).map(f=>f.id));
  for(const b of betsDe(me))
    for(const x of (b.sel||[])) if(suyas.has(x.fid)) return null;   // ya ha apostado
  const n=vivas(prox).filter(f=>conMercado(f)&&!cerrada(prox,f)).length;
  return n>0?{ev:prox,n,dias}:null;}

const SVG_CINT='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" '+
  'stroke-linecap="round" stroke-linejoin="round"><path d="M2 9h20v6H2z"/>'+
  '<rect x="8.5" y="6.5" width="7" height="11" rx="1.6"/><circle cx="12" cy="12" r="2"/></svg>';

/* La chapa del campeón, con el palo de la última velada debajo. */
function pintaCinturon(){
  const c=cinturon(); if(!c.campeon)return "";
  const mio=c.campeon.id===S.uid;
  const d=c.defensas;
  const sub=d===0?"Campeón · sin defensas todavía"
      :"Campeón · "+d+(d===1?" defensa":" defensas");
  let h='<div class="cint'+(mio?" mio":"")+'"><div class="ci">'+SVG_CINT+'</div>'+
    '<div class="ct"><b>'+esc(nombreDe(c.campeon))+(mio?" · tú":"")+'</b>'+
    '<span>'+esc(sub)+'</span></div></div>';
  const vs=veladasFin(), ult=vs[vs.length-1];
  if(ult){ const p=paloDeLaNoche(ult);
    if(p)h+='<div class="palo"><span>Palo de la noche</span><b>'+
      esc(nombreDe(p.j))+'</b><em class="num">'+n2(p.mejor).replace(".",",")+'</em></div>';}
  return h;}

/* Los huecos que faltan para que la liga tenga gracia. */
function pintaHuecos(){
  const n=S.jugadores.length, faltan=Math.max(0,5-n);
  if(!faltan)return "";
  let h='<div class="tbl huecos">';
  for(let i=0;i<Math.min(faltan,3);i++)
    h+='<div class="rw hueco"><div class="pos">'+(n+i+1)+'</div>'+
       '<div class="av"></div><div class="who"><div class="n">Jugador '+(n+i+1)+'</div>'+
       '<div class="s">Esto se anima a partir de cinco</div></div>'+
       '<button class="mas" data-inv="1" aria-label="Invitar">+</button></div>';
  return h+'</div>';}

/* La ficha de uno: se abre tocando "Tus números". */
function hojaFicha(j){
  const f=fichaDe(j);
  mini('<div style="text-align:center;margin-bottom:14px">'+
    '<div class="av" style="width:54px;height:54px;font-size:19px;margin:0 auto 9px;background:'+col(j.id)+'">'+
    esc(ini(nombreDe(j)))+'</div><b style="font-size:17px">'+esc(nombreDe(j))+'</b>'+
    (f.campeon?'<div style="font-size:11.5px;color:var(--acc);margin-top:3px">Campeón en activo</div>':'')+
    '</div>'+
    '<div class="nums">'+
      '<div><b class="num">'+f.boletos+'</b><span>boletos</span></div>'+
      '<div><b class="num">'+f.pct+'%</b><span>acertados</span></div>'+
      '<div><b class="num">'+(f.mejor>1?n2(f.mejor).replace(".",","):"—")+'</b><span>mejor cuota</span></div>'+
      '<div><b class="num">'+f.victorias+'</b><span>veladas ganadas</span></div>'+
      '<div><b class="num">'+(f.racha||"—")+'</b><span>racha</span></div>'+
    '</div><button class="btn sec" data-x="0" style="margin-top:14px">Cerrar</button>');}

/* El renglón de debajo del nombre en la clasificación. */
function subFila(x){
  const ci=cinturon(), v=ci.victorias[x.j.id]||0, r=rachaDe(x.j.id);
  let t=x.s.nG+"G \u00b7 "+x.s.nL+"P";
  if(x.s.nP)t+=" \u00b7 "+x.s.nP+" en juego";
  if(v)t+=" \u00b7 "+v+(v===1?" velada":" veladas");
  if(r>1)t+=" \u00b7 racha "+r;
  return t;}

function renderLiga(){
  const seg=$("#segLiga"),fils=[["mes","Mes"],["gen","General"],["muro","Muro"]];
  seg.innerHTML=fils.map(f=>'<button data-f="'+f[0]+'" aria-pressed="'+(S.ligaFil===f[0])+'">'+f[1]+'</button>').join("");
  seg.querySelectorAll("button").forEach(b=>b.onclick=()=>{S.ligaFil=b.dataset.f;renderLiga()});
  const box=$("#contLiga");
  // Si hay velada en marcha, eso manda: va lo primero.
  olvidaVeladas();
  let h=pintaDirecto()+pintaCinturon();
  if(S.ligaFil==="mes"){
    const ms=mesesActivos();
    h+='<div class="lg-h"><h2>Clasificación</h2><select id="selMes" style="padding:7px 10px;border-radius:9px;background:var(--card);border:1px solid var(--line)">'+
       ms.map(m=>'<option value="'+m+'"'+(m===S.mesVista?" selected":"")+'>'+esc(mesNom(m))+'</option>').join("")+'</select></div>';
    const r=ranking(S.mesVista);
    h+=r.length?'<div class="tbl">'+r.map((x,i)=>fila(x,i,x.s.saldo,x.s.benef,subFila(x))).join("")+'</div>'
      :'<div class="empty"><div class="big">'+ICOV.ranking+'</div>Todavía no hay nadie.</div>';
    h+=pintaHuecos();
    const vs=veladasFin();
    h+=pintaCartasVelada(vs[vs.length-1]);
    h+=pintaDuelos();
    h+='<div class="dosb"><button class="btn sec" id="misNums">Tus números</button>'+
       '<button class="btn sec" id="btRetar">Retar a alguien</button></div>';
    h+='<button class="btn sec" id="btSug" style="margin-top:10px">Cu\u00e9ntanos una idea o un fallo</button>';
    h+='<div class="note">'+(S.liga.reinicioMensual===false
      ? 'Esta liga no se reinicia: el saldo es de toda la temporada, desde los <b>'+
        money(S.liga.bancoInicial)+S.liga.moneda+'</b> del principio.'
      : 'Cada mes todos volvéis a <b>'+money(S.liga.bancoInicial)+S.liga.moneda+
        '</b>. El acumulado histórico se guarda en <b>General</b>.')+'</div>';
  }else if(S.ligaFil==="gen"){
    h+='<div class="lg-h"><h2>General histórica</h2></div>';
    const g=general();
    h+=g.length?'<div class="tbl">'+g.map((x,i)=>fila(x,i,null,x.s.benef,
        x.meses+(x.meses===1?" mes ganado":" meses ganados"),x.meses)).join("")+'</div>'
      :'<div class="empty"><div class="big">'+ICOV.historia+'</div>Sin histórico todavía.</div>';
    h+='<div class="note">Orden: <b>meses ganados</b> y, a igualdad, <b>beneficio total</b> de toda la liga.</div>';
  }else{
    h+='<div class="lg-h"><h2>Qué apuesta cada uno</h2></div>';
    const feed=[];
    for(const j of S.jugadores) for(const b of betsDe(j)) feed.push({j,b});
    feed.sort((a,b)=>new Date(b.b.ts)-new Date(a.b.ts));
    const vis=feed.slice(0,40);
    h+='<div class="note">Los boletos de los demás salen a la luz <b>cuando cierra el mercado</b> de todas sus peleas. Hasta entonces nadie puede copiarte.</div>';
    const ocul=[];
    for(const j of S.jugadores){
      if(j.id===S.uid)continue;
      const r=S.resumen[j.id];
      if(r&&Number(r.n_pendientes)>0)ocul.push({j,n:Number(r.n_pendientes),imp:Number(r.importe_pendiente)});}
    if(ocul.length)h+='<div class="tbl" style="margin-bottom:12px">'+ocul.map(o=>
      '<div class="rw"><div class="pos">'+ICOV.candado+'</div><div class="av" style="background:'+col(o.j.id)+'">'+esc(ini(nombreDe(o.j)))+'</div>'+
      '<div class="who"><div class="n">'+esc(nombreDe(o.j))+'</div><div class="s">'+o.n+(o.n===1?" boleto tapado":" boletos tapados")+'</div></div>'+
      '<div class="amt"><div class="a num">'+money(o.imp)+S.liga.moneda+'</div><div class="d fl">en juego</div></div></div>').join("")+'</div>';
    if(!vis.length)h+='<div class="empty" style="padding:26px"><div class="big">'+ICOV.candado+'</div>Todo tapado hasta que cierren los mercados.</div>';
    for(const x of vis){const r=resolBet(x.b),mio=x.j.id===S.uid;
      h+=tarjetaApuesta(x.b,r,esc(nombreDe(x.j))+" · "+(x.b.sel.length>1?"combinada de "+x.b.sel.length:"simple")+" · "+esc(fCorta(x.b.ts))+
        ((mio&&!destapada(x.b))?' · <span style="color:var(--amb)">solo lo ves tú</span>':""),"muro");}}
  box.innerHTML=h;
  cableaBoletos(box,renderLiga);
  box.querySelectorAll("[data-inv]").forEach(b=>b.onclick=hojaInvitar);
  const mn=$("#misNums"); if(mn)mn.onclick=()=>{const me=yo(); if(me)hojaFicha(me);};
  const br=$("#btRetar"); if(br)br.onclick=hojaRetar;
  const bs=$("#btSug");   if(bs)bs.onclick=hojaSugerir;
  box.querySelectorAll("[data-si]").forEach(b=>b.onclick=()=>respondeReto(b.dataset.si,true));
  box.querySelectorAll("[data-no]").forEach(b=>b.onclick=()=>respondeReto(b.dataset.no,false));
  const sm=$("#selMes");if(sm)sm.onchange=()=>{S.mesVista=sm.value;renderLiga();renderHeader();};}

/* ---------- admin ---------- */
function renderAdmin(){
  const box=$("#contAdmin");
  if(!S.esAdmin){box.innerHTML='<div class="empty"><div class="big">'+ICOV.candado+'</div><div>Las veladas y los resultados los lleva quien organiza la aplicación, para que sean iguales en todas las ligas.</div>'+
    '<div style="font-size:12px;margin-top:6px">Las cuotas y los resultados solo los puede tocar él.</div></div>';return;}
  const evs=S.eventos.slice().sort((a,b)=>new Date(b.fecha)-new Date(a.fecha));
  let h='<div class="box"><h3>Nuevo evento</h3><div class="hint">Una velada: UFC, WOW, una cartelera de boxeo…</div>'+
    '<div class="fld"><label>Nombre</label><input id="aEvN" placeholder="UFC 336"></div>'+
    '<div class="g2"><div class="fld"><label>Promotora</label><input id="aEvP" placeholder="UFC"></div>'+
    '<div class="fld"><label>Disciplina</label><select id="aEvD"><option value="mma">MMA</option><option value="boxeo">Boxeo</option><option value="kickboxing">Kickboxing</option></select></div></div>'+
    '<div class="g2"><div class="fld"><label>Fecha y hora (cierre)</label><input id="aEvF" type="datetime-local"></div>'+
    '<div class="fld"><label>Lugar</label><input id="aEvL" placeholder="Madrid Arena"></div></div>'+
    '<button class="btn" id="aEvGo">Crear evento</button><div class="ok hide" id="aEvOk">Evento creado.</div></div>';

  if(evs.length){
    h+='<div class="box"><h3>Añadir pelea</h3><div class="hint">Mete solo el ganador: los métodos se calculan solos. Puedes dejar las cuotas vacías y ponerlas luego.</div>'+
      '<div class="fld"><label>Evento</label><select id="aFtE">'+evs.map(e=>'<option value="'+esc(e.id)+'">'+esc(e.nombre)+'</option>').join("")+'</select></div>'+
      '<div class="g2"><div class="fld"><label>Luchador A</label><input id="aFtA"></div><div class="fld"><label>Ranking A</label><input id="aFtAR" placeholder="#8"></div></div>'+
      '<div class="g2"><div class="fld"><label>Luchador B</label><input id="aFtB"></div><div class="fld"><label>Ranking B</label><input id="aFtBR" placeholder="Campeón"><label>País A</label><input id="aFtAP" placeholder="BR" maxlength="2"><label>País B</label><input id="aFtBP" placeholder="ES" maxlength="2"></div></div>'+
      '<div class="fld"><label>Categoría</label><input id="aFtC" placeholder="Peso ligero"></div>'+
      '<div class="g3"><div class="fld"><label>Cuota A</label><input id="aFtCA" type="number" step="0.01" inputmode="decimal"></div>'+
      '<div class="fld"><label>Cuota B</label><input id="aFtCB" type="number" step="0.01" inputmode="decimal"></div>'+
      '<div class="fld"><label>Empate</label><input id="aFtCX" type="number" step="0.01" inputmode="decimal"></div></div>'+
      '<div class="g2"><div class="fld"><label>¿Título?</label><select id="aFtT"><option value="">No</option><option value="1">Sí</option></select></div>'+
      '<div class="fld"><label>Origen cuota</label><select id="aFtS"><option value="casa">Casa de apuestas</option><option value="estimada">Estimada</option></select></div></div>'+
      '<button class="btn" id="aFtGo">Añadir pelea</button><div class="ok hide" id="aFtOk">Pelea añadida.</div></div>';

    for(const ev of evs){
      const peleas=ev.peleas||[];
      h+='<div class="box"><h3>'+esc(ev.nombre)+'</h3><div class="hint">'+esc(fFecha(ev.fecha))+' · '+peleas.length+' pelea'+(peleas.length===1?"":"s")+'</div>';
      for(const f of peleas){
        const done=!!f.resultado;
        h+='<div class="adm-ft"><span class="nm">'+esc(f.a.nombre)+' vs '+esc(f.b.nombre)+
          (done?'<div style="font-size:11px;color:var(--grn)">'+esc(f.resultado.ganador==="A"?f.a.nombre:f.resultado.ganador==="B"?f.b.nombre:"Empate")+
                (f.resultado.metodo?" · "+esc(MLBL[f.resultado.metodo]||""):"")+'</div>'
               :'<div style="font-size:11px;color:'+(conMercado(f)?'var(--tx3)">'+n2(f.cuotaA)+' / '+n2(f.cuotaB):'var(--amb)">sin cuota')+
                (f.cierre?' · cierra '+esc(fCorta(f.cierre)):'')+'</div>')+
          '</span><button class="mini" data-cu="'+esc(f.id)+'">Cuotas</button>'+
          '<button class="mini" data-rs="'+esc(f.id)+'">'+(done?"Cambiar":"Resolver")+'</button>'+
          '<button class="mini" data-dl="'+esc(f.id)+'" style="color:var(--red)">✕</button></div>';}
      if(!peleas.length)h+='<div class="hint" style="margin:0">Sin peleas aún.</div>';
      h+='<button class="btn dgr" data-de="'+esc(ev.id)+'" style="margin-top:12px">Borrar evento</button></div>';}}

  h+='<div class="box"><h3>Ajustes de la liga</h3><div class="hint">Cambiar el banco afecta a todas las clasificaciones.</div>'+
    '<div class="fld"><label>Nombre de la liga</label><input id="aLgN" value="'+esc(S.liga.nombre)+'"></div>'+
    '<div class="g3"><div class="fld"><label>Banco mensual</label><input id="aLgB" type="number" step="10" value="'+esc(S.liga.bancoInicial)+'"></div>'+
    '<div class="fld"><label>Apuesta máx.</label><input id="aLgM" type="number" step="10" value="'+esc(S.liga.apuestaMax)+'"></div>'+
    '<div class="fld"><label>Moneda</label><input id="aLgC" value="'+esc(S.liga.moneda)+'" maxlength="3"></div></div>'+
    '<div class="fld"><label>Tope por jornada (% del patrimonio)</label><input id="aLgJ" type="number" step="5" min="0" max="100" value="'+esc(S.liga.topeJornadaPct)+'"></div>'+
    '<div class="hint" style="margin:-4px 0 12px">Una jornada va de lunes a domingo. 0 = sin tope.</div>'+
    '<button class="btn sec" id="aLgGo">Guardar ajustes</button><div class="ok hide" id="aLgOk">Guardado.</div></div>';
  box.innerHTML=h;wireAdmin();}

function wireAdmin(){
  const g=id=>{const e=$(id);return e?String(e.value||"").trim():""};
  const ok=id=>{const e=$(id);if(e){e.classList.remove("hide");setTimeout(()=>e.classList.add("hide"),2200);}};
  const ev=$("#aEvGo"); if(ev)ev.onclick=async()=>{
    const nm=g("#aEvN");if(!nm)return alertBox("Ponle nombre al evento.");
    const f=g("#aEvF");if(!f)return alertBox("Falta la fecha y hora de cierre.");
    const {error}=await sb.from("eventos").insert({nombre:nm,promotora:g("#aEvP")||"—",
      disciplina:g("#aEvD")||"mma",fecha:new Date(f).toISOString(),lugar:g("#aEvL")});
    if(error)return alertBox(error.message);
    ["#aEvN","#aEvP","#aEvL"].forEach(s=>{if($(s))$(s).value=""});ok("#aEvOk");await cargar();};
  const ft=$("#aFtGo"); if(ft)ft.onclick=async()=>{
    const eid=g("#aFtE"),na=g("#aFtA"),nb=g("#aFtB"),ca=parseFloat(g("#aFtCA")),cb=parseFloat(g("#aFtCB")),cx=parseFloat(g("#aFtCX"));
    if(!eid||!na||!nb)return alertBox("Hacen falta los nombres de los dos luchadores.");
    if((ca&&!(ca>1))||(cb&&!(cb>1)))return alertBox("Las cuotas tienen que ser mayores que 1.");
    if((ca>1)!==(cb>1))return alertBox("Pon las dos cuotas o ninguna.");
    const row={evento_id:eid,a_nombre:na,a_record:g("#aFtAR"),b_nombre:nb,b_record:g("#aFtBR"),
      a_pais:(g("#aFtAP")||"").toUpperCase()||null,b_pais:(g("#aFtBP")||"").toUpperCase()||null,
      categoria:g("#aFtC"),cuota_a:ca>1?ca:null,cuota_b:cb>1?cb:null,titulo:!!g("#aFtT"),
      fuente:g("#aFtS")==="estimada"?"estimada":"casa"};
    if(cx>1)row.cuota_x=cx;
    const {error}=await sb.from("peleas").insert(row);
    if(error)return alertBox(error.message);
    ["#aFtA","#aFtAR","#aFtB","#aFtBR","#aFtCA","#aFtCB","#aFtCX"].forEach(s=>{if($(s))$(s).value=""});
    ok("#aFtOk");await cargar();};
  document.querySelectorAll("[data-cu]").forEach(b=>b.onclick=()=>editarCuotas(b.dataset.cu));
  document.querySelectorAll("[data-rs]").forEach(b=>b.onclick=()=>resolver(b.dataset.rs));
  document.querySelectorAll("[data-dl]").forEach(b=>b.onclick=async()=>{
    if(!(await confirmar2("¿Borrar esta pelea? Las apuestas que la incluyan se quedan sin ella.")))return;
    const {error}=await sb.from("peleas").delete().eq("id",b.dataset.dl);
    if(error)return alertBox(error.message);await cargar();});
  document.querySelectorAll("[data-de]").forEach(b=>b.onclick=async()=>{
    if(!(await confirmar2("¿Borrar el evento entero y todas sus peleas?")))return;
    const {error}=await sb.from("eventos").delete().eq("id",b.dataset.de);
    if(error)return alertBox(error.message);await cargar();});
  const lg=$("#aLgGo"); if(lg)lg.onclick=async()=>{
    const {error}=await sb.from("ligas").update({nombre:g("#aLgN")||"Liga Combate",
      banco_inicial:parseFloat(g("#aLgB"))||1000,apuesta_max:parseFloat(g("#aLgM"))||0,
      moneda:g("#aLgC")||"€",tope_jornada_pct:Math.max(0,Math.min(100,parseFloat(g("#aLgJ"))||0))})
      .eq("id",S.ligaId);
    if(error)return alertBox(error.message);
    ok("#aLgOk");await cargarLigas();await cargar();};}

function editarCuotas(fid){
  const hit=findFight(fid); if(!hit)return;
  const f=hit.f, box=f.cierre?new Date(f.cierre):null;
  const local=d=>{ if(!d||isNaN(d))return "";
    const p=n=>String(n).padStart(2,"0");
    return d.getFullYear()+"-"+p(d.getMonth()+1)+"-"+p(d.getDate())+"T"+p(d.getHours())+":"+p(d.getMinutes()); };
  const d=document.createElement("div");d.className="sheet on";
  d.innerHTML='<div class="bd"></div><div class="pn"><div class="pn-in"><div class="grab"></div>'+
    '<h2 style="font-size:19px;margin-bottom:4px">Cuotas y cierre</h2>'+
    '<div style="font-size:12px;color:var(--tx3);margin-bottom:14px">'+esc(f.a.nombre)+' vs '+esc(f.b.nombre)+'</div>'+
    '<div class="g3"><div class="fld"><label>'+esc(f.a.nombre.split(" ").slice(-1)[0])+'</label>'+
      '<input id="cuA" type="number" step="0.01" inputmode="decimal" value="'+(f.cuotaA>1?n2(f.cuotaA):"")+'"></div>'+
    '<div class="fld"><label>'+esc(f.b.nombre.split(" ").slice(-1)[0])+'</label>'+
      '<input id="cuB" type="number" step="0.01" inputmode="decimal" value="'+(f.cuotaB>1?n2(f.cuotaB):"")+'"></div>'+
    '<div class="fld"><label>Empate</label><input id="cuX" type="number" step="0.01" inputmode="decimal" value="'+(f.cuotaX>1?n2(f.cuotaX):"")+'"></div></div>'+
    '<div class="fld"><label>Cierra esta pelea</label><input id="cuC" type="datetime-local" value="'+local(box)+'"></div>'+
    '<div class="hint" style="margin:-4px 0 12px">Si lo dejas vacío, cierra con el resto de la velada.</div>'+
    '<button class="btn" data-go="1">Guardar</button>'+
    '<button class="btn sec" data-vaciar="1" style="margin-top:8px">Quitar las cuotas</button></div></div>';
  document.body.appendChild(d);
  d.querySelector(".bd").onclick=()=>d.remove();
  const guardar=async(vaciar)=>{
    const a=parseFloat(d.querySelector("#cuA").value), b=parseFloat(d.querySelector("#cuB").value);
    const x=parseFloat(d.querySelector("#cuX").value), c=d.querySelector("#cuC").value;
    if(!vaciar){
      if(!(a>1)||!(b>1))return alertBox("Las dos cuotas tienen que ser mayores que 1.");
    }
    const row=vaciar?{cuota_a:null,cuota_b:null,cuota_x:null}
                    :{cuota_a:a,cuota_b:b,cuota_x:x>1?x:null};
    row.cierre = c ? new Date(c).toISOString() : null;
    const {error}=await sb.from("peleas").update(row).eq("id",fid);
    if(error)return alertBox(error.message);
    d.remove(); await cargar();};
  d.querySelector("[data-go]").onclick=()=>guardar(false);
  d.querySelector("[data-vaciar]").onclick=()=>guardar(true);}

function resolver(fid){
  const hit=findFight(fid);if(!hit)return;
  const f=hit.f,tres=Number(f.cuotaX)>1;
  const d=document.createElement("div");d.className="sheet on";
  d.innerHTML='<div class="bd"></div><div class="pn"><div class="pn-in"><div class="grab"></div>'+
    '<h2 style="font-size:19px;margin-bottom:4px">Resolver pelea</h2>'+
    '<div style="font-size:12px;color:var(--tx3);margin-bottom:14px">'+esc(f.a.nombre)+' vs '+esc(f.b.nombre)+'</div>'+
    '<div class="fld"><label>Ganador</label><select id="rG"><option value="A">'+esc(f.a.nombre)+'</option><option value="B">'+esc(f.b.nombre)+'</option>'+
    (tres?'<option value="X">Empate</option>':'')+'<option value="NC">Sin resultado (anular)</option></select></div>'+
    '<div class="fld"><label>Método</label><select id="rM"><option value="KO">KO/TKO</option><option value="SUB">Sumisión</option><option value="DEC">Decisión</option></select></div>'+
    '<div class="fld"><label>Detalle (opcional)</label><input id="rD" placeholder="R2 3:41"></div>'+
    '<button class="btn" data-go="1">Guardar resultado</button></div></div>';
  document.body.appendChild(d);
  d.querySelector(".bd").onclick=()=>d.remove();
  d.querySelector("[data-go]").onclick=async()=>{
    const gn=d.querySelector("#rG").value,mt=d.querySelector("#rM").value,dt=d.querySelector("#rD").value;
    const row=(gn==="NC")?{res_ganador:"NC",res_metodo:null,res_detalle:""}
            :(gn==="X") ?{res_ganador:"X",res_metodo:null,res_detalle:dt}
                        :{res_ganador:gn,res_metodo:mt,res_detalle:dt};
    const {error}=await sb.from("peleas").update(row).eq("id",fid);
    if(error)return alertBox(error.message);
    d.remove();await cargar();};}

/* ---------- ayuda ---------- */
function renderAyuda(){
  $("#contAyuda").innerHTML=
   '<div class="hp"><h3>Cómo va esto</h3>'+
   '<p>Casa de apuestas <b>ficticia</b>, solo peleas. No se mueve dinero real: lo único que se juega es el orgullo.</p>'+
   '<ul><li>Cada mes empiezas con <b>'+money(S.liga.bancoInicial)+S.liga.moneda+'</b>.</li>'+
   '<li>Apuestas <b>simples</b> o <b>combinadas</b> (se multiplican las cuotas y tienen que acertar todas).</li>'+
   '<li>Mercados: <b>ganador</b> y <b>ganador + método</b>. En boxeo también <b>empate</b>.</li>'+
   '<li><b>Jornada:</b> de lunes a domingo. En cada una solo puedes gastar el <b>'+pctJornada()+'% de tu patrimonio</b>; si vas ganando, tu tope sube.</li>'+
   '<li>Cada boleto cuenta en la jornada de <b>sus peleas</b>, no del día que lo haces.</li>'+
   '<li>Puedes <b>editar o borrar</b> un boleto mientras el mercado siga abierto.</li>'+
   '<li>Los mercados se cierran solos cuando empieza el evento.</li></ul></div>'+
   '<div class="hp"><h3>La liga</h3><ul>'+
   '<li><b>Mes:</b> ranking por saldo del mes. Al cambiar de mes, todos a cero.</li>'+
   '<li><b>General:</b> meses ganados y, a igualdad, beneficio total.</li>'+
   '<li><b>Muro:</b> los boletos de cada uno. Los de los demás no se ven hasta que cierra el mercado.</li></ul></div>'+
   '<div class="hp"><h3>El cinturón</h3><ul>'+
   '<li>Cada velada el cinturón se lo lleva <b>quien más dinero gane esa noche</b>.</li>'+
   '<li>Si lo ganas dos veladas seguidas, la segunda cuenta como <b>defensa</b>.</li>'+
   '<li>En la clasificación sigue mandando el dinero: el cinturón es la gloria, no el banco.</li>'+
   '<li><b>Palo de la noche:</b> la cuota más alta que acertó alguien esa velada.</li>'+
   '<li><b>Racha:</b> veladas seguidas acabando en verde.</li></ul></div>'+
   '<div class="hp"><h3>Las cartas</h3>'+
   '<p>Cada velada te toca <b>una carta al azar</b>. O la juegas antes de que empiece, o se pierde. '+
   'Las cartas <b>no tocan tu dinero</b>: solo cuentan para el cinturón de esa noche. '+
   'Toca una para ver qué hace.</p><ul>'+
   '</ul>'+rejillaCartas()+'<p>Se destapan todas cuando arranca la velada. El <b>bloqueo</b> es la excepción: '+
   'se publica al momento, para que nadie apueste eso sin saberlo.</p></div>'+
   '<div class="hp"><h3>Los duelos</h3><ul>'+
   '<li>Retas a alguien por una jugada y una cantidad. Si acepta, el que acierte <b>se lleva ese dinero del otro</b>.</li>'+
   '<li>Un reto sin contestar antes de que cierre el mercado se cae solo.</li>'+
   '<li>Si la pelea se anula, no paga nadie.</li>'+
   '<li>Esto sí mueve dinero de verdad, y cuenta para la clasificación.</li></ul></div>'+
   '<div class="hp"><h3>El médico</h3>'+
   '<p>Si una pelea <b>se cae del cartel</b> (lesión, peso, lo que sea), esa parte no cuenta: '+
   'en una combinada el boleto sigue vivo con el resto, y si era simple '+
   '<b>te devolvemos lo que pusiste</b>. Ninguna caída te deja a cero.</p></div>'+
   '<div class="hp"><h3>Avisos</h3><div id="avCaja" class="avCaja"><div class="avT">Comprobando…</div></div></div>'+
   '<div class="hp"><h3>Tu perfil</h3>'+
   // El código es lo que se comparte: tiene que estar a mano y grande.
   '<div class="lgCod"><div class="et">Código de '+esc(S.liga.nombre||"la liga")+'</div>'+
   '<div class="cd" id="apCod">'+esc(S.liga.codigo||"—")+'</div>'+
   '<div class="bs"><button class="btn sec" id="apCopiar">Copiar</button>'+
   '<button class="btn sec" id="apCompartir">Compartir</button></div>'+
   '<div class="nt">Quien tenga este código entra en tu liga.</div></div>'+
   (S.mando?'<button class="btn sec" id="apPuerta" style="margin-bottom:10px">'+
     (S.liga.abierta?"Cerrar la liga (que no entre nadie más)":"Abrir la liga")+'</button>':'')+
   (S.ligas.length>1?'<button class="btn sec" id="apCambiar" style="margin-bottom:10px">Cambiar de liga</button>':'')+
   '<button class="btn sec" id="apNueva" style="margin-bottom:14px">Crear o entrar en otra liga</button>'+
   '<div class="fld"><label>Tu apodo en esta liga</label><input id="apN" maxlength="24" placeholder="Tu nombre de guerra"></div>'+
   '<button class="btn sec" id="apGo">Guardar apodo</button><div class="ok hide" id="apOk">Guardado.</div>'+
   '<div style="font-size:12px;color:var(--tx3);margin-top:14px">Sesión: '+esc(S.email||"")+'</div>'+
   '<button class="btn sec" id="salir" style="margin-top:8px">Cerrar sesión</button></div>';
  pintaAvisos().catch(()=>{});
  document.querySelectorAll("[data-bc]").forEach(b=>b.onclick=()=>hojaQueHace(b.dataset.bc));
  const me=yo(),inp=$("#apN"); if(inp&&me&&me.apodo)inp.value=me.apodo;
  const b=$("#apGo"); if(b)b.onclick=async()=>{
    const v=String(inp.value||"").trim().slice(0,24);
    const {error}=await sb.from("miembros").update({apodo:v})
      .eq("liga_id",S.ligaId).eq("usuario_id",S.uid);
    if(error)return alertBox(error.message);
    const o=$("#apOk");o.classList.remove("hide");setTimeout(()=>o.classList.add("hide"),2000);
    await cargar();};
  const cop=$("#apCopiar"); if(cop)cop.onclick=async()=>{
    try{ await navigator.clipboard.writeText(S.liga.codigo||""); cop.textContent="Copiado"; }
    catch(e){ cop.textContent="Cópialo a mano"; }
    setTimeout(()=>{cop.textContent="Copiar"},1800);};

  const com=$("#apCompartir"); if(com)com.onclick=async()=>{
    const txt="Entra en mi liga de apuestas «"+(S.liga.nombre||"Liga Combate")+
      "». Código: "+(S.liga.codigo||"")+"\n"+location.href.split("#")[0];
    try{
      if(navigator.share) await navigator.share({title:"Liga Combate",text:txt});
      else { await navigator.clipboard.writeText(txt); com.textContent="Copiado"; }
    }catch(e){}
    setTimeout(()=>{com.textContent="Compartir"},1800);};

  // Cerrarla deja fuera a los nuevos; los de dentro siguen jugando.
  const pue=$("#apPuerta"); if(pue)pue.onclick=async()=>{
    pue.disabled=true;
    const {error}=await sb.from("ligas").update({abierta:!S.liga.abierta}).eq("id",S.ligaId);
    pue.disabled=false;
    if(error)return alertBox(error.message);
    await cargarLigas(); await cargar();};

  const cam=$("#apCambiar"); if(cam)cam.onclick=async()=>{await cargarLigas();irAlLobby()};
  const nue=$("#apNueva");   if(nue)nue.onclick=async()=>{await cargarLigas();irAlLobby()};

  const sal=$("#salir"); if(sal)sal.onclick=async()=>{await sb.auth.signOut();location.reload()};}

/* ---------- navegación ---------- */
const ICO={peleas:'<path d="M4 13V7a2 2 0 0 1 2-2h7a5 5 0 0 1 5 5v3"/><path d="M4 13h14a2 2 0 0 1 2 2v2a3 3 0 0 1-3 3H8a4 4 0 0 1-4-4z"/>',
 apuestas:'<path d="M4 7h16v4a2 2 0 0 0 0 4v3H4v-3a2 2 0 0 0 0-4z"/><path d="M12 8v8" stroke-dasharray="2 2"/>',
 liga:'<path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M12 14v4"/><path d="M8 21h8"/>',
 admin:'<circle cx="12" cy="12" r="3"/><path d="M12 3v3m0 12v3M3 12h3m12 0h3M5.6 5.6l2.1 2.1m8.6 8.6 2.1 2.1M18.4 5.6l-2.1 2.1M7.7 16.3l-2.1 2.1"/>',
 ayuda:'<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .9-1 1.7"/><path d="M12 17h.01"/>'};
function renderNav(){
  const tabs=[["peleas","Peleas"],["apuestas","Boletos"],["liga","Liga"]];
  if(S.esAdmin)tabs.push(["admin","Admin"]);
  tabs.push(["ayuda","Cómo va"]);
  const me=yo(),np=me?stats(me,null).nP:0;
  const dir=hayDirecto();
  $("#nav").innerHTML=tabs.map(t=>'<button data-t="'+t[0]+'" aria-pressed="'+(S.tab===t[0])+'"'+
    (t[0]==="liga"&&dir?' class="vivo"':'')+'><svg viewBox="0 0 24 24">'+ICO[t[0]]+'</svg>'+
    (t[0]==="apuestas"&&np?'<span class="bdg">'+np+'</span>':'')+'<span>'+t[1]+'</span></button>').join("");
  $("#nav").querySelectorAll("button").forEach(b=>b.onclick=()=>{S.tab=b.dataset.t;renderNav();renderTab();window.scrollTo(0,0)});}
function renderTab(){
  for(const v of ["Peleas","Apuestas","Liga","Admin","Ayuda"])$("#v"+v).classList.toggle("hide",S.tab!==v.toLowerCase());
  if(S.tab==="peleas")renderPeleas();
  else if(S.tab==="apuestas")renderApuestas();
  else if(S.tab==="liga")renderLiga();
  else if(S.tab==="admin")renderAdmin();
  else renderAyuda();}
function renderHeader(){
  const hl=$("#hdLiga");
  hl.textContent=S.liga.nombre||"Liga Combate";
  // El nombre lleva SIEMPRE a Mis ligas, tengas una liga o diez.
  const bt=document.getElementById("hdLigaBtn");
  if(bt&&!bt.dataset.lob){ bt.dataset.lob="1"; bt.onclick=()=>irAlLobby(); }
  // Invitar, al lado del nombre: es lo que se busca nada mas crear la liga.
  const tin=document.querySelector(".top-in");
  if(tin&&!document.getElementById("hdInv")){
    const b=document.createElement("button");
    b.id="hdInv"; b.className="hdInv"; b.type="button";
    b.setAttribute("aria-label","Invitar a esta liga");
    b.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '+
      'stroke-linecap="round" stroke-linejoin="round"><circle cx="9" cy="8" r="3.4"/>'+
      '<path d="M3.2 20a5.8 5.8 0 0 1 11.6 0"/><path d="M19 9v5M21.5 11.5h-5"/></svg>';
    b.onclick=hojaInvitar;
    tin.appendChild(b);}
  const t=document.getElementById("hdTira"); if(t)t.style.display="";
  const iv=document.getElementById("hdInv"); if(iv)iv.style.display="";
  const me=yo(), mk=mesKey(new Date());
  // El mes solo pinta algo si la liga reinicia: si no, el saldo es de toda
  // la temporada y poner "diciembre" despistaba.
  const mensual=S.liga.reinicioMensual!==false;
  $("#hdMes").textContent=(mensual?mesNom(mk)+" \u00B7 ":"")+"disponible";
  $("#hdSaldo").textContent=
    money(me?stats(me,mk).disp:(Number(S.liga.bancoInicial)||1000))+(S.liga.moneda||"\u20AC");}
function renderAll(){renderHeader();renderNav();renderTab();renderSlip();}


// El estilo del lobby va aquí para no tener que tocar también el index.html.
(function(){
  const st=document.createElement("style");
  st.textContent=`

  /* --- Mis ligas --- */
  .lbTop{display:flex;align-items:center;gap:8px;padding:14px 2px 8px}
  .lbTop b{flex:1;min-width:0;text-align:center;font-family:Anton,'Barlow Condensed',Inter,sans-serif;
    font-size:21px;text-transform:uppercase;letter-spacing:.5px;
    white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .lbAtr{width:34px;height:34px;flex:0 0 auto;border-radius:50%;padding:0;
    border:1px solid var(--line,#232A35);background:var(--card,#141920);
    color:var(--tx,#F0F3F7);font-size:23px;line-height:1;display:grid;place-items:center;cursor:pointer}
  .lbAtr.vacio{border:0;background:transparent;visibility:hidden}
  .lbWrap{max-width:460px;margin:0 auto;padding:0 2px 40px}
  .lbIntro{font-size:13.5px;color:var(--tx2,#8C97A7);line-height:1.5;margin:4px 0 16px}
  .lbIntro b{color:var(--tx,#F0F3F7)}
  .lbSec{display:flex;align-items:center;gap:10px;margin:12px 0 10px}
  .lbSec span{flex:1;font-size:10px;font-weight:800;letter-spacing:.14em;
    text-transform:uppercase;color:var(--tx3,#616D7E)}
  .lbNew{flex:0 0 auto;background:var(--acc,#2F74D4);color:#fff;border:0;border-radius:8px;
    padding:9px 16px;font-size:13.5px;font-weight:700;cursor:pointer}
  .lbBig{display:flex;align-items:center;gap:12px;width:100%;text-align:left;
    background:var(--card,#141920);border:1px solid var(--line,#232A35);
    border-left:3px solid var(--acc,#2F74D4);border-radius:12px;padding:16px 15px;
    margin-bottom:11px;color:inherit;font:inherit;cursor:pointer}
  .lbBig .tx{flex:1;min-width:0}
  .lbBig b{display:block;font-size:16px;line-height:1.3;margin-bottom:4px;font-weight:700}
  .lbBig b i{font-style:normal;color:var(--acc,#2F74D4)}
  .lbBig span{display:block;font-size:12.5px;color:var(--tx2,#8C97A7);line-height:1.45}
  .lbBig svg{width:34px;height:34px;flex:0 0 auto;fill:none;stroke:var(--line,#232A35);
    stroke-width:1.7;stroke-linecap:round;stroke-linejoin:round}
  .lbNada{text-align:center;padding:12px 10px 18px}
  .lbNada .big{max-width:84px;margin:0 auto 12px}
  .lbNada h2{font-size:20px;margin:0 0 7px}
  .lbNada p{font-size:13.5px;color:var(--tx2,#8C97A7);line-height:1.5;max-width:330px;margin:0 auto}
  .lbMsg{font-size:13px;color:var(--tx2,#8C97A7);text-align:center;margin-top:14px;min-height:18px}
  .lbSalir{margin-top:28px}
  .codIn{text-align:center;font-family:ui-monospace,Menlo,monospace;
    font-size:26px;letter-spacing:.2em;text-transform:uppercase}
  .hdInv{width:34px;height:34px;flex:0 0 auto;border-radius:50%;padding:0;
    border:1px solid var(--line,#232A35);background:var(--card,#141920);
    color:var(--tx2,#8C97A7);display:grid;place-items:center;cursor:pointer}
  .hdInv svg{width:18px;height:18px}
  .lgRow{display:flex;align-items:center;gap:11px;width:100%;text-align:left;
    background:var(--card,#141920);border:1px solid var(--line,#232A35);
    border-left:3px solid var(--acc,#2F74D4);padding:12px 13px;margin-bottom:8px;
    color:inherit;font:inherit;cursor:pointer;border-radius:10px}
  .lgRow .av{width:38px;height:38px;border-radius:11px;flex:0 0 auto;display:flex;
    align-items:center;justify-content:center;font-weight:800;font-size:14px;color:#07101f}
  .lgRow .tx{flex:1;min-width:0}
  .lgRow .tx b{display:block;font-size:15.5px}
  .lgRow .tx span{display:block;font-size:12px;color:var(--tx2,#8C97A7);margin-top:2px}
  .lgRow .cod{flex:0 0 auto;font-family:ui-monospace,Menlo,monospace;font-size:13px;
    letter-spacing:.14em;color:var(--acc,#2F74D4)}
  .lgCod{background:var(--card,#141920);border:1px solid var(--line,#232A35);
    border-radius:12px;padding:14px;margin-bottom:12px;text-align:center}
  .lgCod .et{font-size:9.5px;letter-spacing:.16em;text-transform:uppercase;color:var(--tx3,#616D7E)}
  .lgCod .cd{font-family:ui-monospace,Menlo,monospace;font-size:34px;font-weight:700;
    letter-spacing:.24em;color:var(--acc,#2F74D4);margin:8px 0 4px;word-break:break-all}
  .lgCod .bs{display:flex;gap:8px;margin-top:10px}
  .lgCod .bs .btn{margin:0}
  .lgCod .nt{font-size:11.5px;color:var(--tx3,#616D7E);margin-top:9px}
  .fld .nt{font-size:11.5px;color:var(--tx3,#616D7E);margin-top:5px}
  .ajChk{display:flex;gap:10px;align-items:flex-start;padding:11px 0;cursor:pointer}
  .ajChk input{margin-top:3px;width:19px;height:19px;flex:0 0 auto;accent-color:var(--acc,#2F74D4)}
  .ajChk span{flex:1;font-size:12.5px;color:var(--tx2,#8C97A7);line-height:1.45}
  .ajChk span b{display:block;font-size:14px;color:var(--tx,#F0F3F7);margin-bottom:2px}
  /* La velada en directo: la clasificación moviéndose combate a combate. */
  .enDir{background:var(--card,#141920);border:1px solid var(--line,#232A35);
    border-radius:13px;overflow:hidden;margin-bottom:14px}
  .enDir .cab{display:flex;align-items:center;gap:8px;padding:11px 13px;
    background:rgba(239,106,99,.1);border-bottom:1px solid var(--line,#232A35);
    font-size:10px;font-weight:800;letter-spacing:.14em;text-transform:uppercase;color:#ef6a63}
  .enDir .cab b{flex:1;min-width:0;font-size:12.5px;font-weight:700;letter-spacing:0;
    text-transform:none;color:var(--tx,#F0F3F7);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .enDir .cab .cnt{letter-spacing:.06em;color:var(--tx3,#616D7E)}
  .enDir .cab .pt{width:8px;height:8px;border-radius:50%;background:#ef6a63;flex:0 0 auto;
    animation:latePt 1.3s ease-in-out infinite}
  @keyframes latePt{0%,100%{opacity:1;transform:scale(1)}50%{opacity:.35;transform:scale(.7)}}
  .enDir .lst{padding:4px 0}
  .enDir .f{display:flex;align-items:center;gap:9px;padding:8px 13px;transition:background .5s}
  .enDir .f.yo{background:rgba(255,255,255,.04)}
  .enDir .f .p{width:18px;text-align:right;font-size:12px;color:var(--tx3,#616D7E);flex:0 0 auto}
  .enDir .f .mv{width:26px;font-size:11px;font-weight:800;color:var(--tx3,#616D7E);flex:0 0 auto}
  .enDir .f.sube .mv{color:#2ee05a} .enDir .f.baja .mv{color:#ef6a63}
  .enDir .f.sube{animation:flashUp 1.6s ease} .enDir .f.baja{animation:flashDn 1.6s ease}
  @keyframes flashUp{0%{background:rgba(46,224,90,.22)}100%{background:transparent}}
  @keyframes flashDn{0%{background:rgba(239,106,99,.2)}100%{background:transparent}}
  .enDir .f .n{flex:1;min-width:0;font-size:13.5px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
  .enDir .f .s{font-size:13px;font-variant-numeric:tabular-nums;flex:0 0 auto}
  .enDir .pie{padding:9px 13px;font-size:11.5px;color:var(--tx3,#616D7E);
    border-top:1px solid var(--line,#232A35)}
  /* el punto rojo en la pestaña Liga mientras hay velada */
  .nav button.vivo::after{content:"";position:absolute;top:6px;right:calc(50% - 15px);
    width:7px;height:7px;border-radius:50%;background:#ef6a63;animation:latePt 1.3s ease-in-out infinite}`;
  document.head.appendChild(st);
})();


/* Los ajustes de una liga, en un solo sitio: se usan al crearla y para
   cambiarlos después. Así no hay dos formularios que se desincronicen. */
function ajustesHTML(L){
  const v=(k,d)=>L&&L[k]!=null?L[k]:d;
  const si=(k,d)=>(L&&L[k]!=null?L[k]:d)?" checked":"";
  return ''+
  '<div class="fld"><label>Con cuánto se empieza</label>'+
  '<input id="ajB" type="number" min="1" step="50" value="'+v("banco_inicial",1000)+'"></div>'+

  '<div class="fld"><label>Tope por jornada</label>'+
  '<select id="ajT">'+
    [["0","Sin límite: puede jugárselo todo"],["25","El 25% del saldo"],
     ["33","El 33% del saldo"],["50","La mitad del saldo"],["75","El 75% del saldo"]]
    .map(o=>'<option value="'+o[0]+'"'+(String(v("tope_jornada_pct",0))===o[0]?" selected":"")+'>'+o[1]+'</option>').join("")+
  '</select><div class="nt">Cuánto puede apostar cada uno en una misma velada.</div></div>'+

  '<div class="fld"><label>Apuesta máxima por boleto</label>'+
  '<input id="ajM" type="number" min="0" step="10" value="'+v("apuesta_max",0)+'">'+
  '<div class="nt">0 = sin máximo.</div></div>'+

  '<div class="fld"><label>Cuota máxima</label>'+
  '<input id="ajQ" type="number" min="0" step="0.5" value="'+v("cuota_max",0)+'">'+
  '<div class="nt">0 = sin tope. Evita que alguien gane con una cuota disparatada.</div></div>'+

  '<label class="ajChk"><input type="checkbox" id="ajMes"'+si("reinicio_mensual",true)+'>'+
  '<span><b>Reiniciar cada mes</b>Todos vuelven al saldo inicial el día 1. Si lo quitas, el saldo dura toda la temporada.</span></label>'+

  '<label class="ajChk"><input type="checkbox" id="ajComb"'+si("combinadas",true)+'>'+
  '<span><b>Permitir combinadas</b>Si lo quitas, solo se puede apostar a una pelea por boleto.</span></label>'+

  '<label class="ajChk"><input type="checkbox" id="ajAb"'+si("apuestas_abiertas",false)+'>'+
  '<span><b>Boletos a la vista</b>Todos ven lo que ha apostado cada uno antes de que se resuelva. Da mucha chapa.</span></label>';}

function ajustesLeer(){
  const n=id=>parseFloat((document.getElementById(id)||{}).value)||0;
  const c=id=>!!((document.getElementById(id)||{}).checked);
  return { banco:Math.max(1,n("ajB")||1000), tope:n("ajT"), max:Math.max(0,n("ajM")),
           cuota:Math.max(0,n("ajQ")), mes:c("ajMes"), combi:c("ajComb"), abiertas:c("ajAb") };}



/* ---------- la cartelera, desde el archivo ----------
   Las veladas y las peleas son iguales para todo el mundo, así que no
   tiene sentido que doscientas mil personas se las pidan a la base de
   datos. Un robot deja datos/cartelera.json en el repositorio y GitHub
   lo sirve desde su red, que es gratis y está hecha para eso.
   Si el archivo no está o se ha quedado viejo, se pide a Supabase como
   siempre: nunca te quedas sin cartelera. */
const CARTELERA_URL  = "datos/cartelera.json";
const CARTELERA_VIEJA = 45*60*1000;    // 45 min sin actualizarse: no me fío

async function pideCartelera(){
  try{
    const r=await fetch(CARTELERA_URL+"?t="+Math.floor(Date.now()/60000),{cache:"no-store"});
    if(!r.ok)return null;
    const j=await r.json();
    if(!j||!Array.isArray(j.eventos))return null;
    const edad=Date.now()-new Date(j.generado).getTime();
    if(!(edad>=0)||edad>CARTELERA_VIEJA){
      console.warn("cartelera.json viejo ("+Math.round(edad/60000)+" min): voy a la base");
      return null;}
    return j.eventos;
  }catch(e){ return null; }}

/* ---------- la velada en directo ----------
   Mientras hay veladas en curso, la clasificación se mueve sola: cuando
   el admin mete un resultado, Supabase avisa a todos los móviles. Las
   apuestas simples se resuelven en esa pelea; las combinadas, al final. */

function veladasVivas(){ return S.eventos.filter(ev=>evEstado(ev)==="curso"); }
function hayDirecto(){ return veladasVivas().length>0; }

// Dónde estaba cada uno antes del último resultado, para pintar la flecha.
function fotoPuestos(){
  const f={}; ranking(S.liga.reinicioMensual===false?null:mesKey(new Date()))
    .forEach((x,i)=>{f[x.j.id]=i+1;});
  return f;}

function arranqueDirecto(){
  pararDirecto();
  if(!hayDirecto())return;
  S.posAnt=fotoPuestos();

  // 1) el aviso de Supabase: lo que hace que sea instantáneo
  try{
    S.canal=sb.channel("directo-"+S.ligaId)
      .on("postgres_changes",{event:"*",schema:"public",table:"peleas"},()=>pulso("resultado"))
      .on("postgres_changes",{event:"*",schema:"public",table:"apuestas",
          filter:"liga_id=eq."+S.ligaId},()=>pulso("apuesta"))
      .subscribe();
  }catch(e){ console.warn("sin tiempo real:",e); }

  // 2) y una consulta cada 25s por si el aviso no llega (red mala, pestaña
  //    dormida, o que la publicación no esté activada en el servidor)
  // Cada 60 s, y solo si estás mirando. El aviso de Supabase es el que
  // hace que se vea al instante; esto es la red de seguridad.
  S.reloj=setInterval(()=>{ if(!document.hidden)pulso("reloj"); },60000);}

function pararDirecto(){
  if(S.reloj){clearInterval(S.reloj);S.reloj=null;}
  if(S.canal){try{sb.removeChannel(S.canal);}catch(e){} S.canal=null;}}

let pulsando=false;
async function pulso(){
  if(pulsando||S.cargando)return; pulsando=true;
  const antes=fotoPuestos();
  try{ await refrescaResultados(); }catch(e){}
  S.posAnt=antes;
  pulsando=false;}

/* Durante la velada lo único que cambia son los resultados. Antes esto
   se traía TODAS las apuestas de la liga cada 25 segundos: con mil
   personas mirando eran 200 GB en una noche. Ahora pide solo las peleas
   de las veladas en curso y recalcula aquí. */
async function refrescaResultados(){
  const ids=veladasVivas().map(ev=>ev.id);
  if(!ids.length)return;
  const {data,error}=await sb.from("peleas")
    .select("id,evento_id,res_ganador,res_metodo,res_detalle,cuota_a,cuota_b,cuota_x,cierre")
    .in("evento_id",ids);
  if(error||!data)return;

  let cambio=false;
  for(const p of data){
    const h=findFight(p.id); if(!h)continue;
    const f=h.f;
    const nuevo=p.res_ganador?{ganador:p.res_ganador,metodo:p.res_metodo,detalle:p.res_detalle}:null;
    const antes=f.resultado?f.resultado.ganador:null;
    if(antes!==(nuevo?nuevo.ganador:null)){f.resultado=nuevo;cambio=true;}
    // las cuotas también se mueven hasta el cierre
    const ca=p.cuota_a==null?null:Number(p.cuota_a), cb=p.cuota_b==null?null:Number(p.cuota_b);
    if(f.cuotaA!==ca||f.cuotaB!==cb){f.cuotaA=ca;f.cuotaB=cb;
      f.cuotaX=p.cuota_x==null?null:Number(p.cuota_x);cambio=true;}
    if(p.cierre&&f.cierre!==p.cierre){f.cierre=p.cierre;cambio=true;}
  }
  // y lo que los demás tienen en juego, que es una consulta pequeña
  try{
    const {data:res}=await sb.rpc("resumen_liga",{p_liga:S.ligaId});
    const m={}; for(const r of (res||[]))m[r.jugador_id]=r;
    S.resumen=m;
  }catch(e){}
  if(cambio||true)renderAll();}

// La tira de en directo: lo que acaba de pasar y cómo ha movido a cada uno.
function pintaDirecto(){
  // ojo: 'vivas' ya es una función de arriba (las peleas no anuladas de
  // una velada). Llamar igual a la lista la habría pisado.
  const enCurso=veladasVivas();
  if(!enCurso.length)return "";
  const ev=enCurso[0];
  const ps=vivas(ev)||[];
  const hechas=ps.filter(f=>f.resultado).length;
  const mes=S.liga.reinicioMensual===false?null:mesKey(new Date());
  const tabla=ranking(mes);

  return '<div class="enDir">'+
    '<div class="cab"><span class="pt"></span>EN DIRECTO'+
    '<b>'+esc(ev.nombre)+'</b>'+
    '<span class="cnt">'+hechas+' de '+ps.length+'</span></div>'+
    '<div class="lst">'+tabla.slice(0,8).map((x,i)=>{
      const pos=i+1, ant=S.posAnt?S.posAnt[x.j.id]:null;
      const d=(ant==null)?0:(ant-pos);
      return '<div class="f'+(d>0?" sube":d<0?" baja":"")+(x.j.id===S.uid?" yo":"")+'">'+
        '<span class="p">'+pos+'</span>'+
        '<span class="mv">'+(d>0?"▲"+d:d<0?"▼"+(-d):"·")+'</span>'+
        '<span class="n">'+esc(nombreDe(x.j))+(x.j.id===S.uid?" · tú":"")+'</span>'+
        '<span class="s">'+money(x.s.saldo)+S.liga.moneda+'</span></div>';}).join("")+
    '</div>'+
    '<div class="pie">Las simples se resuelven pelea a pelea. Las combinadas, al final.</div>'+
  '</div>';}

/* ---------- el lobby: tus ligas ----------
   Aquí aterriza todo el mundo. Si no estás en ninguna, creas la tuya o
   entras con el código de un amigo. Si estás en varias, eliges. */
async function cargarLigas(){
  const {data,error}=await sb.rpc("mis_ligas");
  if(error)throw new Error("ligas: "+(error.message||error.code));
  S.ligas=data||[];
  return S.ligas;}

/* ===================== MIS LIGAS =====================
   Es el sitio al que vuelves siempre, tengas una liga o veinte. Antes
   estaba escondido en un rincón de "Como va" y no lo encontraba nadie.
   La forma esta copiada de los fantasy de fútbol, que es lo que la
   gente ya sabe usar: tus ligas en una lista y un boton para crear. */

function gatePinta(html){
  pararDirecto();
  $("#boot").classList.add("hide");
  tapaLiga(true);
  const g=$("#gate"); g.classList.remove("hide"); g.innerHTML=html;
  window.scrollTo(0,0);
  return g;}

/* Esconder la pantalla de la liga y su barra de abajo.
   Va con estilo ademas de con la clase: el Modo Manager toca esa misma
   clase por su cuenta y nos destapaba el lobby por debajo. */
function tapaLiga(tapar){
  for(const el of [$("#app"),document.querySelector(".nav")]){
    if(!el)continue;
    el.classList.toggle("hide",tapar);
    el.style.display = tapar ? "none" : "";}}

/* La barra de arriba de cada pantalla del lobby: flecha, título y ya. */
function cabLobby(titulo,atras){
  return '<div class="lbTop">'+
    (atras?'<button class="lbAtr" id="lbBack" aria-label="Atrás">&#8249;</button>'
          :'<span class="lbAtr vacio"></span>')+
    '<b>'+esc(titulo)+'</b><span class="lbAtr vacio"></span></div>';}

function copiar(t){
  try{ navigator.clipboard.writeText(t); return true; }catch(e){}
  try{ const i=document.createElement("textarea"); i.value=t;
       i.style.cssText="position:fixed;opacity:0"; document.body.appendChild(i);
       i.select(); document.execCommand("copy"); i.remove(); return true; }catch(e){ return false; }}

function enlaceApp(){ return location.href.split("#")[0].split("?")[0]; }

function textoInvita(cod,nom){
  return 'Te invito a mi liga "'+nom+'" en Liga Combate.\n\n'+
         'Entra aquí: '+enlaceApp()+'\nY mete el código: '+cod;}

/* Compartir del movil si lo hay; si no, al portapapeles y listo. */
async function compartir(cod,nom){
  const txt=textoInvita(cod,nom);
  if(navigator.share){ try{ await navigator.share({text:txt}); return "ok"; }catch(e){ return ""; } }
  return copiar(txt)?"copiado":"";}

/* El cuadro del codigo: se usa al crear la liga y al invitar desde dentro. */
function cuadroCodigo(cod){
  return '<div class="lgCod">'+
    '<div class="et">Código de acceso</div>'+
    '<div class="cd">'+esc(cod)+'</div>'+
    '<div class="bs"><button class="btn sec" id="cdCopiar">Copiar</button>'+
    '<button class="btn" id="cdCompartir">Compartir</button></div>'+
    '<div class="nt" id="cdNota">Quien tenga este código puede entrar en la liga.</div></div>';}

function cableaCodigo(cod,nom){
  const nota=()=>document.getElementById("cdNota");
  const cp=document.getElementById("cdCopiar");
  const sh=document.getElementById("cdCompartir");
  if(cp)cp.onclick=()=>{ const n=nota();
    if(n)n.textContent=copiar(cod)?"Código copiado.":"No se pudo copiar: apúntalo a mano."; };
  if(sh)sh.onclick=async()=>{ const r=await compartir(cod,nom), n=nota();
    if(n&&r==="copiado")n.textContent="Invitación copiada: pégala en WhatsApp."; };}

/* Las dos tarjetas grandes: crear o entrar. */
function tarjetasCrearEntrar(){
  return '<button class="lbBig" id="lbIrCrear">'+
    '<div class="tx"><b><i>Crea</i> una liga con tus amigos</b>'+
    '<span>Les pasas un código y compites contra ellos.</span></div>'+
    '<svg viewBox="0 0 24 24"><path d="M7 4h10v5a5 5 0 0 1-10 0z"/><path d="M12 14v4"/><path d="M8 21h8"/>'+
    '<path d="M19 4v5M21.5 6.5h-5"/></svg></button>'+
    '<button class="lbBig" id="lbIrUnir">'+
    '<div class="tx"><b><i>Únete</i> a la liga de un amigo</b>'+
    '<span>Entra en su liga con el código que te ha pasado.</span></div>'+
    '<svg viewBox="0 0 24 24"><circle cx="10" cy="8" r="4"/>'+
    '<path d="M3 21a7 7 0 0 1 14 0"/><path d="M19 9v5M21.5 11.5h-5"/></svg></button>';}

function pantallaLobby(msg){
  const hl=$("#hdLiga");
  if(hl)hl.textContent="Mis ligas";
  const t=document.getElementById("hdTira"); if(t)t.style.display="none";
  const iv=document.getElementById("hdInv"); if(iv)iv.style.display="none";
  const cv=document.querySelector(".ligaBtn .chv"); if(cv)cv.style.display="none";
  const hay=S.ligas.length;
  const g=gatePinta('<div class="lbWrap" style="padding-top:14px">'+
    (hay
      ? '<div class="lbSec"><span>Mis ligas</span>'+
        '<button class="lbNew" id="lbIrCrear">Crear liga</button></div>'+
        S.ligas.map(l=>'<button class="lgRow" data-ir="'+esc(l.id)+'">'+
          '<div class="av" style="background:'+col(l.id)+'">'+esc(ini(l.nombre))+'</div>'+
          '<div class="tx"><b>'+esc(l.nombre)+'</b><span>'+
            l.cuantos+(l.cuantos===1?" jugador":" jugadores")+' &middot; '+
            l.apuestas+(l.apuestas===1?" boleto":" boletos")+
            (l.soy_admin?" &middot; la tuya":"")+(l.abierta?"":" &middot; cerrada")+
          '</span></div><div class="cod">'+esc(l.codigo)+'</div></button>').join("")+
        '<button class="btn sec" id="lbIrUnir" style="margin-top:14px">Unirme a otra liga con un código</button>'
      : '<div class="lbNada"><div class="big">'+(ICOV&&ICOV.octo||"")+'</div>'+
        '<h2>Aún no tienes ninguna liga</h2>'+
        '<p>Crea la tuya y pásale el código a tus amigos, o entra en la de alguien que ya la tenga montada.</p>'+
        '</div>'+tarjetasCrearEntrar())+
    '<div id="lbMsg" class="lbMsg">'+(msg?esc(msg):"")+'</div>'+
    '<button class="btn sec lbSalir" id="lbSalir">Cerrar sesión</button></div>');

  g.querySelectorAll("[data-ir]").forEach(b=>b.onclick=()=>entrarEn(b.dataset.ir));
  const c=$("#lbIrCrear"); if(c)c.onclick=()=>pantallaCrearEntrar();
  const u=$("#lbIrUnir");  if(u)u.onclick=()=>pantallaUnirse();
  $("#lbSalir").onclick=async()=>{await sb.auth.signOut();location.reload()};}

/* Crear otra o entrar en una: el bifurcador de Fantasy. */
function pantallaCrearEntrar(){
  gatePinta(cabLobby("Nueva liga",true)+'<div class="lbWrap">'+
    tarjetasCrearEntrar()+'</div>');
  $("#lbBack").onclick=()=>pantallaLobby();
  $("#lbIrCrear").onclick=()=>pantallaNombre();
  $("#lbIrUnir").onclick=()=>pantallaUnirse();}

/* Crear: nombre arriba y los ajustes debajo, cada uno con su explicación. */
function pantallaNombre(msg){
  const volver=()=>S.ligas.length?pantallaCrearEntrar():pantallaLobby();
  gatePinta(cabLobby("Tu nueva liga",true)+'<div class="lbWrap">'+
    '<p class="lbIntro">Tú mandas en esta liga: eliges con cuánto dinero se empieza '+
    'y qué se puede apostar. Los ajustes se pueden cambiar después desde la pestaña Liga.</p>'+
    '<div class="box">'+
    '<div class="fld"><label>Nombre de la liga</label>'+
    '<input id="lbNom" maxlength="30" placeholder="Los del bar, La peña del jueves…">'+
    '<div class="nt">Entre 3 y 30 caracteres.</div></div>'+
    ajustesHTML({})+'</div>'+
    '<button class="btn" id="lbCrear">Crear liga</button>'+
    '<div id="lbMsg" class="lbMsg">'+(msg?esc(msg):"")+'</div></div>');
  $("#lbBack").onclick=volver;
  const inp=$("#lbNom"); if(inp)inp.focus();
  $("#lbCrear").onclick=async()=>{
    const nom=String($("#lbNom").value||"").trim();
    if(nom.length<3)return $("#lbMsg").textContent="El nombre tiene que tener al menos 3 letras.";
    $("#lbCrear").disabled=true; $("#lbMsg").textContent="Creando…";
    const a=ajustesLeer();
    const {data,error}=await sb.rpc("crear_liga",{p_nombre:nom,p_apodo:null,
      p_banco:a.banco,p_tope:a.tope,p_max:a.max,p_mes:a.mes,
      p_abiertas:a.abiertas,p_combi:a.combi,p_cuota:a.cuota});
    $("#lbCrear").disabled=false;
    if(error)return $("#lbMsg").textContent=error.message||"No se pudo crear.";
    const nueva=Array.isArray(data)?data[0]:data;
    try{ await cargarLigas(); }catch(e){}
    pantallaCodigo(nueva.id,nueva.nombre||nom,nueva.codigo);};}

/* Recién creada: el código en grande para pasarlo ya. */
function pantallaCodigo(id,nom,cod){
  gatePinta(cabLobby("Invita a tus amigos",false)+'<div class="lbWrap">'+
    '<p class="lbIntro"><b>'+esc(nom)+'</b> ya está montada. Pásales este código '+
    'y que lo metan en "Unirme a una liga". Hasta que no entre alguien, estarás solo.</p>'+
    cuadroCodigo(cod)+
    '<button class="btn" id="lbVamos">Entrar en la liga</button></div>');
  cableaCodigo(cod,nom);
  $("#lbVamos").onclick=()=>entrarEn(id);}

/* Entrar con un código. */
function pantallaUnirse(msg){
  const volver=()=>S.ligas.length?pantallaCrearEntrar():pantallaLobby();
  gatePinta(cabLobby("Unirme a una liga",true)+'<div class="lbWrap">'+
    '<p class="lbIntro">Mete el código de 6 caracteres que te ha pasado tu amigo. '+
    'Lo tiene quien creó la liga, en el botón de invitar.</p>'+
    '<div class="box"><div class="fld"><label>Código de acceso</label>'+
    '<input id="lbCod" class="codIn" maxlength="6" autocapitalize="characters" '+
    'autocorrect="off" spellcheck="false" placeholder="ABC123"></div>'+
    '<button class="btn" id="lbEntrar">Entrar en la liga</button></div>'+
    '<div id="lbMsg" class="lbMsg">'+(msg?esc(msg):"")+'</div></div>');
  $("#lbBack").onclick=volver;
  const inp=$("#lbCod");
  inp.focus();
  inp.oninput=()=>{inp.value=inp.value.toUpperCase().replace(/[^A-Z0-9]/g,"")};
  $("#lbEntrar").onclick=async()=>{
    const cod=String(inp.value||"").trim().toUpperCase();
    if(cod.length!==6)return $("#lbMsg").textContent="El código son 6 caracteres.";
    $("#lbEntrar").disabled=true; $("#lbMsg").textContent="Entrando…";
    const {data,error}=await sb.rpc("entrar_liga",{p_codigo:cod,p_apodo:null});
    $("#lbEntrar").disabled=false;
    if(error)return $("#lbMsg").textContent=error.message||"No se pudo entrar. Revisa el código.";
    const l=Array.isArray(data)?data[0]:data;
    try{ await cargarLigas(); }catch(e){}
    entrarEn(l.id,"Ya estás en "+l.nombre+".");};}

/* Invitar desde dentro de la liga: el icono de la cabecera. */
function hojaInvitar(){
  const nom=S.liga.nombre||"mi liga", cod=S.liga.codigo||"";
  if(!cod)return alertBox("Esta liga no tiene código de acceso.");
  mini('<div style="font-size:14px;margin-bottom:12px">Pásales el código de <b>'+
    esc(nom)+'</b> para que entren.</div>'+cuadroCodigo(cod)+
    '<button class="btn sec" data-x="0">Cerrar</button>');
  cableaCodigo(cod,nom);}

async function entrarEn(id,msg){
  pararDirecto();
  S.ligaId=id;
  try{ localStorage.setItem("lc_liga",id); }catch(e){}
  await sb.rpc("poner_liga",{p_liga:id});
  $("#gate").classList.add("hide");
  tapaLiga(false);
  $("#boot").classList.add("hide");
  const cv=document.querySelector(".ligaBtn .chv"); if(cv)cv.style.display="";
  S.tab="peleas";
  if(msg)S.aviso=msg;
  await cargar();
  if(msg)alertBox(msg);}

async function irAlLobby(){
  pararDirecto(); S.ligaId=null;
  pantallaLobby();
  try{ await cargarLigas(); if(!S.ligaId)pantallaLobby(); }catch(e){}}


/* ---------- login ---------- */
function pantallaLogin(msg){
  $("#boot").classList.add("hide"); tapaLiga(true);
  const g=$("#gate");g.classList.remove("hide");
  g.innerHTML='<div style="padding:48px 4px 20px;text-align:center"><div class="big">'+ICOV.octo+'</div>'+
    '<h2 style="font-size:24px;margin:10px 0 6px">Liga Combate</h2>'+
    '<div style="font-size:13.5px;color:var(--tx2);max-width:340px;margin:0 auto 22px">Entra con tu correo. Te mandamos un enlace y listo: sin contraseñas.</div></div>'+
    '<div class="box" style="max-width:380px;margin:0 auto">'+
    '<div class="fld"><label>Tu correo</label><input id="lgMail" type="email" inputmode="email" autocomplete="email" placeholder="tu@correo.com"></div>'+
    '<button class="btn" id="lgGo">Enviarme el enlace</button>'+
    '<div id="lgMsg" style="font-size:13px;margin-top:12px;color:var(--tx2)">'+(msg?esc(msg):"")+'</div></div>';
  $("#lgGo").onclick=async()=>{
    const mail=String($("#lgMail").value||"").trim();
    if(!mail||!mail.includes("@")){$("#lgMsg").textContent="Pon un correo válido.";return;}
    $("#lgGo").disabled=true;$("#lgMsg").textContent="Enviando…";
    const {error}=await sb.auth.signInWithOtp({email:mail,options:{emailRedirectTo:location.href.split("#")[0]}});
    $("#lgGo").disabled=false;
    $("#lgMsg").textContent=error?(error.message||"No se pudo enviar el enlace.")
      :"Listo. Mira tu correo y abre el enlace desde este mismo móvil.";};}

/* ---------- arranque ---------- */
async function init(){
  const {data:{session}}=await sb.auth.getSession();
  if(!session){pantallaLogin();return;}
  S.uid=session.user.id;S.email=session.user.email;

  // Lo primero: en qué ligas estás. Sin ninguna, al lobby a crear la tuya.
  try{ await cargarLigas(); }
  catch(e){ pantallaLogin("No se pudieron cargar tus ligas: "+(e.message||e)); return; }
  if(!S.ligas.length){ pantallaLobby(); return; }

  let guardada=null;
  try{ guardada=localStorage.getItem("lc_liga"); }catch(e){}
  const vale=S.ligas.some(l=>l.id===guardada);
  if(S.ligas.length===1||vale) return entrarEn(vale?guardada:S.ligas[0].id);
  pantallaLobby();}

sb.auth.onAuthStateChange((ev)=>{ if(ev==="SIGNED_IN"&&!S.uid)init(); });
document.addEventListener("visibilitychange",()=>{if(!document.hidden&&S.uid&&S.ligaId)cargar()});

/* ---------- eventos del boleto ---------- */
$("#sbGo").onclick=abrirSheet;
$("#shBd").onclick=cerrarSheet;
$("#shX").onclick=cerrarSheet;
$("#shClear").onclick=()=>{S.slip=[];S.editando=null;renderSlip();renderPeleas();cerrarSheet()};
$("#shTog").querySelectorAll("button").forEach(b=>b.onclick=()=>{
  if(b.dataset.m==="combi"&&S.liga&&S.liga.combinadas===false)
    return alertBox("En esta liga solo se permiten apuestas simples.");
  S.slipModo=b.dataset.m;renderSlip();});
$("#shStake").oninput=calcSheet;
document.querySelectorAll(".quick button").forEach(b=>b.onclick=()=>{
  const q=b.dataset.q,inp=$("#shStake"),me=yo();
  if(q==="all"){
    const disp=dispMio(),n=(S.slipModo==="simple"&&S.slip.length>1)?S.slip.length:1;
    let max=Number(S.liga.apuestaMax)||Infinity;
    if(me&&pctJornada()){const k=semSlip(S.slip);
      max=Math.min(max,Math.max(0,presupuesto(me)-gastadoJornada(me,k,S.editando)));}
    inp.value=Math.max(0,Math.floor(Math.min(disp/n,max/n)));
  }else inp.value=(parseFloat(inp.value)||0)+parseFloat(q);
  calcSheet();});
$("#shGo").onclick=confirmar;

init();
