import {test} from 'node:test'
import assert from 'node:assert/strict'
import {grid,build,binarySTL} from './model.js'

const base={w:32,h:23,angle:160,min:.6,max:3,contrast:110,quality:1.5,smooth:true}
function generate(p,white=false){
  const {nx,ny,ring}=grid(p)
  const pixels=new Uint8ClampedArray((nx+(ring?0:1))*(ny+1)*4)
  for(let i=0;i<pixels.length;i++) pixels[i]=white?255:(i*17)%256
  return build(p,pixels)
}
for(const shape of ['flat','out','in','tube']){
  for(const rim of [0,2])test(shape+' rim '+rim,()=>{
    const p={...base,shape,rim}
    const mesh=generate(p)
    const {idx,pos}=mesh
    const edges=new Map()
    let volume=0
    for(let i=0;i<idx.length;i+=3){
      const [a,b,c]=idx.subarray(i,i+3)
      for(const [u,v] of [[a,b],[b,c],[c,a]]){
        const id=Math.min(u,v)*pos.length+Math.max(u,v)
        const pair=edges.get(id)||[]
        pair.push(u<v?1:-1)
        edges.set(id,pair)
      }
      const [x,y,z]=pos.subarray(a*3,a*3+3)
      const [l,m,n]=pos.subarray(b*3,b*3+3)
      const [u,v,w]=pos.subarray(c*3,c*3+3)
      volume+=x*(m*w-n*v)+y*(n*u-l*w)+z*(l*v-m*u)
    }
    assert.ok(volume>0)
    for(const pair of edges.values()){
      assert.equal(pair.length,2)
      assert.equal(pair[0],-pair[1])
    }
    assert.equal(pos.length/3-edges.size+idx.length/3,shape==='tube'?0:2)
    const stl=binarySTL(mesh),data=new DataView(stl)
    assert.equal(data.getUint32(80,true),grid(p).faces)
    assert.equal(stl.byteLength,84+grid(p).faces*50)
    for(let i=84;i<stl.byteLength;i+=50){
      const normal=Math.hypot(...[0,4,8].map(n=>data.getFloat32(i+n,true)))
      assert.ok(Math.abs(normal-1)<1e-5)
    }
  })
}
test('White areas print thinner, inversion swaps thickness',()=>{
  const p={...base,shape:'flat',rim:0}
  const {pos}=generate(p,true)
  assert.ok(Math.abs(pos[1]+p.min)<1e-5)
  assert.equal(pos[0],-p.w/2)
  assert.equal(pos[2],p.h)
  assert.equal(generate({...p,invert:true},true).pos[1],-p.max)
})
