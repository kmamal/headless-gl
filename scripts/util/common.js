const Fs = require('node:fs')
const Path = require('node:path')

const dir = {}
dir.root = Path.resolve(__dirname, '../..')
dir.native = Path.join(dir.root, 'src/native')
dir.build = Path.join(dir.native, 'build')
dir.release = Path.join(dir.build, 'Release')
dir.dist = Path.join(dir.root, 'dist')
dir.publish = Path.join(dir.root, 'publish')

const pkgPath = Path.join(dir.root, 'package.json')
const pkg = JSON.parse(Fs.readFileSync(pkgPath).toString())
const version = pkg.version
const isPrerelease = version.includes('-')
const [ , owner, repo ] = pkg.repository.url.match(/([^/:]+)\/([^/]+)\.git$/u)

const { platform, arch } = process
const abi = process.versions.modules
const targetArch = process.env.CROSS_COMPILE_ARCH || arch
const getAssetName = (p, a) => `gl-v${version}-node_v${abi}-${p}-${a}.tar.gz`
const assetName = getAssetName(platform, targetArch)

const targets = [
	[ 'linux', 'x64' ],
	[ 'linux', 'arm64' ],
	[ 'darwin', 'x64' ],
	[ 'darwin', 'arm64' ],
	[ 'win32', 'x64' ],
	[ 'win32', 'arm64' ],
]

const isSet = (value) => ![ undefined, '', '0', 'false' ].includes(value)
const fromSource = isSet(process.env.GL_FROM_SOURCE)

module.exports = {
	dir,
	pkg,
	isSet,
	fromSource,
	version,
	isPrerelease,
	owner,
	repo,
	platform,
	arch,
	targetArch,
	getAssetName,
	assetName,
	targets,
}
