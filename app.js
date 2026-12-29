import {grid,build,binarySTL} from './model.js'
import {viewer} from './viewer.js'
const $=id=>document.getElementById(id)
const icons={
  plus:'M5 12h14M12 5v14',minus:'M5 12h14',
  help:'M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0M9.3 9a2.8 2.8 0 1 1 4.1 2.5q-1.4.7-1.4 2.5M12 17h.01',
  cube:'M12 2 3 7v10l9 5 9-5V7ZM3 7l9 5 9-5M12 12v10',
  expand:'M8 4H4v4m12-4h4v4M4 16v4h4m12-4v4h-4',
  home:'M9 3H5a2 2 0 0 0-2 2v4m12-6h4a2 2 0 0 1 2 2v4M3 15v4a2 2 0 0 0 2 2h4m6 0h4a2 2 0 0 0 2-2v-4M15 12a3 3 0 1 1-6 0 3 3 0 0 1 6 0',
  sun:'M17 12a5 5 0 1 1-10 0 5 5 0 0 1 10 0M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.3 1.3m11.4 11.4L19 19M5 19l1.3-1.3M17.7 6.3 19 5',
  image:'M13 4H5a2 2 0 0 0-2 2v13a2 2 0 0 0 2 2h13a2 2 0 0 0 2-2v-8M3 17l5-5 4 4 3-3 5 5M10 8a1 1 0 1 1-2 0 1 1 0 0 1 2 0M19 2v6m-3-3h6',
  link:'M10 13a5 5 0 0 0 7.5.5l3-3a5 5 0 0 0-7-7L12 5M14 11a5 5 0 0 0-7.5-.5l-3 3a5 5 0 0 0 7 7L12 19',
  broken:'M17 13.5l3-3a5 5 0 0 0-7-7L11.5 5M7 10.5l-3 3a5 5 0 0 0 7 7l1.5-1.5M4 4l16 16',
  down:'M6 9l6 6 6-6',x:'M5 5l14 14M19 5 5 19',
  download:'M12 3v12m-5-5 5 5 5-5M4 15v4a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-4',
  share:'M12 15V2m-4 4 4-4 4 4M7 10H4v11h16V10h-3'
}
function icon(el,name){
  el.innerHTML='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+icons[name]+'"/></svg>'
}
document.querySelectorAll('[data-icon]').forEach(i=>icon(i,i.dataset.icon))
const fmt=n=>n.toLocaleString('ru-RU',{maximumFractionDigits:2})
const mb=n=>fmt(Math.ceil(n/100000)/10)+' МБ'
let timed
function toast(s){
  clearTimeout(timed)
  $('toast').textContent=s
  $('toast').hidden=false
  timed=setTimeout(()=>$('toast').hidden=true,4400)
}

