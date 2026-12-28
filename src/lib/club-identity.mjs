// A current editorial club overrides stale provider registrations. Never match by
// partial names (e.g. Madrid, Manchester, or a parent club and its reserve team).
const normalize=s=>String(s||'').normalize('NFD').replace(/\p{Diacritic}/gu,'').toLowerCase().replace(/[^a-z0-9]+/g,' ').trim();
const aliases={
 'torque':'montevideo city torque','city torque':'montevideo city torque','coventry':'coventry city','tottenham hotspur':'tottenham','spurs':'tottenham','brighton and hove albion':'brighton','brighton hove albion':'brighton',
 'newcastle united':'newcastle','ipswich':'ipswich town','hull':'hull city','man utd':'manchester united','man city':'manchester city',
 'atletico de madrid':'atletico madrid','atletico madrid':'atletico madrid','internazionale milano':'inter','inter milan':'inter','internazionale':'inter',
 'olympique lyonnais':'lyon','olympique lyon':'lyon','olympique de marseille':'marseille','olympique marseille':'marseille',
 'sport lisboa e benfica':'benfica','benfica portugal':'benfica','sl benfica':'benfica','sporting clube de portugal':'sporting','sporting cp':'sporting',
 'bayer 04 leverkusen':'bayer leverkusen','bayer 04':'bayer leverkusen','como 1907':'como','parma 1913':'parma','parma calcio 1913':'parma',
 'sassuolo calcio':'sassuolo','le mans':'le mans','le mans 72':'le mans','bournemouth':'bournemouth','nottingham forest':'nottingham forest',
 'sporting lisbon':'sporting','real betis balompie':'real betis','porto portugal':'porto','estadio':'estadio'
};
export function clubKey(value){
 let s=normalize(typeof value==='object'?value?.name||value?.slug:value);
 s=s.replace(/\b(?:association football club|football club|club de futbol|futebol clube|associazione sportiva|associazione calcio|societa sportiva calcio|unione sportiva|club|s a d|s p a|f c|a f c|fc|afc|cf|ac|as|ssc|sc)\b/g,' ').replace(/\s+/g,' ').trim();
 return aliases[s]||s;
}
export function sameClub(a,b){const key=clubKey(a);return !!key&&(key===clubKey(b)||typeof b==='object'&&key===clubKey(b?.slug));}
export function currentClub(id,clubs={},profiles={},now=Date.now()){
 if(clubs[id])return clubs[id];
 const p=profiles[id];if(p?.status!=='ok'||!p.updated||now-p.updated>14*864e5||!p.club)return null;
 // For unreviewed players reject registrations contradicted by a recent club appearance.
 const recent=(p.matches||[]).find(m=>m.clubMatch&&m.club&&now-Date.parse(m.date)<=14*864e5&&m.min>0);
 return recent&&!sameClub(p.club,recent.club)?null:p.club;
}
export function sameFixture(a,b){return a?.length===2&&b?.length===2&&((sameClub(a[0],b[0])&&sameClub(a[1],b[1]))||(sameClub(a[0],b[1])&&sameClub(a[1],b[0])));}
const display={'tottenham':'Tottenham','brighton':'Brighton','newcastle':'Newcastle','coventry city':'Coventry City','ipswich town':'Ipswich Town','atletico madrid':'Atlético de Madrid','inter':'Inter','lyon':'Lyon','benfica':'Benfica','sporting':'Sporting CP','bayer leverkusen':'Bayer Leverkusen','como':'Como','parma':'Parma','sassuolo':'Sassuolo','le mans':'Le Mans','bournemouth':'Bournemouth','manchester united':'Manchester United','manchester city':'Manchester City','roma':'Roma','chelsea':'Chelsea','liverpool':'Liverpool','crystal palace':'Crystal Palace','aston villa':'Aston Villa','nottingham forest':'Nottingham Forest','sunderland':'Sunderland','hull city':'Hull City','leeds united':'Leeds','arsenal':'Arsenal','fiorentina':'Fiorentina','lazio':'Lazio','napoli':'Napoli','frosinone':'Frosinone','lecce':'Lecce','everton':'Everton','brentford':'Brentford','rayo vallecano':'Rayo Vallecano'};
export const shortClub=t=>display[clubKey(t)]||String(t||'').replace(/(?: Football Club| Association Football Club| S\.A\.D\.)$/i,'');
