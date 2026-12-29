import {software} from './software.js'
const vertex = `#version 300 es
in vec3 position;
in vec2 tone;
uniform vec3 center;
uniform vec2 angle;
uniform vec2 scale;
uniform float span;
out vec3 local;
out vec2 pigment;
void main(){
  vec3 p=(position-center)/span;
  vec2 s=sin(angle), c=cos(angle);
  float x=p.x*c.x-p.y*s.x;
  float y=p.x*s.x+p.y*c.x;
  local=vec3(x,p.z*c.y+y*s.y,p.z*s.y-y*c.y);
  gl_Position=vec4(local.xy*scale,-local.z*.54,1.-local.z*.41);
  pigment=tone;
}`

const fragment = `#version 300 es
precision highp float;
in vec3 local;
in vec2 pigment;
uniform bool light;
out vec4 color;
void main(){
  vec3 n=normalize(cross(dFdx(local),dFdy(local)));
  float ray=dot(n,normalize(vec3(-.5,.72,.72)));
  float l=clamp(.65+.36*ray,0.,1.);
  vec3 plastic=vec3(.99,.961,.904);
  vec3 base=plastic*l;
  if(light){
    float v=clamp(pigment.x,0.,1.);
    vec3 dark=vec3(.19,.089,.036);
    vec3 mid=vec3(.89,.55,.215);
    vec3 pale=vec3(1.,.972,.803);
    vec3 amber=mix(mix(dark,mid,smoothstep(.0,.69,v)),pale,smoothstep(.35,1.,v));
    amber+=vec3(.092,.077,.055)*(l-.72);
    vec3 rim=vec3(1.,.867,.65)*(.34+.76*l)*(.65+.35*abs(n.z));
    color=vec4(mix(amber,rim,pigment.y),1.);
  }else{
    color=vec4(base,1.);
  }
  float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.005837))));
  color.rgb+=.022*(grain-.5);
}`

function hardware(gl){
  const program=gl.createProgram()
  for (const [type,src] of [[gl.VERTEX_SHADER,vertex],[gl.FRAGMENT_SHADER,fragment]]){
    const sh=gl.createShader(type)
    gl.shaderSource(sh,src);gl.compileShader(sh)
    if(!gl.getShaderParameter(sh,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(sh))
    gl.attachShader(program,sh)
  }
  gl.linkProgram(program)
  if(!gl.getProgramParameter(program,gl.LINK_STATUS)) throw Error(gl.getProgramInfoLog(program))
  gl.useProgram(program)
  const u=name=>gl.getUniformLocation(program,name)
  const angle=u('angle'), scale=u('scale'), light=u('light')
  function attribute(name,n) {
    const buffer=gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
    const loc=gl.getAttribLocation(program,name)
    gl.vertexAttribPointer(loc,n,gl.FLOAT,false,0,0)
    gl.enableVertexAttribArray(loc)
    return data=>{
      gl.bindBuffer(gl.ARRAY_BUFFER,buffer)
      gl.bufferData(gl.ARRAY_BUFFER,data,gl.STATIC_DRAW)
    }
  }
  const position=attribute('position',3),tone=attribute('tone',2)
  gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer())
  gl.enable(gl.DEPTH_TEST)
  gl.enable(gl.CULL_FACE)
  let count=0
  return {
    load({pos,shade,idx},center,span){
      gl.uniform3fv(u('center'),center)
      gl.uniform1f(u('span'),span)
      position(pos);tone(shade)
      gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,idx,gl.STATIC_DRAW)
      count=idx.length
    },
    draw(mesh,center,span,size,yaw,pitch,lit){
      const canvas=gl.canvas,w=canvas.clientWidth,h=canvas.clientHeight
      gl.viewport(0,0,canvas.width,canvas.height)
      gl.uniform2f(scale,2*size/w,2*size/h)
      gl.uniform2f(angle,yaw,pitch)
      gl.uniform1i(light,lit)
      gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT)
      gl.drawElements(gl.TRIANGLES,count,gl.UNSIGNED_INT,0)
    }
  }
}

export function viewer(canvas){
  const gl=canvas.getContext('webgl2',{alpha:true,antialias:true})
  let renderer=gl?hardware(gl):{load(){},draw:software(canvas)}
  let mesh,center,span
  let yaw=.33,pitch=.16,zoom=1,lit=true,ratioX=1,ratioY=1,pending=false
  function redraw(){
    if(pending)return
    pending=true
    requestAnimationFrame(()=>{
      pending=false
      const w=canvas.clientWidth,h=canvas.clientHeight
      if(!w||!h)return
      const pixel=Math.min(window.devicePixelRatio,gl?2.5:1.6,2200/Math.max(w,h))
      if(canvas.width!==Math.round(w*pixel)||canvas.height!==Math.round(h*pixel)){
        canvas.width=Math.round(w*pixel);canvas.height=Math.round(h*pixel)
      }
      const size=Math.min(w*.79/ratioX,(h- (w<540?119:160))*.88/ratioY)*zoom
      if(mesh)renderer.draw(mesh,center,span,size,yaw,pitch,lit)
    })
  }
  function model({pos,shade,idx}){
    const min=[Infinity,Infinity,Infinity],max=min.map(x=>-x)
    for(let i=0;i<pos.length;i+=3)for(let k=0;k<3;k++){
      min[k]=Math.min(min[k],pos[i+k]);max[k]=Math.max(max[k],pos[i+k])
    }
    const dims=max.map((v,k)=>v-min[k])
    span=Math.max(...dims)
    ratioX=dims[0]/span
    ratioY=dims[2]/span
    center=max.map((v,k)=>(v+min[k])/2)
    mesh={pos,shade,idx}
    renderer.load(mesh,center,span)
    redraw()
  }
  const points=new Map()
  function distance(){
    const [a,b]=points.values()
    return Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))
  }
  function magnify(r){zoom=Math.max(.35,Math.min(4,zoom*r));redraw()}
  function home(){zoom=1;yaw=.33;pitch=.16;redraw()}
  canvas.onpointerdown=e=>{
    canvas.setPointerCapture(e.pointerId)
    points.set(e.pointerId,e)
  }
  canvas.onpointermove=e=>{
    const last=points.get(e.pointerId)
    if(!last)return
    const old=points.size===2?distance():0
    points.set(e.pointerId,e)
    if(old)magnify(distance()/old)
    else if(points.size===1){
      yaw+=(e.x-last.x)*.009
      pitch=Math.min(1.55,Math.max(-1.55,pitch+(e.y-last.y)*.009))
      redraw()
    }
  }
  canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>points.delete(e.pointerId)
  canvas.ondblclick=home
  canvas.addEventListener('wheel',e=>{e.preventDefault();magnify(Math.exp(-e.deltaY*.0015))},{passive:false})
  new ResizeObserver(redraw).observe(canvas)
  return {model,home,magnify,restore(){renderer=hardware(gl);if(mesh)model(mesh)},lighting(on){lit=on;redraw()}}
}
