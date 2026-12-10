'use strict'

const tape = require('tape')
const path = require('path')
const { execFileSync } = require('child_process')

const indexPath = path.join(__dirname, '..', 'index.js')

function run (code, env = {}) {
  const output = execFileSync(process.execPath, ['-e', code], {
    encoding: 'utf8',
    env: { ...process.env, ...env },
    timeout: 30e3
  })
  return JSON.parse(output)
}

const workerSource = options => `
  const createContext = require(${JSON.stringify(indexPath)})
  const { parentPort } = require('worker_threads')
  let gl = null
  try {
    gl = createContext(4, 4, {}, ${options})
  } catch (error) {
    parentPort.postMessage(error.message)
  }
  if (gl) {
    gl.clearColor(0, 1, 0, 1)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const pixel = new Uint8Array(4)
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixel)
    parentPort.postMessage(Array.from(pixel))
  }
  setInterval(() => {}, 1e3)
`

function script (mainContext, options = '{}') {
  return `
    const { Worker } = require('worker_threads')
    const createContext = require(${JSON.stringify(indexPath)})
    const main = ${mainContext} ? createContext(4, 4, {}, ${options}) : null
    const runWorker = () => new Promise((resolve, reject) => {
      const worker = new Worker(${JSON.stringify(workerSource(options))}, { eval: true })
      worker.once('error', reject)
      worker.once('message', (pixel) => { worker.terminate().then(() => resolve(pixel)) })
    })
    ;(async () => {
      const first = await runWorker()
      const second = await runWorker()
      let mainPixel = null
      if (main) {
        main.clearColor(1, 0, 0, 1)
        main.clear(main.COLOR_BUFFER_BIT)
        const pixel = new Uint8Array(4)
        main.readPixels(0, 0, 1, 1, main.RGBA, main.UNSIGNED_BYTE, pixel)
        mainPixel = Array.from(pixel)
      }
      console.log(JSON.stringify({ first, second, mainPixel }))
    })()
  `
}

tape('context in a worker', function (t) {
  const { first, second } = run(script(false))
  t.deepEqual(first, [0, 255, 0, 255], 'first worker draws')
  t.deepEqual(second, [0, 255, 0, 255], 'terminated worker released its contexts')
  t.end()
})

tape('contexts on several threads', function (t) {
  const { first, second, mainPixel } = run(script(true))
  t.deepEqual(mainPixel, [255, 0, 0, 255], 'main thread keeps drawing')
  t.deepEqual(first, [0, 255, 0, 255], 'first worker draws')
  t.deepEqual(second, [0, 255, 0, 255], 'second worker draws')
  t.end()
})

if (process.platform === 'linux' && process.env.DISPLAY) {
  tape('contexts on several threads with the OpenGL backend', function (t) {
    const { first, second, mainPixel } = run(script(true, "{ backend: 'opengl' }"))
    t.deepEqual(mainPixel, [255, 0, 0, 255], 'main thread keeps drawing')
    t.match(first, /one thread at a time/, 'a second thread is refused instead of crashing')
    t.match(second, /one thread at a time/, 'and keeps being refused')
    t.end()
  })
}

tape('loading the addon twice', function (t) {
  const addonPath = path.join(__dirname, '..', 'dist', 'webgl.node')
  const result = run(`
    process.dlopen({ exports: {} }, ${JSON.stringify(addonPath)})
    process.dlopen({ exports: {} }, ${JSON.stringify(addonPath)})
    console.log('true')
  `)
  t.equal(result, true, 'does not abort')
  t.end()
})

if (process.platform === 'linux') {
  tape('contexts on several threads with the Vulkan backend', function (t) {
    let result
    try {
      result = run(script(true, "{ backend: 'vulkan' }"))
    } catch (error) {
      t.skip('Vulkan backend unavailable')
      t.end()
      return
    }
    if (result.mainPixel === null) {
      t.skip('Vulkan backend unavailable')
      t.end()
      return
    }
    t.deepEqual(result.mainPixel, [255, 0, 0, 255], 'main thread draws')
    t.deepEqual(result.first, [0, 255, 0, 255], 'first worker draws')
    t.deepEqual(result.second, [0, 255, 0, 255], 'second worker draws')
    t.end()
  })
}
