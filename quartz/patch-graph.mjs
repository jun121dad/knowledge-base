// 侧栏图谱的节点半径和描边写死在 @quartz-community/graph 里。
// 构建前改这两处：节点带一圈淡光晕，连线更细。
import fs from "node:fs"
import path from "node:path"

const files = [
  "node_modules/@quartz-community/graph/dist/index.js",
  "node_modules/@quartz-community/graph/dist/components/index.js",
]

const replacements = [
  [
    "function Oe(D){return 2+Math.sqrt(Ju.get(D.id)||0)}",
    "function Oe(D){return 3.2+Math.sqrt(Ju.get(D.id)||0)*0.85}",
  ],
  [
    "N.circle(0,0,Oe(ae)),pt?(N.fill({color:tt}),N.stroke({width:2,color:me.color,alpha:me.alpha})):N.fill({color:me.color,alpha:me.alpha})",
    "N.circle(0,0,Oe(ae)*1.7).fill({color:me.color,alpha:.16}),N.circle(0,0,Oe(ae)),pt?(N.fill({color:tt}),N.stroke({width:1.25,color:me.color,alpha:.95})):(N.fill({color:me.color,alpha:1}),N.stroke({width:1.25,color:tt,alpha:.9}))",
  ],
  [
    'fe.stroke({width:1,color:iu.color,alpha:le*iu.alpha}),x&&de.stroke({width:1,color:au.color,alpha:au.alpha})',
    'fe.stroke({width:.65,cap:"round",join:"round",color:iu.color,alpha:le*iu.alpha}),x&&de.stroke({width:1.35,cap:"round",join:"round",color:au.color,alpha:au.alpha})',
  ],
]

const root = process.cwd()
let patched = 0

for (const rel of files) {
  const file = path.join(root, rel)
  if (!fs.existsSync(file)) continue
  let source = fs.readFileSync(file, "utf8")
  source = source.replace(
    "function Oe(D){return 4.6+Math.sqrt(Ju.get(D.id)||0)*1.2}",
    "function Oe(D){return 3.2+Math.sqrt(Ju.get(D.id)||0)*0.85}",
  )
  source = source.replace(
    "N.circle(0,0,Oe(ae)*2.15).fill({color:me.color,alpha:.22}),N.circle(0,0,Oe(ae)),pt?(N.fill({color:tt}),N.stroke({width:1.4,color:me.color,alpha:.95})):(N.fill({color:me.color,alpha:1}),N.stroke({width:1.6,color:tt,alpha:.95}))",
    "N.circle(0,0,Oe(ae)*1.7).fill({color:me.color,alpha:.16}),N.circle(0,0,Oe(ae)),pt?(N.fill({color:tt}),N.stroke({width:1.25,color:me.color,alpha:.95})):(N.fill({color:me.color,alpha:1}),N.stroke({width:1.25,color:tt,alpha:.9}))",
  )
  source = source.replace(
    '(c==="tags"||c.startsWith("tags/"))',
    '(c==="tags"||c==="notes"||c==="projects"||c.startsWith("tags/"))',
  )
  source = source.replace(
    "t.depth>=0?o=Ot(l,u,t.depth):(o=new Set(e.keys()),n.forEach(c=>o.add(c)));let s=[];o.forEach",
    't.depth>=0?o=Ot(l,u,t.depth):(o=new Set(e.keys()),n.forEach(c=>o.add(c)));o.forEach(c=>{(c==="tags"||c==="notes"||c==="projects"||c.startsWith("tags/"))&&o.delete(c)});let s=[];o.forEach',
  )
  source = source.replace(
    'function ct(D){var _=D.id===g;return _?it:D.id.startsWith("tags/")?at:G.has(D.id)?st:ot}',
    'function ct(D){var _=D.id===g;return _?it:D.id.startsWith("projects/")?at:G.has(D.id)?st:ot}',
  )
  source = source.replace(
    "kk=Math.min((O-36)/bw,(U-36)/bh,1.7)",
    "kk=Math.min((O-48)/bw,(U-48)/bh,4.2)",
  )
  if (!source.includes("s=s.filter(c=>(i.get(c.id)||0)>0||c.id===u)")) {
    source = source.replace(
      "return{nodes:s,links:F,degree:i}",
      "s=s.filter(c=>(i.get(c.id)||0)>0||c.id===u);return{nodes:s,links:F,degree:i}",
    )
  }
  source = source.replace(
    "}ft(),I.render()}}for(var ee=0;",
    "}var minX=1/0,minY=1/0,maxX=-1/0,maxY=-1/0;for(var zi=0;zi<pe.length;zi++){var zn=pe[zi].simulationData;zn&&(minX=Math.min(minX,zn.x),minY=Math.min(minY,zn.y),maxX=Math.max(maxX,zn.x),maxY=Math.max(maxY,zn.y))}if(b.k===1&&b.x===0&&b.y===0&&isFinite(minX)){var bw=Math.max(maxX-minX,48),bh=Math.max(maxY-minY,48),kk=Math.min((O-48)/bw,(U-48)/bh,4.2),ccx=(minX+maxX)/2+O/2,ccy=(minY+maxY)/2+U/2;J.scale.set(kk),J.position.set(O/2-ccx*kk,U/2-ccy*kk)}ft(),I.render()}}for(var ee=0;",
  )
  if (source.includes("Oe(ae)*1.7") && source.includes('c==="tags"') && source.includes("ccx")) {
    fs.writeFileSync(file, source)
    patched += 1
    continue
  }
  for (const [from, to] of replacements) {
    if (!source.includes(from)) {
      throw new Error(`图谱补丁对不上 ${rel}，插件版本可能已变：${from.slice(0, 48)}`)
    }
    source = source.replace(from, to)
  }
  fs.writeFileSync(file, source)
  patched += 1
}

if (patched === 0) {
  throw new Error("没有找到 @quartz-community/graph，先安装依赖。")
}

console.log(`图谱样式已补丁：${patched} 个文件`)
