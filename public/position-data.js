// Publicly verifiable position references. Always normalize to 0–100; attack upwards.
// Keep match-specific shirt numbers (not current squad shirt numbers).
window.ARG_POSITION_DATA = {
  rival: {
    KOR: {
      '2026-11-17': {
        source: 'SofaScore · gráfico facilitado por el usuario',
        url: 'https://www.sofascore.com/es/football/match/qatar-south-korea/KUbsRVb',
        method: 'Lectura aproximada del mapa de posiciones promedio; no distingue fases.',
        points: [
          {id:'song-bum-keun',number:12,x:45.8,y:91.7,keeper:true},
          {id:'lee-myung-jae',number:2,x:10.1,y:40.2},
          {id:'kim-ji-soo',number:5,x:35.9,y:59.0},
          {id:'kim-min-jae',number:4,x:67.0,y:54.8},
          {id:'choi-jun',number:15,x:83.9,y:41.3},
          {id:'song-min-kyu',number:17,x:24.1,y:29.1},
          {id:'hwang-in-beom',number:6,x:37.2,y:41.5},
          {id:'kim-bong-soo',number:8,x:50.7,y:44.6},
          {id:'lee-kang-in',number:19,x:80.4,y:27.1},
          {id:'son-heung-min',number:7,x:43.1,y:27.1},
          {id:'oh-se-hun',number:9,x:48.8,y:22.6}
        ],
        observations: [
          'Laterales a la altura de los mediocampistas; centrales escalonados por detrás.',
          'Son y Oh Se-hun muy próximos por dentro; observar el apoyo entre ambos.',
          'Song Min-kyu y Lee Kang-in dan referencias exteriores a distinta altura.'
        ]
      }
    }
  },
  // Append verified individual club appearances: {date,club,opponent,x,y,minutes,url,source,method}.
  // Do not fill with nominal positions; availability depends on the provider.
  club: {}
};
(() => {
  const k=window.ARG_REALITY?.opponents?.KOR;
  if(!k)return;
  const pages={
    '2026-11-17':'https://www.sofascore.com/es/football/match/qatar-south-korea/KUbsRVb',
    '2026-11-13':'https://www.sofascore.com/football/match/saudi-arabia-south-korea/KUbsJWb',
    '2026-10-06':'https://www.sofascore.com/football/match/south-korea-uzbekistan/yUbsKUb',
    '2026-10-02':'https://www.sofascore.com/football/match/south-korea-venezuela/xUbsKUb',
    '2026-09-28':'https://www.sofascore.com/football/match/south-korea-uruguay/AUbsKUb'
  };
  for(const [date,title] of [['2026-10-06','Corea del Sur 2–0 Uzbekistán'],['2026-10-02','Corea del Sur 0–0 Venezuela'],['2026-09-28','Corea del Sur 1–4 Uruguay']]){
    if(!k.matches.some(m=>m.date===date))k.matches.push({date,title,summary:'Amistoso previo. Consultar la ficha original para formación y acciones.',url:pages[date]});
  }
  for(const m of k.matches)if(pages[m.date])m.positionUrl=pages[m.date];
})();
