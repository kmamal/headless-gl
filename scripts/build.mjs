import Fs from 'node:fs'
import Path from 'node:path'
import { execSync } from 'node:child_process'
import C from './util/common.js'

await Promise.all([
	C.dir.build,
	C.dir.dist,
	C.dir.publish,
].map(async (dir) => {
	await Fs.promises.rm(dir, { recursive: true }).catch(() => {})
}))

console.log("build in", C.dir.build)

let archFlag = ''
if (process.env.CROSS_COMPILE_ARCH) { archFlag = `--arch ${process.env.CROSS_COMPILE_ARCH}` }

process.chdir(C.dir.root)
execSync(`npx -y node-gyp rebuild --directory="${C.dir.native}" ${archFlag} -j max --verbose`, { stdio: 'inherit' })

console.log("install to", C.dir.dist)
await Fs.promises.mkdir(C.dir.dist, { recursive: true })
await Fs.promises.cp(
	Path.join(C.dir.build, 'Release/webgl.node'),
	Path.join(C.dir.dist, 'webgl.node'),
)

await Fs.promises.cp(
	Path.join(C.dir.root, 'LICENSES'),
	Path.join(C.dir.dist, 'LICENSES'),
)

if (C.platform === 'linux') { execSync(`strip -s "${Path.join(C.dir.dist, 'webgl.node')}"`) }

for (const filename of await Fs.promises.readdir(C.dir.release)) {
	if (!/\.(so(\.\d+)?|dylib|dll)$|^vk_swiftshader_icd\.json$/u.test(filename)) { continue }
	await Fs.promises.cp(
		Path.join(C.dir.release, filename),
		Path.join(C.dir.dist, filename),
		{ verbatimSymlinks: true },
	)
}
