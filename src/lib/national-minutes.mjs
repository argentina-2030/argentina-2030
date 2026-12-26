// Post-World Cup senior team. Match dates are local Argentina dates.
// Regulation time (no added time), derived from published lineup/substitution sheets.
// Historical players are independent of the current candidate roster.
const n={dibu:'Emiliano Martínez',rulli:'Gerónimo Rulli',musso:'Juan Musso',beltran:'Santiago Beltrán',giay:'Agustín Giay',montiel:'Gonzalo Montiel',cuti:'Cristian Romero',licha:'Lisandro Martínez',vega:'Román Vega',medina:'Facundo Medina',balerdi:'Leonardo Balerdi',troilo:'Mariano Troilo',anselmino:'Aaron Anselmino',taglia:'Nicolás Tagliafico',barco:'Valentín Barco',vgomez:'Valentín Gómez',tpal:'Tomás Palacios',simon:'Santiago Simón',alexis:'Alexis Mac Allister',enzo:'Enzo Fernández',pal:'Exequiel Palacios',equi:'Ezequiel Fernández',perrone:'Máximo Perrone',paz:'Nicolás Paz',prestianni:'Gianluca Prestianni',mast:'Franco Mastantuono',soule:'Matías Soulé',almada:'Thiago Almada',julian:'Julián Álvarez',lautaro:'Lautaro Martínez',lopez:'José Manuel López',castro:'Santiago Castro',giuliano:'Giuliano Simeone',flores:'Leonel Flores',nico:'Nicolás González',messi:'Lionel Messi',otamendi:'Nicolás Otamendi',depaul:'Rodrigo De Paul',locelso:'Giovani Lo Celso'};
function match(id,date,op,gf,ga,mid,source,official,starts,entrants,unused){
 const row=(id,minutes,starter)=>({name:n[id],minutes,starter});
 const rows=[...Object.entries(starts).map(([id,m])=>row(id,m,true)),...Object.entries(entrants).map(([id,m])=>row(id,90-m,false)),...unused.map(id=>row(id,0,false))];
 if(rows.length!==new Set(rows.map(r=>r.name)).size||rows.some(r=>!r.name)||Object.keys(starts).length!==11||rows.reduce((a,r)=>a+r.minutes,0)!==990)throw Error('Invalid minute sheet '+id);
 return {id,date,op,gf,ga,mid,competition:'Amistoso',duration:90,source,official,rows};
}
export default [
 match('arg-2026-09-30-bol','2026-09-30','Bolivia',4,0,462787,'https://as.com/resultados/futbol/amistosos/2026/directo/amistosos_a_9_6aa9c35dcd99f77/alineaciones/','https://www.afa.com.ar/es/posts/la-seleccion-argentina-vencio-4-0-a-bolivia-en-cordoba',
 {dibu:90,giay:73,vega:90,cuti:55,licha:80,pal:80,prestianni:55,alexis:73,paz:55,lautaro:74,julian:90},
 {vgomez:80,barco:55,equi:73,mast:55,flores:80,lopez:74,simon:73,balerdi:55},
 ['castro','soule','giuliano','nico','medina','musso','rulli']),
 match('arg-2026-10-03-bfa','2026-10-03','Burkina Faso',7,0,464428,'https://colombia.as.com/resultados/futbol/amistosos/2026/directo/amistosos_a_12_6aa9c35dcd9a419/alineaciones/','https://www.afa.com.ar/es/posts/la-seleccion-argentina-le-gano-7-0-a-burkina-faso-en-el-segundo-amistoso-de-la-fecha-fifa',
 {dibu:78,giay:63,cuti:45,licha:45,medina:63,prestianni:45,paz:45,enzo:68,alexis:68,julian:45,lautaro:68},
 {giuliano:63,mast:45,barco:68,castro:68,flores:45,tpal:45,soule:45,balerdi:45,nico:63,pal:68,rulli:78},
 ['beltran','vega','lopez','simon']),
 match('arg-2026-10-06-ben','2026-10-06','Benín',3,0,465548,'https://as.com/resultados/futbol/amistosos/2026/directo/amistosos_a_15_6aa9c35dcd9a644/alineaciones/','',
 {dibu:90,otamendi:51,taglia:51,giay:90,cuti:78,enzo:78,depaul:58,alexis:78,julian:59,lautaro:77,messi:90},
 {paz:58,mast:78,flores:77,nico:59,medina:51,licha:51,pal:78,locelso:78},
 ['barco','prestianni','lopez','giuliano','balerdi','musso','rulli']),
 match('arg-2026-11-13-uru','2026-11-13','Uruguay',1,2,486243,'https://as.com/resultados/futbol/amistosos/2026/directo/amistosos_a_17_6ad5a9e0716f392/alineaciones/','https://www.afa.com.ar/es/posts/argentina-y-uruguay-ya-se-enfrentan-en-la-bombonera-por-la-fecha-fifa',
 {rulli:90,montiel:82,licha:90,medina:82,balerdi:90,pal:45,alexis:90,enzo:90,julian:90,almada:59,paz:90},
 {vega:82,prestianni:59,giay:82,soule:45},
 ['equi','castro','barco','mast','troilo','lopez','perrone','giuliano','taglia','musso','dibu']),
 match('arg-2026-11-17-crc','2026-11-17','Costa Rica',7,0,488246,'https://as.com/resultados/futbol/amistosos/2026/directo/amistosos_a_20_6ad5a9e0716fa77/alineaciones/','https://www.afa.com.ar/es/posts/argentina-vence-5-0-a-costa-rica-en-cordoba',
 {dibu:90,vega:60,giay:45,licha:60,medina:70,perrone:90,enzo:54,alexis:90,julian:45,prestianni:70,paz:45},
 {montiel:45,troilo:60,anselmino:70,mast:45,lopez:45,taglia:60,giuliano:70,almada:54},
 ['beltran','barco','castro','musso','soule','pal','balerdi'])
];
