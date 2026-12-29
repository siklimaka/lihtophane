// Depth-buffered renderer for browsers without WebGL 2.
export function software(canvas) {
  const ctx=canvas.getContext('2d')
  let points,depth,picture
  function render({pos,shade,idx},center,span,size,yaw,pitch,lit){
    const w=canvas.width,h=canvas.height
    const sx=Math.sin(yaw),cx=Math.cos(yaw),sy=Math.sin(pitch),cy=Math.cos(pitch)
    if(!points||points.length!==pos.length)points=new Float32Array(pos.length)
    if(!picture||picture.width!==w||picture.height!==h){
      picture=ctx.createImageData(w,h)
      depth=new Float32Array(w*h)
    }
    const data=picture.data
    data.fill(0);depth.fill(-Infinity)
    const scale=size*w/canvas.clientWidth
    for(let i=0;i<pos.length;i+=3){
      const x=(pos[i]-center[0])/span,y=(pos[i+1]-center[1])/span,z=(pos[i+2]-center[2])/span
      const t=x*sx+y*cx,d=z*sy-t*cy, k=scale/(1-d*.41)
      points[i]=w/2+k*(x*cx-y*sx)
      points[i+1]=h/2-k*(z*cy+t*sy)
      points[i+2]=k*d
    }
    for(let i=0;i<idx.length;i+=3){
      const a=idx[i],b=idx[i+1],c=idx[i+2]
      const x=points[3*a],y=points[3*a+1],z=points[3*a+2]
      const u=points[3*b]-x,v=points[3*b+1]-y,d=points[3*b+2]-z
      const r=points[3*c]-x,s=points[3*c+1]-y,t=points[3*c+2]-z
      const area=r*v-s*u
      if(area<=0)continue
      const x0=Math.max(0,Math.ceil(x+Math.min(0,r,u))),x1=Math.min(w-1,Math.floor(x+Math.max(0,r,u)))
      const y0=Math.max(0,Math.ceil(y+Math.min(0,v,s))),y1=Math.min(h-1,Math.floor(y+Math.max(0,v,s)))
      if(x0>x1||y0>y1)continue
      const nx=d*s-v*t,ny=u*t-r*d
      const factor=.65+.315*(nx*.5+ny*.72+area*.72)/Math.sqrt(nx*nx+ny*ny+area*area)
      const val=shade[a*2],du=shade[b*2]-val,dv=shade[c*2]-val
      for(let j=y0;j<=y1;j++)for(let k=x0;k<=x1;k++){
        const f=(r*(j-y)-s*(k-x))/area,g=(v*(k-x)-u*(j-y))/area
        if(f<-.00001||g<-.00001||f+g>1.00001)continue
        const ind=j*w+k,dist=z+f*d+g*t
        if(dist<=depth[ind])continue
        depth[ind]=dist
        const l=val+f*du+g*dv
        const off=ind*4
        if(!lit){
          data[off]=252*factor;data[off+1]=245*factor;data[off+2]=230*factor
        }else if(shade[a*2+1]){
          const m=.32+.76*factor
          data[off]=255*m;data[off+1]=221*m;data[off+2]=166*m
        }else{
          const m=24*(factor-.72)
          data[off]=Math.min(255,43+325*l)+m
          data[off+1]=20+234*l+m
          data[off+2]=8+200*l*l+m
        }
        data[off+3]=255
      }
    }
    ctx.putImageData(picture,0,0)
  }
  return render
}
