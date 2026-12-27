// Observaciones públicas documentadas. Las escenas son esquemáticas, no tracking ni vídeo.
{
 const kfa=id=>'https://www.kfa.or.kr/layer_popup/popup_live.php?act=news_tv_detail&div_code=news&idx='+id;
 const jfa=id=>'https://www.jfa.jp/eng/national_team_2026/news/'+id+'/';
 const korEcu=kfa(28322),korUzb=kfa(28354),korVen=kfa(28341),korSau=kfa(28434),korQat=kfa(28452),jpnBra='https://www.jfa.jp/eng/national_team/mens_all_2026/news/00037032/',jpnPar=jfa('00037051');
 window.ARG_RIVAL_SCOUT={
  KOR:{
   brief:[
    {title:'Dos delanteros',text:'Son acompañó a Oh Hyeon-gyu ante Arabia Saudita y a Oh Se-hun ante Catar; ambos onces iniciales fueron 4-4-2.',url:kfa(28451)},
    {title:'Presión alta',text:'Ante Catar recuperó arriba y generó ocasiones tras el robo; también presionó inmediatamente tras pérdida ante Ecuador.',url:korQat},
    {title:'Centro y remate',text:'Song Min-kyu asistió de centro a Oh Se-hun, de cabeza, ante Uzbekistán y Catar. Fueron acciones de juego abierto.',url:korUzb,more:korQat},
    {title:'Defensa de transiciones',text:'Uruguay le hizo daño con ataques rápidos; Arabia Saudita marcó tras una ruptura y pase desde banda.',url:kfa(28332),more:korSau}
   ],
   setpiece:{
    pattern:'En cinco partidos (28/09–17/11): 19 córners, 3 remates y 0 goles. El patrón más claro es el pie cambiado: Lee Kang-in desde la derecha, Son principalmente desde la izquierda. Son también marcó de tiro libre ante Ecuador y Uzbekistán. No se presupone un movimiento fijo de los saltadores.',
    takers:'Córners: Lee Kang-in 10 (todos desde la derecha); Son 7 (6 desde la izquierda); Lee Dong-gyeong y Eom Ji-sung, uno cada uno. Tiros libres: Son 6, Lee Kang-in 2, Lee Dong-gyeong 1.',
    targets:'Son, Kim Min-jae (190 cm) y Oh Hyeon-gyu (185 cm): un remate cada uno tras córner. Son: 3 remates y 1 gol tras tiros libres de la muestra. Oh Hyeon-gyu tuvo un gol anulado de córner ante Venezuela.',
    plays:[
     {id:'kor-son-ecu',label:'24/09 · Ecuador · 58′',side:'A favor',title:'Son · tiro libre directo',outcome:'Gol',description:'Son ejecutó con derecha desde fuera del área y convirtió con un remate con efecto.',url:korEcu,scene:'direct',kicker:'Son',steps:['Falta directa','Son remata de derecha','Gol']},
     {id:'kor-son-uzb',label:'06/10 · Uzbekistán · 6′',side:'A favor',title:'Son · repetición del tiro libre',outcome:'Gol',description:'Son recibió la falta y pateó directamente con derecha. Segundo gol de tiro libre directo documentado del ciclo.',url:korUzb,scene:'direct',kicker:'Son',steps:['Falta sobre Son','Son ejecuta de derecha','Gol']},
     {id:'kor-lee-qat',label:'17/11 · Catar · 16′',side:'A favor',title:'Lee Kang-in · tiro libre',outcome:'Atajado',description:'Lee Kang-in ejecutó de zurda frente al arco, superó la barrera y Salah Zakaria desvió el disparo.',url:korQat,scene:'save',kicker:'Lee Kang-in',keeper:'S. Zakaria',steps:['Falta frontal','Lee Kang-in remata de izquierda','Atajada']},
     {id:'kor-ven-corner',label:'02/10 · Venezuela · 45′+',side:'A favor',title:'Córner · Oh Hyeon-gyu',outcome:'Anulado',description:'Oh Hyeon-gyu envió el balón a la red tras un córner, pero se sancionó una falta al arquero. No consta lanzador, zona ni tipo de remate en la crónica.',url:korVen,scene:'sequence',steps:['Córner','Oh Hyeon-gyu · balón a la red','Falta al arquero · anulado']},
     {id:'kor-sau-corner',label:'13/11 · Arabia Saudita · 59′',side:'En contra',title:'Córner concedido · Al Amri',outcome:'Gol rival',description:'Abdulelah Al Amri anotó de cabeza en un córner. La crónica federativa no precisa lado, ejecutante ni organización defensiva.',url:korSau,scene:'sequence',steps:['Córner de Arabia Saudita','Al Amri · cabezazo','Gol rival']}
    ]
   }
  },
  JPN:{
   brief:[
    {title:'Estructura inicial',text:'Japón inició los dos amistosos de noviembre en 4-2-3-1; cambió diez titulares entre Brasil y Paraguay.',url:jpnPar},
    {title:'Presión y altura',text:'Ante Brasil adelantó la línea defensiva y presionó para recuperar en zonas altas.',url:jpnBra},
    {title:'Ataque por banda',text:'Ante Brasil, Nakano desbordó por derecha; Kubo dejó pasar el centro bajo y Nakamura definió en el segundo palo.',url:jpnBra},
    {title:'Bloque compacto',text:'Ante Paraguay circuló mucho en campo rival, pero sufrió pérdidas al abrir hacia las bandas y creó poco ante el bloque bajo.',url:jpnPar}
   ],
   setpiece:{
    pattern:'En noviembre, Japón recibió dos goles de córner desde la izquierda ante Paraguay y otro tras un córner ante Brasil. A favor, Kubo ejecutó una falta directa que generó un rebote finalizado de cabeza por Fukuda. Evidencia del ciclo Moriyasu, no del nuevo entrenador.',
    takers:'Takefusa Kubo: tiro libre directo observado ante Paraguay. No hay lanzador habitual de córners confirmado con esta muestra.',
    targets:'Shio Fukuda: cabezazo tras el rechazo del arquero. Los rematadores de córners propios aún no están documentados.',
    plays:[
     {id:'jpn-par-rebound',label:'17/11 · Paraguay · 85′',side:'A favor',title:'Kubo → rebote → Fukuda',outcome:'Gol',description:'Kubo pateó desde fuera del área, a la izquierda del centro; el arquero rechazó su disparo hacia el ángulo izquierdo y Fukuda cabeceó el rebote.',url:jpnPar,scene:'rebound',kicker:'Kubo',receiver:'Fukuda',steps:['Tiro libre de Kubo','Rechazo del arquero','Fukuda · gol de cabeza']},
     {id:'jpn-par-caceres',label:'17/11 · Paraguay · 2′',side:'En contra',title:'Córner izquierdo · Cáceres',outcome:'Gol rival',description:'Juan José Cáceres llegó desde fuera del área y convirtió de volea. La fuente no detalla el lanzador ni el recorrido completo.',url:jpnPar,scene:'corner-run',receiver:'Cáceres',steps:['Córner desde la izquierda','Cáceres llega desde fuera del área','Volea · gol rival']},
     {id:'jpn-par-gomez',label:'17/11 · Paraguay · 40′',side:'En contra',title:'Córner izquierdo · Gómez',outcome:'Gol rival',description:'Gustavo Gómez anotó tras otro córner desde la izquierda; no consta el gesto de remate ni el recorrido exacto.',url:jpnPar,scene:'corner',receiver:'Gómez',steps:['Córner desde la izquierda','Gustavo Gómez · remate','Gol rival']},
     {id:'jpn-bra-vini',label:'14/11 · Brasil · 75′',side:'En contra',title:'Segunda acción tras córner',outcome:'Gol rival',description:'Tras un córner, Vinícius condujo hacia el borde derecho del área, alejándose del arco, y remató al poste antes de que entrara.',url:jpnBra,scene:'sequence',steps:['Córner de Brasil','Vinícius conduce hacia el borde derecho','Remate al poste y gol']}
    ]
   }
  }
 };
}
