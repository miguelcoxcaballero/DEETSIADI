// Solo se guarda aquí la apariencia del acceso. Nunca datos de sesión, grupos ni archivos del tablón.
const loginCache='deetsiadi-acceso-v1';
// Diseño que acompaña a la página, para quien abre el acceso por primera vez en un dispositivo.
const builtLook=/*{{PORTADA}}*/null ?? window.deleResume?.portada;
let sharedLook=window.deleResume?.appearance;
if(sharedLook)delete window.deleResume.appearance;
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
  const visibility=['opacity','visibility','display','fill-opacity','stroke-opacity'];
  for(const node of svg.querySelectorAll('animate,animateMotion,animateTransform,animateColor,set,discard')){
    // Una entrada SVG puede partir de opacity="0". Conservar el estado final
    // de las apariciones locales, y el dibujo original si la animación se repite sin fin.
    const attribute=node.getAttribute('attributeName');
    if(visibility.includes(attribute)&&node.matches('animate[fill=freeze],set[fill=freeze]')&&
      !node.matches('[repeatCount=indefinite],[repeatDur=indefinite],[begin=indefinite]')){
      const end=node.getAttribute('values')?.split(';').filter(s=>s.trim()).at(-1)||node.getAttribute('to');
      // Algunos editores colocan la animación fuera del dibujo al que se refiere.
      const href=node.getAttribute('href')??node.getAttributeNS('http://www.w3.org/1999/xlink','href');
      const target=href===null?node.parentElement:href.startsWith('#')?xml.getElementById(href.slice(1)):null;
      if(end)target?.style?.setProperty(attribute,end);
    }
    node.remove();
  }
  const style=xml.createElementNS(svg.namespaceURI,'style');
  style.textContent=':root,:root *{animation-duration:0s!important;animation-delay:0s!important;animation-iteration-count:1!important;transition:none!important}';
  svg.append(style);
  return new Blob([new XMLSerializer().serializeToString(svg)],{type:file.type});
}
// acTL siempre precede a IDAT, pero puede haber bloques de metadatos de cualquier tamaño.
// Leer solo las cabeceras contiguas y saltar el contenido de cada bloque por su longitud.
async function animatedPNG(file){
  for(let offset=8;offset+8<=file.size;){
    const base=offset;
    const view=new DataView(await file.slice(base,base+4096).arrayBuffer());
    do{
      const type=view.getUint32(offset-base+4);
      if(type===0x6163544c)return true; // acTL
      if(type===0x49444154||type===0x49454e44)return false; // IDAT, IEND
      offset+=12+view.getUint32(offset-base);
    }while(offset-base+8<=view.byteLength);
  }
  return false;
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
        try{
          if(file.type==='image/png'&&!(await animatedPNG(file)))return;
          if(file.type==='image/webp'){
            const bytes=new Uint8Array(await file.slice(12,21).arrayBuffer());
            if(String.fromCharCode(...bytes.slice(0,4))!=='VP8X'||!(bytes[8]&2))return;
          }
        }catch{/* Si no se puede leer la cabecera, conservar un fotograma. */}
        if(host._dispose!==dispose||media.parentNode!==host)return;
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
  const host=sharedLook?.host??document.createElement('div');
  const motion=matchMedia('(prefers-reduced-motion: reduce)');
  const form=main.querySelector('form');
  const title=form.querySelector('h1'),sub=form.querySelector('p');
  const original={name:title.textContent,subtitle:sub.textContent};
  let reading=sharedLook?.reading??loginStore().catch(()=>null);
  let media,current,closed=false;
  const redraw=()=>drawBackground(host,media);
  host.id='loginBackground';
  if(host.parentNode!==main)main.prepend(host);
  motion.addEventListener('change',redraw);
  function paint(brand,keep=false){
    if(closed||!main.isConnected||current===brand)return;
    if(current){
      form.querySelector('.loginMark')?.remove();
      main.style.removeProperty('--loginColor');
      main.style.removeProperty('--loginInk');
      main.classList.remove('lightAction');
    }
    current=brand;
    const name=typeof brand.name==='string'&&brand.name.trim()&&brand.name.length<=50?brand.name:original.name;
    title.textContent=name;
    title.classList.toggle('longName',name.length>11);
    document.title=name;
    sub.textContent=typeof brand.subtitle==='string'&&brand.subtitle.length<=100?brand.subtitle:original.subtitle;
    sub.hidden=!sub.textContent.trim();
    // Sin logo, Firefox intentaría pedir /favicon.ico fuera de las imágenes permitidas.
    const icon=document.getElementById('loginIcon');
    if(icon&&icon.getAttribute('href')!==brand.logo)icon.href='data:,';
    if(typeof brand.logo==='string'&&/^data:image\/(png|webp|jpeg);base64,/.test(brand.logo)){
      const logo=new Image();
      logo.onload=()=>{if(icon&&!closed&&current===brand&&logo.isConnected)icon.href=logo.src};
      logo.onerror=()=>logo.remove();
      logo.alt='';logo.className='loginMark';logo.src=brand.logo;
      form.prepend(logo);
    }
    loginColors(main,brand);
    media=brand.media;
    const visible=!!media&&(!keep||!!host.firstChild);
    main.classList.toggle('withCover',visible);
    if(visible)main.dataset.align=['left','center','right'].includes(brand.align)?brand.align:'right';
    else delete main.dataset.align;
    if(keep)main.classList.toggle('illustrated',visible&&media.type==='image/svg+xml');
    else redraw();
  }
  // Al pasar a Google sigue el mismo dibujo, incluso si es un vídeo o una animación.
  if(sharedLook?.brand)paint(sharedLook.brand,sharedLook.reduced===motion.matches);
  sharedLook=null;
  // La portada incluida sigue disponible aunque el navegador no termine de leer el fondo.
  function fallback(){
    if(!builtLook||current||closed)return;
    const {svg,...brand}=builtLook;
    paint({...brand,media:svg?new Blob([svg],{type:'image/svg+xml'}):null});
  }
  const timer=builtLook?setTimeout(fallback,250):null;
  reading.then(cached=>{
    clearTimeout(timer);
    if(cached&&!cached.built)paint(cached);
    else fallback();
  }).catch(()=>{});
  return (transfer=false)=>{
    closed=true;
    clearTimeout(timer);
    motion.removeEventListener('change',redraw);
    if(!transfer)host._dispose?.();
    const next=transfer?{host,reading,brand:current,reduced:motion.matches}:null;
    media=reading=current=null;
    return next;
  };
}
