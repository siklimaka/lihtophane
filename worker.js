import {build,binarySTL} from './model.js'
self.onmessage=({data:{p,rgba}})=>{
  const stl=binarySTL(build(p,rgba))
  postMessage(stl,[stl])
}
