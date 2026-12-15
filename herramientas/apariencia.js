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
  if(!file)return;
  const url=URL.createObjectURL(file);
  const video=file.type.startsWith('video/');
  let animated=video||file.type==='image/gif'||file.type==='image/webp';
  const media=document.createElement(video?'video':'img');
  const reduced=matchMedia('(prefers-reduced-motion: reduce)');
  if(video){
    media.loop=true;media.muted=true;media.playsInline=true;
    media.setAttribute('muted','');
  }else media.alt='';
  media.src=url;
  host.append(media);
  let frame,paused=reduced.matches;
  const toggle=document.createElement('button');
  toggle.type='button';
  toggle.className='pauseCover';
  toggle.hidden=!video&&file.type!=='image/gif';
  if(file.type==='image/webp'){
    file.slice(0,21).arrayBuffer().then(buffer=>{
      const bytes=new Uint8Array(buffer);
      animated=String.fromCharCode(...bytes.slice(12,16))==='VP8X'&&!!(bytes[20]&2);
      toggle.hidden=!animated;
      if(!animated){
        frame?.remove();
        media.hidden=false;
      }
    }).catch(()=>{});
  }
  function paint(){
    toggle.textContent=paused?'Reproducir':'Pausar';
    toggle.setAttribute('aria-label',toggle.textContent+' fondo');
    if(video){
      if(paused)media.pause();
      else media.play().catch(()=>{paused=true;toggle.textContent='Reproducir';toggle.setAttribute('aria-label','Reproducir fondo')});
    }else if(animated&&media.naturalWidth){
      if(paused&&!frame){
        frame=document.createElement('canvas');
        const ratio=Math.min(1,1920/Math.max(media.naturalWidth,media.naturalHeight));
        frame.width=media.naturalWidth*ratio;frame.height=media.naturalHeight*ratio;
        frame.getContext('2d').drawImage(media,0,0,frame.width,frame.height);
        host.prepend(frame);
      }
      media.hidden=paused;
      if(frame)frame.hidden=!paused;
    }
  }
  media.onload=paint;
  toggle.onclick=()=>{paused=!paused;paint()};
  if(animated)host.append(toggle);
  paint();
  host._dispose=()=>{if(video)media.pause();URL.revokeObjectURL(url);host._dispose=null;};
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
