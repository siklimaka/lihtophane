// The same indexed surface is used for preview and binary STL.
// X runs from left to right, Z is up and the viewer is on the -Y side.
export function grid(p, preview=false) {
  const ring = p.shape === 'tube'
  const density = Math.min(p.quality, (preview ? 450 : 720) / Math.max(p.w,p.h),
    Math.sqrt((preview ? 146000 : 310000)/(p.w*p.h)))
  const nx = Math.max(ring ? 96 : 32, Math.round(p.w*density))
  const ny = Math.max(12, Math.round(p.h*density))
  const bx = !ring && p.rim ? 2 : 0, by = p.rim ? 2 : 0
  const cols = nx + 2*bx + (ring ? 0 : 1)
  const rows = ny + 2*by + 1
  const sx = ring ? cols : cols-1
  const faces = 4*(sx*(rows-1) + sx + (ring ? 0 : rows-1))
  return {nx,ny,bx,by,cols,rows,ring,faces}
}

function positions(total, n, pad, frame) {
  const range = new Float64Array(n+1+2*pad)
  const margin = pad ? frame + 0.06 : 0
  for(let i=0;i<=n;i++) range[i+pad]=margin+i/n*(total-2*margin)
  if (pad) {
    range[1]=frame
    range[n+3]=total-frame
    range[n+4]=total
  }
  return range
}

export function build(p, rgba, preview=false) {
  const {nx,ny,bx,by,cols,rows,ring,faces} = grid(p,preview)
  const count = cols*rows
  const pos = new Float32Array(count*6)
  const shade = preview ? new Float32Array(count*4) : null
  const idx = new Uint32Array(faces*3)
  const arc = ring ? Math.PI*2 : p.shape==='flat' ? 0 : p.angle*Math.PI/180
  const sign = p.shape==='in' ? -1 : 1
  const radius = arc ? p.w/arc : 0
  const xs = positions(p.w,nx,bx,p.rim), ys = positions(p.h,ny,by,p.rim)
  const imgW = nx+(ring ? 0 : 1)
  const gray = new Float32Array(imgW*(ny+1))
  for(let i=0;i<gray.length;i++){
    gray[i]=(rgba[4*i]*0.2126+rgba[4*i+1]*0.7152+rgba[4*i+2]*0.0722)/255
  }
  for (let x=0;x<cols;x++){
    const u = xs[x]/p.w-.5
    const sin=Math.sin(u*arc), cos=Math.cos(u*arc)
    for (let y=0;y<rows;y++){
      const i=y*cols+x
      const rim = x<bx || y<by || x>=cols-bx || y>=rows-by
      let value=0
      if (!rim){
        const j=(y-by)*imgW+x-bx
        value=gray[j]
        if (p.smooth) {
          const left=x>bx ? j-1 : ring ? j+imgW-1 : j
          const right=x<cols-bx-1 ? j+1 : ring ? j-imgW+1 : j
          value=(4*value+gray[left]+gray[right]+gray[y>by?j-imgW:j]+gray[y<ny+by?j+imgW:j])/8
        }
        value=Math.min(1,Math.max(0,0.5+(value-0.5)*p.contrast/100))
        if(p.invert) value=1-value
      }
      const thickness = rim ? p.max+.4 : p.max-value*(p.max-p.min)
      for (let back=0;back<2;back++) {
        const d=back ? 0 : thickness
        const k=i+back*count
        pos[k*3] = arc ? (radius+sign*d)*sin : u*p.w
        pos[k*3+1] = arc ? sign*(radius-(radius+sign*d)*cos) : -d
        pos[k*3+2] = p.h-ys[y]
        if (shade){
          shade[k*2] = value
          shade[k*2+1] = rim ? 1 : 0
        }
      }
    }
  }
  let at=0
  function quad(a,b,c,d){
    idx[at++]=a;idx[at++]=b;idx[at++]=c
    idx[at++]=a;idx[at++]=c;idx[at++]=d
  }
  function wall(a,b){quad(b,a,a+count,b+count)}
  for (let y=0;y<rows-1;y++){
    for(let x=0;x<(ring?cols:cols-1);x++){
      const a=y*cols+x, b=a+cols, d=y*cols+(x+1)%cols, c=d+cols
      quad(a,b,c,d)
      quad(a+count,d+count,c+count,b+count)
      if(!y) wall(d,a)
      if(y===rows-2) wall(b,c)
      if(!ring && !x) wall(a,b)
      if(!ring && x===cols-2) wall(c,d)
    }
  }
  return {pos,idx,shade}
}

export function binarySTL({pos,idx}) {
  const buffer=new ArrayBuffer(84+idx.length/3*50)
  const out=new DataView(buffer)
  out.setUint32(80,idx.length/3,true)
  let offset=84
  function write(a,b,c){
    out.setFloat32(offset,a,true);out.setFloat32(offset+4,b,true);out.setFloat32(offset+8,c,true)
    offset+=12
  }
  for(let i=0;i<idx.length;i+=3){
    const a=3*idx[i],b=3*idx[i+1],c=3*idx[i+2]
    const ux=pos[b]-pos[a],uy=pos[b+1]-pos[a+1],uz=pos[b+2]-pos[a+2]
    const vx=pos[c]-pos[a],vy=pos[c+1]-pos[a+1],vz=pos[c+2]-pos[a+2]
    const x=uy*vz-uz*vy,y=uz*vx-ux*vz,z=ux*vy-uy*vx
    const length=Math.hypot(x,y,z)
    if(!length) throw Error('Некорректная грань')
    write(x/length,y/length,z/length)
    for(let j=i;j<i+3;j++){
      const k=idx[j]*3
      write(pos[k],pos[k+1],pos[k+2])
    }
    offset+=2
  }
  return buffer
}
