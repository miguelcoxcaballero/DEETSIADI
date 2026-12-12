// Axonometría desde la entrada. Proporciones de las plantas P0 a P4 de la UPV.
// https://www.upv.es/entidades/etsiadi/localizacion-y-planos/
// Alzados de referencia: https://www.upv.es/plano/imagenes/V_7BG.jpg y V_7EG.jpg
function escuela(canvas) {
  const c=canvas.getContext('2d');
  c.scale(2,2);
  const tinta='#27567c', luz='#f3fbff', sombra='#b2daf1', cristal='#93c4e6';
  function punto([x,y,z]) { return [317+x*0.96+y*0.575, 542+x*0.306-y*0.419-z]; }
  function linea(vertices, relleno, grosor=0.9, color=tinta) {
    c.beginPath();
    for(const v of vertices) c.lineTo(...punto(v));
    if(relleno) { c.closePath(); c.fillStyle=relleno; c.fill(); }
    c.lineWidth=grosor; c.strokeStyle=color; c.stroke();
  }
  function plano(x,y,z,a,b,color,grosor) {
    linea([[x,y,z],[x+a,y,z],[x+a,y+b,z],[x,y+b,z]],color,grosor);
  }
  function pared(x,y,z,a,b,h,color,grosor) {
    linea([[x,y,z],[x+a,y+b,z],[x+a,y+b,z+h],[x,y,z+h]],color,grosor);
  }
  function cuerpo(x,y,z,a,b,h) {
    pared(x,y,z,a,0,h,luz,1.5);
    pared(x+a,y,z,0,b,h,sombra,1.5);
    plano(x,y,z+h,a,b,'#e1f4ff',1.4);
  }
  function huecos(x,y,z,n,pisos,ancho,lado,vidrio=false) {
    const A=lado?0:1, B=lado?1:0;
    for(let i=0;i<n;i++) for(let j=0;j<pisos;j++) {
      const paso=ancho/n;
      const margen=vidrio?1.1:2.55;
      const a=paso-2*margen;
      const X=x+A*(i*paso+margen),Y=y+B*(i*paso+margen);
      const Z=z+j*35+margen;
      const alto=35-2*margen;
      const coord=(d,h)=>[X+A*d,Y+B*d,Z+h];
      pared(X,Y,Z,a*A,a*B,alto,vidrio?'#7bacca':lado?'#6395bc':'#729fc2');
      linea([coord(0,0),coord(2,2),coord(2,alto),coord(0,alto)],tinta,0.5);
      const barras=vidrio?[.18,.27,.68,.85]:[.25,.5,.75];
      for(const h of barras) linea([coord(2,h*alto),coord(a,h*alto)],null,.7,'#c7e9fc');
      if(vidrio) {
        for(const d of [a/3,a*2/3]) linea([coord(d,0),coord(d,alto)],null,.6);
      } else {
        for(const d of [a*.20,a*.80]) linea([coord(d,alto*.25),coord(d,alto*.75)],null,.7,luz);
        if(lado && (i*3+j*5)%11<2) {
          const d=a*.20, p=coord(d,alto*.24), q=coord(a-d,alto*.24);
          p[0]+=5;p[1]+=3;q[0]+=5;q[1]+=3;
          linea([coord(d,alto*.5),coord(a-d,alto*.5),q,p],luz,.9);
        }
      }
    }
  }
  function testero(x,z,pisos,sur) {
    // Tres paños y un extremo ciego en las testas de las alas.
    const anchos=sur?[37,34,32,51]:[51,32,34,37];
    let inicio=x;
    for(const ancho of anchos) {
      if(ancho!==37) huecos(inicio,0,z,1,pisos,ancho,false);
      inicio+=ancho;
    }
  }
  function acceso() {
    // La fachada de hormigón pasa por delante de ambas alas.
    const ancho=208;
    const fondo=31;
    const alto=55;
    const cornisa=73;
    cuerpo(-271,-13,0,167,94,cornisa);
    pared(-104,-13,0,0,fondo,alto,'#719dbb');
    pared(-104,18,0,ancho,0,alto,'#39698d');
    for(let i=0;i<7;i++) {
      const x=-104+ancho*i/7;
      pared(x,18,0,2.4,0,alto,'#b8d7e9');
      linea([[x+16,18,0],[x+16,18,28]],null,.85,luz);
    }
    for(const z of [8,25,32,42,50]) linea([[-104,18,z],[104,18,z]],null,1,sombra);
    for(let i=0;i<9;i++) plano(-104,-19+i*4,i*.8,ancho,4,luz,.75);
    plano(-104,-13,alto,ancho,fondo,'#80a6bd');
    cuerpo(104,-13,0,167,94,cornisa);
    pared(-104,-13,alto,ancho,0,cornisa-alto,luz);
    plano(-271,-13,cornisa,542,94,'#e1f4ff',1.45);
    plano(-267,-9,cornisa,534,86,'#c7e0f0');
    plano(-265,-7,cornisa,530,82,'#e1f4ff');
    for(let i=1;i<6;i++) {
      const z=cornisa*i/6;
      for(const x of [-271,104]) linea([[x,-13,z],[x+167,-13,z]],null,.52,'#93b7cc');
      linea([[271,-13,z],[271,81,z]],null,.52,'#93b7cc');
    }
    for(const x of [-221,-190,-159]) pared(x,-13,22,3,0,20,'#386680');
    for(const y of [5,48]) {
      pared(271,y,44,0,18,14,'#547fa3');
      linea([[271,y,50],[271,y+18,50]],null,.85,luz);
    }
    for(const y of [30,39,48]) pared(271,y,13,0,7,10,'#749dbb');
    linea([[-104,-13,0],[-104,-13,alto],[104,-13,alto],[104,-13,0]],null,2.2);
  }
  function ala(x,sur) {
    const pisos=sur?5:4;
    const cota=pisos*35+3;
    cuerpo(x,0,0,154,590,cota);
    testero(x,0,pisos,sur);
    huecos(x+154,0,0,20,pisos,590,true);
    plano(x+4,4,cota,146,582,'#c7e9f8');
    plano(x+8,8,cota,138,574,'#d9f0fc');
    if(!sur) {
      // La planta cuarta del ala norte ocupa solo el extremo delantero.
      for(let i=0;i<9;i++) plano(x+18+i*13,200,cota,10,360,'#c6e5f6',.4);
      cuerpo(x,0,cota,154,184,35);
      testero(x,cota,1,sur);
      huecos(x+154,0,cota,6,1,184,true);
      plano(x+4,4,178,146,176,'#d9f0fc');
      // Planetario junto a la fachada del Trinquet.
      cuerpo(x+26,502,cota,62,60,14);
      const [u,v]=punto([x+57,532,cota+14]);
      c.beginPath(); c.arc(u,v,23,Math.PI,0); c.ellipse(u,v,23,10,0,0,Math.PI);
      c.fillStyle=luz; c.fill(); c.stroke();
    } else {
      cuerpo(x+82,510,cota,44,48,9);
    }
    cuerpo(x+82,28,178,44,48,9);
  }
  c.lineJoin='round';
  c.globalAlpha=.48;
  for(const x of [-258,-104,104,258]) linea([[x,-90,0],[x,678,0]],null,.8);
  for(const y of [0,266,590]) linea([[-332,y,0],[337,y,0]],null,.8);
  c.globalAlpha=1;
  plano(-308,-55,0,615,681,'#d9edf9',.65);
  plano(-258,0,0,516,590,'#c6e7f5');
  plano(-92,94,0,184,164,'#acd5d9');
  ala(-258,false);
  cuerpo(-104,264,0,208,29,141);
  huecos(-104,264,0,7,4,208,false,true);
  ala(104,true);
  acceso();
  for(const [x,y,texto] of [[-210,135,'7E'],[184,246,'7B']]) {
    const [u,v]=punto([x,y,180]);
    c.fillStyle=tinta; c.lineWidth=1.2;
    c.beginPath(); c.arc(u,v,3,0,Math.PI*2); c.fill();
    c.beginPath(); c.moveTo(u,v); c.lineTo(u,v-54); c.lineTo(u+14,v-64); c.stroke();
    c.font='bold 23px monospace'; c.lineWidth=6; c.strokeStyle='#d9f0fc';
    c.strokeText(texto,u+18,v-59); c.fillText(texto,u+18,v-59); c.strokeStyle=tinta;
  }
}