const view=$('view')
const scene=viewer(view)
view.addEventListener('webglcontextlost',e=>{e.preventDefault();toast('Восстанавливаем 3D-просмотр…')})
view.addEventListener('webglcontextrestored',()=>scene.restore?.())
$('home').onclick=()=>scene.home()
$('plus').onclick=()=>scene.magnify(1.2)
$('minus').onclick=()=>scene.magnify(1/1.2)
$('expand').onclick=()=>{
  const full=$('stage').classList.toggle('full')
  document.body.style.overflow=full?'hidden':''
  icon($('expand').firstElementChild,full?'x':'expand')
  $('expand').ariaLabel=full?'Закрыть просмотр':'Развернуть просмотр'
}
document.addEventListener('keydown',e=>{
  if(e.key==='Escape' && $('stage').classList.contains('full')) $('expand').click()
})
$('light').onchange=()=>scene.lighting($('light').checked)
const defaults={w:120,h:80,min:.8,max:3,rim:3,contrast:110,quality:3,angle:90,smooth:true,invert:false,shape:'flat'}
let p={...defaults}, linked=true, photo, originalURL, ratio=1.5, serial=0, busy=false, drawing, invalid=''
const numbers=['w','h','min','max','rim']
function syncNumbers(){for(const id of numbers) $(id).value=fmt(p[id])}
function validate(){
  if(!numbers.every(id=>Number.isFinite(p[id]))) return 'Введите число в каждое поле'
  if(p.w<10||p.h<10||p.w>500||p.h>500)return 'Ширина и высота должны быть от 10 до 500 мм'
  if(p.min<.2||p.max>10||p.min>=p.max)return 'Толщина от 0,2 до 10 мм. Тёмные зоны должны быть толще светлых.'
  if(p.rim<0 || (p.rim>0 && p.rim<.1) || p.rim*2+1>=Math.min(p.h,p.shape==='tube'?Infinity:p.w))return 'Уменьшите рамку или задайте 0 мм для печати без неё'
  if(p.shape==='in' && p.w/(p.angle*Math.PI/180)<=p.max+1)return 'Увеличьте ширину или уменьшите толщину для этой дуги'
  return ''
}
function pixels(config,preview){
  const {nx,ny,ring}=grid(config,preview)
  const c=document.createElement('canvas')
  c.width=nx+(ring?0:1);c.height=ny+1
  const ctx=c.getContext('2d',{alpha:false})
  ctx.fillStyle='white';ctx.fillRect(0,0,c.width,c.height)
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(photo,0,0,c.width,c.height)
  const rgba=ctx.getImageData(0,0,c.width,c.height).data
  c.width=1
  return rgba
}
function update(){
  invalid=validate()
  $('save').disabled=!photo||busy
  $('size').textContent=invalid||busy?'':mb(grid(p).faces*50+84)
  $('diameter').hidden=p.shape!=='tube'||!!invalid
  $('diameter').textContent='Внутренний диаметр — '+fmt(p.w/Math.PI)+' мм'
  cancelAnimationFrame(drawing)
  if(!photo||invalid)return
  drawing=requestAnimationFrame(()=>{
    const mesh=build(p,pixels(p,true),true)
    scene.model(mesh);scene.lighting($('light').checked)
    $('status').hidden=true
  })
}
function resize(id){
  if(!linked)return
  const other=id==='w'?'h':'w'
  p[other]=Math.round(100*(id==='w'?p.w/ratio:p.h*ratio))/100
  $(other).value=Number.isFinite(p[other])?fmt(p[other]):''
}
for(const id of numbers){
  const el=$(id)
  el.onfocus=()=>el.select()
  el.oninput=()=>{
    const s=el.value.trim().replace(',','.')
    p[id]=/^(?:\d+\.?\d*|\.\d+)$/.test(s)?Math.round(Number(s)*100)/100:NaN
    if(id==='w'||id==='h')resize(id)
    update()
  }
  el.onblur=()=>{
    if(Number.isFinite(p[id]))el.value=fmt(p[id])
    if(invalid)toast(invalid)
  }
  el.onkeydown=e=>{if(e.key==='Enter')el.blur()}
}
function link(on){
  linked=on
  $('link').setAttribute('aria-pressed',String(on))
  icon($('link').firstElementChild,on?'link':'broken')
  resize('w')
  update()
}
$('link').onclick=()=>link(!linked)
function shape(value){
  p.shape=value
  for(const btn of $('shapes').children)btn.setAttribute('aria-pressed',String(btn.dataset.shape===value))
  $('widthTitle').textContent=value==='flat'?'Ширина':'Развёртка'
  $('angleRow').hidden=!['in','out'].includes(value)
  scene.home()
  update()
}
for(const b of $('shapes').children)b.onclick=()=>shape(b.dataset.shape)
for(const id of ['angle','contrast','quality','invert','smooth']){
  const el=$(id)
  el.oninput=()=>{
    p[id]=el.type==='checkbox'?el.checked:Number(el.value)
    if(el.type==='range'){
      el.style.setProperty('--progress',100*(p[id]-el.min)/(el.max-el.min)+'%')
      $(id==='angle'?'deg':'pct').textContent=el.value+(id==='angle'?'°':'%')
    }
    update()
  }
  el.oninput()
}
$('help').onclick=()=>$('manual').showModal()
$('new').onclick=()=>$('confirm').showModal()
for(const b of document.querySelectorAll('.close')) b.onclick=()=>b.closest('dialog').close()
$('restart').onclick=()=>{
  $('confirm').close()
  loadPhoto(null,true)
}
async function loadPhoto(file,reset=false){
  const seq=++serial
  const img=new Image()
  const url=file?URL.createObjectURL(file):'lake.jpg'
  try{
    img.src=url
    await img.decode()
    if(seq!==serial){if(file)URL.revokeObjectURL(url);return}
    const w=img.naturalWidth,h=img.naturalHeight
    if(!w||!h)throw Error()
    if(originalURL)URL.revokeObjectURL(originalURL)
    originalURL=file?url:null
    photo=img;ratio=w/h
    $('thumb').src=url
    $('filename').textContent=file?file.name:'Горное озеро.jpg'
    $('info').textContent=(file?'':'Пример · ')+w+' × '+h+' px'
    if(reset){
      p={...defaults}
      $('light').checked=true
      for(const id of ['angle','contrast','quality','invert','smooth']){
        if(typeof p[id]==='boolean')$(id).checked=p[id]
        else $(id).value=p[id]
        $(id).oninput()
      }
      shape('flat')
    }
    if(!Number.isFinite(p.w))p.w=120
    if(p.w/ratio>500)p.w=Math.floor(500*ratio*100)/100
    if(p.w/ratio<10)p.w=Math.ceil(10*ratio*100)/100
    link(true);syncNumbers();scene.home()
    if(invalid)toast(invalid)
  }catch(e){
    if(file) URL.revokeObjectURL(url)
    toast('Не удалось открыть фото. Попробуйте JPG, PNG или WebP.')
  }
}
$('upload').onclick=()=>$('file').click()
$('file').onchange=()=>{
  const file=$('file').files[0]
  if(file)loadPhoto(file)
  $('file').value=''
}
document.ondragover=e=>e.preventDefault()
document.ondrop=e=>{e.preventDefault();if(e.dataTransfer.files[0])loadPhoto(e.dataTransfer.files[0])}
loadPhoto(null)

