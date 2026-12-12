// Axonometría desde la entrada. Proporciones de las plantas P0 a P4 de la UPV.
// https://www.upv.es/entidades/etsiadi/localizacion-y-planos/
function escuela(canvas) {
  const c=canvas.getContext('2d');
  c.scale(2,2);
  const tinta='#27567c', luz='#f3fbff', sombra='#b2daf1', cristal='#93c4e6';
  function punto([x,y,z]) { return [342+x*0.96+y*0.59, 578+x*0.31-y*0.51-z]; }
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
      const margen=vidrio?0.9:2.1;
      const a=paso-2*margen;
      const X=x+A*(i*paso+margen),Y=y+B*(i*paso+margen);
      const Z=z+j*35+margen;
      const alto=35-2*margen;
      const coord=(d,h)=>[X+A*d,Y+B*d,Z+h];
      pared(X,Y,Z,a*A,a*B,alto,lado?'#79b3d9':cristal);
      linea([coord(0,0),coord(2,2),coord(2,alto),coord(0,alto)],tinta,0.5);
      for(const h of [0.26,0.7]) linea([coord(2,h*alto),coord(a,h*alto)],null,.75);
      if(vidrio) {
        for(const d of [a/3,a*2/3]) linea([coord(d,0),coord(d,alto)],null,.65);
      } else {
        const d=a*.23, p=coord(d,9), q=coord(a-d,9);
        p[0]+=B*4;p[1]+=3;q[0]+=B*4;q[1]+=3;
        linea([coord(d,18),coord(a-d,18),q,p],(i+j)%4===1?luz:'#cdeafa',.8);
      }
    }
  }
  function ala(x,sur) {
    const pisos=sur?5:4;
    const cota=pisos*35+3;
    cuerpo(x,0,0,154,590,cota);
    huecos(x,0,0,5,pisos,154,false);
    huecos(x+154,0,0,18,pisos,590,true);
    plano(x+4,4,cota,146,582,'#c7e9f8');
    plano(x+8,8,cota,138,574,'#d9f0fc');
    if(!sur) {
      // La planta cuarta del ala norte ocupa solo el extremo delantero.
      for(let i=0;i<9;i++) plano(x+18+i*13,200,cota,10,360,'#c6e5f6',.4);
      cuerpo(x,0,cota,154,184,35);
      huecos(x,0,cota,5,1,154,false);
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
  plano(-258,0,0,516,590,'#c6e7f5');
  plano(-92,94,0,184,164,'#acd5d9');
  ala(-258,false);
  cuerpo(-104,264,0,208,29,141);
  huecos(-104,264,0,7,4,208,false,true);
  ala(104,true);
  cuerpo(-271,-13,0,167,94,71);
  huecos(-271,-13,0,5,2,167,false);
  cuerpo(-104,18,0,208,73,43);
  huecos(-104,18,0,10,1,208,false,true);
  for(let i=0;i<8;i++) plano(-104,-16+i*4,i,208,4,luz,.75);
  cuerpo(-104,-13,39,208,32,5);
  cuerpo(104,-13,0,167,94,71);
  huecos(104,-13,0,5,2,167,false);
  huecos(271,-13,0,3,2,94,true);
  for(const [x,y,texto] of [[-210,135,'7E'],[184,246,'7B']]) {
    const [u,v]=punto([x,y,180]);
    c.fillStyle=tinta; c.lineWidth=1.2;
    c.beginPath(); c.arc(u,v,3,0,Math.PI*2); c.fill();
    c.beginPath(); c.moveTo(u,v); c.lineTo(u,v-54); c.lineTo(u+14,v-64); c.stroke();
    c.font='bold 23px monospace'; c.lineWidth=6; c.strokeStyle='#d9f0fc';
    c.strokeText(texto,u+18,v-59); c.fillText(texto,u+18,v-59); c.strokeStyle=tinta;
  }
}
