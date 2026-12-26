// Solo se guarda aquí la apariencia del acceso. Nunca datos de sesión, grupos ni archivos del tablón.
const loginCache='deetsiadi-acceso-v1';
// Diseño que acompaña a la página, para quien abre el acceso por primera vez en un dispositivo.
const builtLook=/*{{PORTADA}}*/null ?? window.deleResume?.portada;
async function firstLook(){
  const cached=await loginStore().catch(()=>null);
  // Solo la personalización guardada por el equipo prevalece sobre la portada actual.
  if(cached&&!cached.built)return cached;
  if(!builtLook)return null;
  const {svg,type,...brand}=builtLook;
  return {...brand,media:svg?new Blob([svg],{type:'image/svg+xml'}):null};
}
async function loginStore(value){
  const cache=await caches.open(loginCache);
  const url=new URL('/.login-appearance',location.origin);
  if(value){
    const assets=new FormData();
    const {media,...brand}=value;
    assets.append('brand',JSON.stringify(brand));
    if(media)assets.append('media',media,'background');
    await cache.put(url,new Response(assets));
    return;
  }
  const response=await cache.match(url);
  if(!response)return null;
  const assets=await response.formData();
  const media=assets.get('media');
  return {...JSON.parse(assets.get('brand')),media:media instanceof Blob&&media.size?media:null};
}
// Una ilustración puede empezar transparente. Mostrar su composición estática
// en vez de congelar el primer fotograma de la animación de entrada.
async function stillSVG(file){
  const text=await file.text();
  if(!/@(?:-webkit-)?keyframes|<(?:[\w.-]+:)?(?:animate\w*|set|discard)\b/i.test(text))return file;
  const xml=new DOMParser().parseFromString(text,'image/svg+xml');
  const svg=xml.documentElement;
  if(svg.localName!=='svg'||svg.namespaceURI!=='http://www.w3.org/2000/svg')return file;
  for(const node of svg.querySelectorAll('animate,animateMotion,animateTransform,animateColor,set,discard'))node.remove();
  const style=xml.createElementNS(svg.namespaceURI,'style');
  style.textContent=':root,:root *{animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition:none!important}';
  svg.append(style);
  return new Blob([new XMLSerializer().serializeToString(svg)],{type:file.type});
}
function drawBackground(host,file){
  host._dispose?.();
  host.replaceChildren();
  host.parentElement.classList.toggle('illustrated',file?.type==='image/svg+xml');
  if(!file)return;
  // Los SVG se muestran como imágenes aisladas. Nunca se inserta su HTML en la página.
  const video=file.type.startsWith('video/');
  const svg=file.type==='image/svg+xml';
  const media=document.createElement(video?'video':'img');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let url,timer;
  if(video){
    media.muted=true;
    media.playsInline=true;
    media.setAttribute('muted','');
    media.preload='auto';
    if(!reduced)media.onplaying=()=>{timer??=setTimeout(()=>media.pause(),5000)};
  }else{
    media.alt='';
    if(['image/gif','image/webp','image/png'].includes(file.type)){
      media.onload=async()=>{
        if(file.type!=='image/gif'){
          const bytes=new Uint8Array(await file.slice(0,65536).arrayBuffer());
          if(media.parentNode!==host)return;
          if(file.type==='image/webp'&&!(String.fromCharCode(...bytes.slice(12,16))==='VP8X'&&(bytes[20]&2)))return;
          if(file.type==='image/png'){
            const chunks=new DataView(bytes.buffer);
            let animated=false;
            for(let i=8;i+8<=bytes.length;i+=12+chunks.getUint32(i)){
              const kind=chunks.getUint32(i+4);
              if(kind===0x6163544c){animated=true;break} // acTL
              if(kind===0x49444154)break; // IDAT
            }
            if(!animated)return;
          }
        }
        // Un fondo animado termina su entrada sin controles sobre el formulario.
        const freeze=()=>{
          if(!media.naturalWidth||media.parentNode!==host)return;
          const frame=document.createElement('canvas');
          const ratio=Math.min(1,2560/Math.max(media.naturalWidth,media.naturalHeight));
          frame.width=Math.max(1,Math.round(media.naturalWidth*ratio));
          frame.height=Math.max(1,Math.round(media.naturalHeight*ratio));
          frame.setAttribute('aria-hidden','true');
          const context=frame.getContext('2d');
          if(!context){media.onerror();return}
          context.drawImage(media,0,0,frame.width,frame.height);
          media.replaceWith(frame);
          host._dispose();
        };
        if(reduced)freeze();else timer=setTimeout(freeze,5000);
      };
    }
  }
  const dispose=host._dispose=()=>{
    clearTimeout(timer);
    media.onload=media.onplaying=media.onerror=null;
    if(video)media.pause();
    if(url)URL.revokeObjectURL(url);
    host._dispose=null;
  };
  media.onerror=()=>{
    if(media.parentNode!==host)return;
    // Un archivo ilegible no debe reservar una columna vacía en el acceso.
    host._dispose();
    media.remove();
    host.parentElement.classList.remove('illustrated','withCover');
  };
  host.append(media);
  const show=blob=>{
    if(host._dispose!==dispose)return;
    url=URL.createObjectURL(blob);
    media.src=url;
    if(video&&!reduced)media.play().catch(()=>{});
  };
  if(svg&&reduced)stillSVG(file).then(show).catch(()=>media.onerror?.());
  else show(file);
}
function loginColors(main,{accent,ink}){
  const valid=value=>typeof value==='string'&&/^#[a-f0-9]{6}$/i.test(value);
  if(!valid(accent))return;
  const light=hex=>{
    const [r,g,b]=hex.slice(1).match(/../g).map(c=>parseInt(c,16)/255)
      .map(c=>c<=.04045?c/12.92:((c+.055)/1.055)**2.4);
    return .2126*r+.7152*g+.0722*b+.05;
  };
  // Conserva la marca y comprueba el contraste incluso con apariencias antiguas.
  const bg=light(accent),fg=valid(ink)?light(ink):0;
  if(!fg||Math.max(bg,fg)/Math.min(bg,fg)<4.5)ink=1.05/bg>=4.5?'#fff':'#000';
  main.style.setProperty('--loginColor',accent);
  main.style.setProperty('--loginInk',ink);
  main.classList.toggle('lightAction',1.05/bg<3);
}
function showLogin(){
  const main=document.querySelector('main');
  const host=document.createElement('div');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  let redraw;
  host.id='loginBackground';
  main.prepend(host);
  firstLook().then(brand=>{
    if(!main.isConnected||!brand)return;
    if(typeof brand.name==='string'&&brand.name.trim()&&brand.name.length<=50){
      const title=main.querySelector('h1');
      title.textContent=brand.name;
      title.classList.toggle('longName',brand.name.length>11);
      document.title=brand.name;
    }
    if(typeof brand.subtitle==='string'&&brand.subtitle.length<=100){
      const sub=main.querySelector('form > p');
      sub.textContent=brand.subtitle;
      sub.hidden=!brand.subtitle.trim();
    }
    if(typeof brand.logo==='string'&&/^data:image\/(png|webp|jpeg);base64,/.test(brand.logo)){
      const logo=new Image();
      logo.onerror=()=>logo.remove();
      logo.alt='';logo.className='loginMark';logo.src=brand.logo;
      main.querySelector('form').prepend(logo);
    }
    loginColors(main,brand);
    if(brand.media){
      main.classList.add('withCover');
      main.dataset.align=['left','center','right'].includes(brand.align)?brand.align:'right';
      redraw=()=>drawBackground(host,brand.media);
      motion.addEventListener('change',redraw);
      redraw();
    }
  }).catch(()=>{});
  return ()=>{
    if(redraw)motion.removeEventListener('change',redraw);
    host._dispose?.();
  };
}
