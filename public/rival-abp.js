/* Visual scouting atlas. Each public event is a dated observation, not a prediction
   or a complete count. This atlas exclusively uses independently published public match sources. */
(function(root){
'use strict';
const types=['corner','free','penalty','against'];
const cases={};
function event(a,b,type,date,kicker,target,contact,outcome,url,side='unknown',note=''){
 const row={type,date,kicker,target,contact,outcome,url,side,note};
 (cases[a]??=[]).push({...row,opponent:b});
 (cases[b]??=[]).push({...row,type:'against',opponent:a,action:type});
}
const usChile='https://www.ussoccer.com/stories/2026/09/usmnt-vs-chile-match-recap-highlights-st-louis';
const paraguay='https://www.apf.org.py/noticias/cierre-triunfal-del-2026-para-la-albirroja';
const jamaica='https://es.concacaf.com/competitions/nations-league/news/jamaica-derroto-a-mexico-en-la-ida-de-los-cuartos-de-final-de-la-liga-de-naciones';
const usHaiti='https://www.ussoccer.com/stories/2026/11/usmnt-vs-haiti-match-recap-highlights-concacaf-nations-league-miami-florida';
event('USA','CHI','corner','2026-09-29','Sebastian Berhalter','Chris Richards','head','Gol',usChile,'right');
event('CHI','USA','corner','2026-09-29','','Diego Ulloa','other','Gol de volea',usChile,'right');
event('USA','HAI','free','2026-11-14','Sebastian Berhalter','Auston Trusty','other','Gol de volea',usHaiti,'right','Segundo palo');
event('USA','HAI','penalty','2026-11-14','Christian Pulisic','','','Gol',usHaiti);
event('PAR','JPN','corner','2026-11-17','Diego Gómez','Juan José Cáceres','other','Gol de volea',paraguay,'left');
event('PAR','JPN','corner','2026-11-17','Diego Gómez','Gustavo Gómez','head','Gol','https://www.abc.com.py/deportes/futbol/seleccion-paraguaya/2026/11/17/video-el-gol-de-gustavo-gomez-para-el-2-0-de-paraguay-vs-japon/','left','Segundo palo');
event('CAN','GUA','penalty','2026-11-16','Jonathan David','','','Gol','https://canadasoccer.com/match/6748/');
event('CAN','QAT','free','2026-06-18','Nathan Saliba','','','Gol','https://www.fifatrainingcentre.com/media/native/tournaments/fifa-world-cup/2026/PMSR-M27-CAN-V-QAT.pdf#page=16');
event('BIH','CAN','corner','2026-06-12','','Jovo Lukić','head','Gol','https://www.concacaf.com/news/canada-earns-first-world-cup-point-against-bosnia-and-herzegovina','unknown','Desvío previo de Kolašinac');
event('MEX','SUR','corner','2025-06','Alexis Vega','César Montes','head','Gol','https://www.concacaf.com/news/montes-double-books-mexico-into-quarterfinals');
event('MEX','AUS','corner','2026-05-30','Alexis Vega','Johan Vásquez','head','Gol','https://www.youtube.com/watch?v=7HcsMg_AhY0');
event('JAM','MEX','corner','2026-11-14','Ronaldo Webster','Jesús Gallardo','own','Gol en propia puerta',jamaica);
event('BRA','MAR','corner','2026-06-13','','Marquinhos','head','Desviado','https://www.fifatrainingcentre.com/media/native/tournaments/fifa-world-cup/2026/PMSR-M07-BRA-V-MAR.pdf#page=15');
event('COL','COD','corner','2026-06-23','','Jhon Lucumí','head','Desviado','https://www.fifatrainingcentre.com/media/native/tournaments/fifa-world-cup/2026/PMSR-M48-COL-V-COD.pdf#page=15');
event('COL','VEN','corner','2025-09-09','','Yerry Mina','head','Gol','https://as.com/futbol/internacional/tragedia-historica-de-venezuela-n/');
event('ECU','CUW','corner','2026-06-20','','Kevin Rodríguez','head','Desviado','https://www.fifatrainingcentre.com/media/native/tournaments/fifa-world-cup/2026/PMSR-M34-ECU-V-CUW.pdf#page=15');
event('PER','HAI','corner','2026-06','','Fabio Gruber','head','Atajado','https://rpp.pe/futbol/seleccion-peruana/ver-video-peru-vs-haiti-renzo-garces-anota-el-empate-con-un-cabezazo-en-amistoso-noticia-1691788?itlk=ikmasleido','unknown','Rebote aprovechado por Garcés');
event('BOL','IRQ','corner','2026-03-31','Ramiro Vaca','Luis Haquín','head','Desviado','https://juegos.ole.com.ar/mundial/mundial-2026/bolivia-vs-irak-repechaje-mundial-2026-dia-hora-ver-vivo-tv-online_0_6d2WPpLNJJ.html');
event('CRC','NCA','corner','2025-10','','Kendall Waston','assist','Asistencia de cabeza; gol de Alonso Martínez','https://www.concacaf.com/competitions/concacaf-qualifiers/news/costa-rica-defeats-nicaragua-to-keep-pace-for-world-cup-berth');
event('PAN','GUA','corner','2025-09','Éric Davis','Carlos Harvey','head','Gol','https://www.concacaf.com/competitions/concacaf-qualifiers/news/points-shared-as-panama-and-guatemala-finish-level','unknown','Segundo palo');
event('PAN','CUW','corner','2026-11','','Carlos Harvey','head','Atajado','https://www.concacaf.com/competitions/nations-league/news/fajardo-powers-panama-into-nations-league-finals');
event('JAM','BER','corner','2025-09','','Shamar Nicholson','head','Gol','https://www.concacaf.com/competitions/concacaf-qualifiers/news/jamaica-win-at-bermuda-to-start-final-round-of-world-cup-qualifying','unknown','Primer palo');
event('HON','JAM','corner','2026-10-06','Luis Palma','Dereck Moncada','head','Desviado','https://www.laprensa.hn/deportes/honduras-vs-jamaica-en-vivo-liga-naciones-concacaf-horario-donde-verlo-descenso-cuartos-final-guatemala-NH32245855');
event('SLV','GUA','corner','2025-09','Nathan Ordaz','Harold Osorio','unknown','Gol','https://es.concacaf.com/competitions/concacaf-qualifiers/news/gol-de-osorio-da-la-victoria-a-el-salvador-en-guatemala');
event('HAI','BRA','corner','2026-06','','Ricardo Adé','head','Atajado','https://www.concacaf.com/news/haiti-falls-against-brazil-in-second-world-cup-match');
event('CUW','LCA','corner','2025-06','','Gervane Kastaneer','head','Gol','https://www.concacaf.com/competitions/concacaf-qualifiers/news/curacao-nicaragua-advanced-to-final-round-of-world-cup-qualifying','unknown','Córner corto; segundo palo');
event('CUB','ATG','corner','2025-06','Diego Catasús','Pedro Bravo','other','Gol de volea','https://www.concacaf.com/news/cuba-trinidad-and-tobago-inch-closer-to-final-round');
event('GUY','DMA','free','2026-10-01','Omari Glasgow','','','Gol','https://www.concacaf.com/competitions/nations-league/news/guyana-keeps-the-top-of-group-a-table-with-third-straight-win');
event('LCA','GLP','penalty','2026-10','Caniggia Elva','','','Gol','https://www.concacaf.com/competitions/nations-league/news/grenada-secured-a-comeback-and-first-win-in-group-c');
event('VIN','BLZ','corner','2026-10','','Oalex Anderson','head','Gol','https://www.concacaf.com/news/vincent-and-the-grenadines-secure-straight-wins-in-group-d');
event('PUR','SXM','corner','2024','','Rodolfo Sulia','head','Gol','https://www.concacaf.com/competitions/nations-league/news/saint-lucia-haiti-stay-unbeaten-in-league-b','unknown','Primer palo');
event('NCA','DOM','free','2026-09','Juan Pérez','','','Gol','https://www.concacaf.com/competitions/nations-league/news/dominican-republic-haiti-and-curacao-secure-league-a-wins');
event('BLZ','GUF','corner','2023','','Eugene Martinez','head','Gol','https://www.concacaf.com/competitions/nations-league/news/nicaragua-seal-promotion-while-bermuda-leapfrog-into-first');
event('DOM','ATG','corner','2024','','César García','head','Gol','https://www.concacaf.com/competitions/nations-league/news/nahki-wells-hat-trick-leads-bermuda-to-victory-in-league-b','unknown','Segundo palo');
event('SMN','SLV','corner','2026-11','','Belony Dumas','head','Gol','https://www.concacaf.com/competitions/nations-league/news/el-salvador-nicaragua-win-nations-league-play-in-series');
event('MTQ','SUR','corner','2026-09','','Boris Moltenis','head','Gol','https://www.concacaf.com/competitions/nations-league/news/guatemala-takes-over-central-american-clash-in-league-a');
event('TRI','BAH','corner','2022','Noah Powder','Neveal Hackshaw','head','Gol','https://www.concacaf.com/competitions/nations-league/news/trinidad-and-tobago-edge-bahamas-to-earn-first-cnl-win');
event('ARU','AIA','corner','2026-10-04','G. Vandepitte','','','Córner registrado','https://www.concacaf.com/competitions/nations-league/matches/0067da3c7ccb478aaa1eeed64330cbaf/aruba-vs-anguilla');
event('CAN','RSA','corner','2026-06-28','Stephen Eustáquio','Jonathan David','unknown','Desviado','https://news.canadasoccer.com/canada-wins-in-thriller-advances-to-fifa-world-cup-round-of-16');
event('CAN','RSA','free','2026-06-28','Stephen Eustáquio','Derek Cornelius','head','Atajado','https://news.canadasoccer.com/canada-wins-in-thriller-advances-to-fifa-world-cup-round-of-16');
event('KOR','RSA','corner','2026-06-24','','Kim Min-jae','head','Remate a puerta evitado','https://www.fifatrainingcentre.com/media/native/tournaments/fifa-world-cup/2026/PMSR-M54-RSA-V-KOR.pdf#page=17');
event('KOR','ECU','corner','2026-09-24','','Kim Min-jae','head','Cabezazo registrado','https://biz.chosun.com/en/en-photo-spo/2026/09/24/WNPC3G4H6RABZIVIXY3BD3OXDI/');
event('KOR','ECU','corner','2026-09-24','Son Heung-min','','','Córner registrado','https://www.foxsports.com/soccer/friendlies-men-south-korea-vs-ecuador-sep-24-2026-game-boxscore-1027517');
event('KOR','ECU','free','2026-09-24','Son Heung-min','','','Gol','https://www.kfa.or.kr/layer_popup/popup_live.php?act=news_tv_detail&div_code=news&idx=28322');
event('KOR','UZB','free','2026-10-06','Son Heung-min','','','Gol','https://www.kfa.or.kr/layer_popup/popup_live.php?act=news_tv_detail&div_code=news&idx=28354');
event('SAU','KOR','corner','2026-11-13','','Abdulelah Al Amri','head','Gol','https://www.kfa.or.kr/layer_popup/popup_live.php?act=news_tv_detail&div_code=news&idx=28434');
event('JPN','NED','corner','2026-06','Junya Ito','Koki Ogawa','head','Cabezazo desviado por Kamada; gol','https://www.jfa.jp/eng/samuraiblue_2026/news/00036454/');
event('JPN','PAR','free','2026-11-17','Takefusa Kubo','Shio Fukuda','head','Gol tras rebote del arquero','https://jfa.jp/eng/national_team_2026/news/00037051/','left','Tiro libre frontal, ligeramente a la izquierda');
event('URU','ARG','corner','2026-11-13','Giorgian de Arrascaeta','Maximiliano Araújo','unknown','Gol','https://www.elpais.com.uy/ovacion/futbol/argentina-vs-uruguay-en-vivo-por-la-fecha-fifa-de-noviembre-segui-el-minuto-a-minuto-y-como-va-el-partido?mrfcid=202611136af458c01b4ed132c4045379','unknown','Primer palo');
event('URU','ARG','free','2026-11-13','Giorgian de Arrascaeta','Ronald Araújo','head','Desviado','https://www.skysports.com/football/argentina-vs-uruguay/578899');
const contactLabel={head:'Cabezazo',assist:'Asistencia de cabeza',other:'Remate sin cabezazo',unknown:'Remate · gesto sin identificar',own:'Gol en propia puerta'};
const blank=()=>({left:[],right:[],unknown:[],targets:[],cases:[],scope:'Antecedentes puntuales · no son un recuento completo',note:''});
function get(op){
 const tabs=Object.fromEntries(types.map(k=>[k,blank()])); 
 const add=(tab,side,name,detail,kind='kick')=>{if(name)tab[side].push({name,detail,kind})};
 for(const e of cases[op]||[]){const t=tabs[e.type];t.cases.push(e);if(e.kicker)add(t,e.side,e.kicker,'Acción documentada');if(e.target)add(t,'targets',e.target,(contactLabel[e.contact]||'Intervención')+' · '+e.outcome,e.contact||'unknown')}
 for(const t of Object.values(tabs)){for(const k of ['left','right','unknown','targets']){
  const grouped=new Map();for(const r of t[k]){const id=r.name+'|'+r.kind;const old=grouped.get(id);if(old){old.n++;if(!old.details.includes(r.detail))old.details.push(r.detail)}else grouped.set(id,{...r,n:1,details:[r.detail]})}
  t[k]=[...grouped.values()].sort((a,b)=>(b.kind==='head')-(a.kind==='head')||b.n-a.n).map(r=>({...r,detail:r.n>1?r.n+' acciones identificadas · '+r.details.join(' / '):r.detail}));
 }}
 const has=t=>t.left.length||t.right.length||t.unknown.length||t.targets.length||t.cases.length;
 return {tabs,defaultType:types.find(k=>has(tabs[k]))||'corner',hasEvidence:types.some(k=>has(tabs[k]))};
}
root.ARG_RIVAL_ABP={get,types};
})(typeof window!=='undefined'?window:globalThis);
