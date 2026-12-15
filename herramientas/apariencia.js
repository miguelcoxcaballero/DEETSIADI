// Solo se guarda aquí la apariencia del acceso. Nunca datos de sesión, grupos ni archivos del tablón.
const loginCache='deetsiadi-acceso-v1';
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
  return {...JSON.parse(assets.get('brand')),media:assets.get('media')};
}
function drawBackground(host,file){
  host._dispose?.();
  host.replaceChildren();
  host.parentElement.classList.toggle('illustrated',file?.type==='image/svg+xml');
  if(!file)return;
  // Los SVG se muestran como imágenes aisladas. Nunca se inserta su HTML en la página.
  const url=URL.createObjectURL(file);
  const video=file.type.startsWith('video/');
  const media=document.createElement(video?'video':'img');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)').matches;
  let timer;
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
          frame.width=media.naturalWidth*ratio;frame.height=media.naturalHeight*ratio;
          frame.getContext('2d').drawImage(media,0,0,frame.width,frame.height);
          media.replaceWith(frame);
        };
        if(reduced)freeze();else timer=setTimeout(freeze,5000);
      };
    }
  }
  media.src=url;
  host.append(media);
  if(video&&!reduced)media.play().catch(()=>{});
  host._dispose=()=>{
    clearTimeout(timer);
    media.onload=media.onplaying=null;
    if(video)media.pause();
    URL.revokeObjectURL(url);
    host._dispose=null;
  };
}
function showLogin(){
  const main=document.querySelector('main');
  const host=document.createElement('div');
  host.id='loginBackground';
  main.prepend(host);
  loginStore().then(brand=>{
    if(!main.isConnected||!brand)return;
    main.querySelector('h1').textContent=brand.name;
    main.querySelector('h1').classList.toggle('longName',brand.name.length>11);
    document.title=brand.name;
    const sub=main.querySelector('form > p');
    sub.textContent=brand.subtitle;
    sub.hidden=!brand.subtitle;
    if(brand.logo&&/^data:image\/(png|webp|jpeg);base64,/.test(brand.logo)){
      const logo=new Image();
      logo.alt='';logo.className='loginMark';logo.src=brand.logo;
      main.querySelector('form').prepend(logo);
    }
    main.style.setProperty('--loginColor',brand.accent);
    main.style.setProperty('--loginInk',brand.ink);
    if(brand.media){
      main.classList.add('withCover');
      main.dataset.align=brand.align;
      drawBackground(host,brand.media);
    }
  }).catch(()=>{});
  return ()=>host._dispose?.();
}
