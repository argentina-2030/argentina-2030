// Agenda inicial aportada por Matías Manna; horarios locales de Argentina.
// Los nombres son futbolistas a seguir, no confirmación de su participación.
const days=[
 ['2026-12-26',[
  ['12:00','Palacios vs. Brentford',['palacios']],
  ['14:30','Hull City vs. Mac Allister',['alexis']],
  ['17:00','Newcastle vs. Rulli, Enzo',['rulli','enzo']]]],
 ['2026-12-27',[
  ['11:00','Coventry City vs. Barco, Anselmino, Dibu',['valentin','anselmino','dibu']],
  ['13:30','Lisandro vs. Nottingham Forest',['licha']]]],
 ['2026-12-29',[
  ['17:15','Everton vs. Rulli, Enzo',['rulli','enzo']],
  ['17:45','Prestianni, Echeverri vs. Sporting',['prestianni','echeverri']]]],
 ['2026-12-30',[
  ['16:30','Lisandro vs. Brentford',['licha']],
  ['17:15','Aston Villa vs. Mac Allister',['alexis']],
  ['17:15','Palacios vs. Barco, Anselmino, Dibu',['palacios','valentin','anselmino','dibu']]]],
 ['2027-01-02',[
  ['09:30','Lisandro vs. Brighton',['licha']],
  ['10:00','Rayo Vallecano vs. Julián, Simeone, Romero, Musso',['julian_alvarez','dibu_f','cuti','musso']],
  ['11:00','Mastantuono vs. Lazio',['mastan']],
  ['12:00','Arsenal vs. Palacios',['palacios']],
  ['12:00','Mac Allister vs. Coventry',['alexis']],
  ['14:00','Castro, Balerdi, Soulé, Molina vs. Frosinone',['santi_castro','balerdi','soulé','molina']]]],
 ['2027-01-03',[
  ['08:30','Lautaro vs. Sassuolo',['lautaro']],
  ['11:00','Paz, Perrone vs. Lecce',['nico_paz','perrone']],
  ['11:00','Le Mans vs. Tagliafico',['taglia']],
  ['11:00','Barco, Dibu, Anselmino vs. Newcastle',['valentin','dibu','anselmino']],
  ['13:30','Enzo, Rulli vs. Tottenham',['enzo','rulli']],
  ['14:00','Troilo vs. Napoli',['troilo']]]]
];
export default days.flatMap(([date,rows])=>rows.map(([time,label,players],i)=>({
 id:'club-'+date+'-'+(i+1),date,time,label,players,status:'scheduled',source:'Agenda aportada por Matías Manna'
})));