function generate(p,rgba){
  return new Promise((resolve,reject)=>{
    const worker=new Worker(new URL('./worker.js',import.meta.url),{type:'module'})
    worker.onmessage=e=>{worker.terminate();resolve(e.data)}
    worker.onerror=e=>{worker.terminate();reject(e)}
    worker.postMessage({p,rgba})
  })
}
let fileToShare
$('save').onclick=async()=>{
  if(invalid){toast(invalid);return}
  busy=true
  $('save').disabled=true
  $('size').textContent='Расчёт…'
  const config={...p}
  try{
    const rgba=pixels(config,false)
    const buffer=await generate(config,rgba).catch(()=>binarySTL(build(config,rgba)))
    const name='Lithophane-'+config.shape+'-'+config.w+'x'+config.h+'.stl'
    fileToShare=new File([buffer],name,{type:'application/octet-stream'})
    $('details').textContent=fmt(config.w)+' × '+fmt(config.h)+' мм · '+mb(buffer.byteLength)
    $('download').href=URL.createObjectURL(fileToShare)
    $('download').download=name
    const shareable=navigator.canShare?.({files:[fileToShare]})
    $('share').hidden=!shareable
    $('saveTip').textContent=shareable?'Нажмите «Поделиться» → «Сохранить в Файлы» или отправьте STL через AirDrop.':'Сохраните файл в загрузки или выберите «Сохранить в Файлы» в меню браузера.'
    $('result').showModal()
    if(!shareable&&!navigator.maxTouchPoints)$('download').click()
  }catch(e){toast('Не удалось создать файл. Уменьшите качество сетки и попробуйте снова.')}
  finally{busy=false;update()}
}
$('share').onclick=async()=>{
  try{await navigator.share({files:[fileToShare]})}catch(e){
    if(e.name!=='AbortError')$('saveTip').textContent='Нажмите «Скачать файл» для сохранения STL.'
  }
}
$('result').onclose=()=>{
  const url=$('download').href
  $('download').removeAttribute('href')
  setTimeout(()=>URL.revokeObjectURL(url),30000)
  fileToShare=null
}
if('serviceWorker' in navigator)navigator.serviceWorker.register('./sw.js').catch(()=>toast('Офлайн-режим недоступен. Проверьте подключение.'))
