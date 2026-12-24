// 标签页和文件夹页的数量说明写在插件自己的语言包里，不走站点的 zh-CN。
import fs from "node:fs"
import path from "node:path"

const replacements = [
  [
    "node_modules/@quartz-community/tag-page/dist/index.js",
    "`\\u6B64\\u6807\\u7B7E\\u4E0B\\u6709${count}\\u6761\\u7B14\\u8BB0\\u3002`",
    "`\\u5171 ${count} \\u7BC7\\u3002`",
  ],
  [
    "node_modules/@quartz-community/folder-page/dist/index.js",
    "`\\u6B64\\u6587\\u4EF6\\u5939\\u4E0B\\u6709${count}\\u6761\\u7B14\\u8BB0\\u3002`",
    "`\\u5171 ${count} \\u7BC7\\u3002`",
  ],
  [
    "node_modules/@quartz-community/folder-page/dist/components/index.js",
    "`\\u6B64\\u6587\\u4EF6\\u5939\\u4E0B\\u6709${count}\\u6761\\u7B14\\u8BB0\\u3002`",
    "`\\u5171 ${count} \\u7BC7\\u3002`",
  ],
]

const root = process.cwd()
let patched = 0

for (const [rel, from, to] of replacements) {
  const file = path.join(root, rel)
  if (!fs.existsSync(file)) {
    console.warn(`skip missing ${rel}`)
    continue
  }
  const source = fs.readFileSync(file, "utf8")
  if (source.includes(to) && !source.includes(from)) {
    patched += 1
    continue
  }
  if (!source.includes(from)) {
    console.warn(`pattern missing in ${rel}`)
    continue
  }
  fs.writeFileSync(file, source.replace(from, to))
  patched += 1
}

console.log(`locale patch applied to ${patched} files`)
