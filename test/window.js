'use strict'

const tape = require('tape')
const { execFileSync, spawnSync } = require('child_process')
const createContext = require('../index')

let sdl = null
try {
  sdl = require('@kmamal/sdl')
} catch (error) {}

function openWindow (title) {
  try {
    return sdl.video.createWindow({ title, width: 64, height: 48, opengl: true })
  } catch (error) {
    return null
  }
}

function destroy (gl, window) {
  gl.getExtension('STACKGL_destroy_context').destroy()
  window.destroy()
}

function pixel (gl, x, y) {
  const pixels = new Uint8Array(4)
  gl.readPixels(x, y, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
  return [...pixels]
}

function drawQuadrants (gl, width, height) {
  gl.clearColor(1, 0, 0, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.enable(gl.SCISSOR_TEST)
  gl.scissor(0, 0, width >> 1, height >> 1)
  gl.clearColor(0, 1, 0, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  gl.disable(gl.SCISSOR_TEST)
}

// The window's pixels as the X server has them, top row first, or null when they can't be captured.
function screenshot (title, points) {
  if (process.platform !== 'linux' || !process.env.DISPLAY || process.env.WAYLAND_DISPLAY) {
    return null
  }
  let text
  try {
    text = execFileSync('import', ['-window', title, '-depth', '8', 'txt:-'], { stdio: ['ignore', 'pipe', 'ignore'] }).toString()
  } catch (error) {
    return null
  }
  return points.map(([x, y]) => {
    const match = new RegExp(`^${x},${y}: \\((\\d+),(\\d+),(\\d+)`, 'm').exec(text)
    return match ? match.slice(1, 4).map(Number) : null
  })
}

const available = sdl !== null && (() => {
  const window = openWindow('gl-window-probe')
  if (window) { window.destroy() }
  return window !== null
})()

tape('window option validation', function (t) {
  t.throws(() => createContext(8, 8, {}, { window: 5 }), /window must be an @kmamal\/sdl window/)
  t.throws(() => createContext(8, 8, {}, { window: {} }), /window must be an @kmamal\/sdl window/)
  t.throws(() => createContext(8, 8, {}, { window: { native: {} } }), /window has no OpenGL handle/)
  t.throws(() => createContext(8, 8, {}, { window: { native: {}, destroyed: true } }), /window is destroyed/)
  const gl = createContext(8, 8, {}, { window: null })
  t.equal(gl.swap, undefined, 'contexts without a window have no swap')
  t.equal(gl.setSwapInterval, undefined, 'contexts without a window have no setSwapInterval')
  gl.getExtension('STACKGL_destroy_context').destroy()
  t.end()
})

for (const contextType of ['webgl', 'webgl2']) {
  for (const alpha of [true, false]) {
    tape(`swap presents the drawing buffer: ${contextType}, alpha ${alpha}`, { skip: !available }, function (t) {
      const title = `gl-window-${contextType}-${alpha}`
      const window = openWindow(title)
      const { pixelWidth: width, pixelHeight: height } = window
      const gl = createContext(width, height, { alpha }, { contextType, window })
      t.equal(gl.drawingBufferWidth, width)
      t.equal(gl.drawingBufferHeight, height)
      t.equal(gl.getContextAttributes().alpha, alpha)

      const fb = gl.createFramebuffer()
      gl.bindFramebuffer(gl.FRAMEBUFFER, fb)
      gl.enable(gl.SCISSOR_TEST)
      gl.scissor(1, 2, 3, 4)
      gl.clearColor(0.25, 0.5, 0.75, 1)
      gl.swap()
      t.equal(gl.getParameter(gl.FRAMEBUFFER_BINDING), fb, 'framebuffer binding is kept')
      t.deepEqual([...gl.getParameter(gl.SCISSOR_BOX)], [1, 2, 3, 4], 'scissor box is kept')
      t.equal(gl.isEnabled(gl.SCISSOR_TEST), true, 'scissor test is kept')
      t.deepEqual([...gl.getParameter(gl.COLOR_CLEAR_VALUE)], [0.25, 0.5, 0.75, 1], 'clear colour is kept')
      gl.disable(gl.SCISSOR_TEST)
      gl.bindFramebuffer(gl.FRAMEBUFFER, null)
      gl.deleteFramebuffer(fb)

      let shot = null
      for (let i = 0; i < 3; i++) {
        drawQuadrants(gl, width, height)
        t.deepEqual(pixel(gl, 1, 1), [0, 255, 0, 255])
        gl.swap()
        t.deepEqual(pixel(gl, 1, 1), alpha ? [0, 0, 0, 0] : [0, 0, 0, 255], 'the drawing buffer is cleared after presenting')
        shot = screenshot(title, [[2, 2], [2, height - 3], [width - 3, height - 3]])
      }
      if (shot) {
        t.deepEqual(shot, [[255, 0, 0], [0, 255, 0], [255, 0, 0]], 'the window shows the frame, bottom row last')
      } else {
        t.comment('window contents not captured')
      }
      t.equal(gl.getError(), gl.NO_ERROR)

      gl.getError()
      gl.enable(0x1234)
      gl.swap()
      t.equal(gl.getError(), gl.INVALID_ENUM, 'pending errors survive a swap')
      destroy(gl, window)
      t.end()
    })
  }

  tape(`swap keeps the drawing buffer with preserveDrawingBuffer: ${contextType}`, { skip: !available }, function (t) {
    const window = openWindow(`gl-window-preserve-${contextType}`)
    const { pixelWidth: width, pixelHeight: height } = window
    const gl = createContext(width, height, { preserveDrawingBuffer: true }, { contextType, window })
    drawQuadrants(gl, width, height)
    gl.swap()
    t.deepEqual(pixel(gl, 1, 1), [0, 255, 0, 255])
    t.deepEqual(pixel(gl, width - 2, height - 2), [255, 0, 0, 255])
    t.equal(gl.getError(), gl.NO_ERROR)
    destroy(gl, window)
    t.end()
  })

  tape(`swap after a resize and on a destroyed window: ${contextType}`, { skip: !available }, function (t) {
    const title = `gl-window-resize-${contextType}`
    const window = openWindow(title)
    const gl = createContext(window.pixelWidth, window.pixelHeight, {}, { contextType, window })
    gl.swap()
    window.on('resize', function onResize () {
      const { pixelWidth: width, pixelHeight: height } = window
      if (width !== 96 || height !== 80) { return }
      window.off('resize', onResize)
      gl.getExtension('STACKGL_resize_drawingbuffer').resize(width, height)
      let shot = null
      for (let i = 0; i < 3; i++) {
        drawQuadrants(gl, width, height)
        gl.swap()
        shot = screenshot(title, [[2, 2], [2, height - 3], [width - 3, height - 3]])
      }
      if (shot) {
        t.deepEqual(shot, [[255, 0, 0], [0, 255, 0], [255, 0, 0]], 'the resized window shows the frame')
      }
      t.equal(gl.getError(), gl.NO_ERROR)
      window.destroy()
      t.throws(() => gl.swap(), /window is destroyed/)
      gl.getExtension('STACKGL_destroy_context').destroy()
      t.end()
    })
    window.setSizeInPixels(96, 80)
  })
}

tape('swap waits for the display unless the swap interval is 0', { skip: !available }, function (t) {
  const window = openWindow('gl-window-swap-interval')
  const gl = createContext(window.pixelWidth, window.pixelHeight, {}, { window })

  function swapTime () {
    for (let i = 0; i < 3; i++) {
      gl.swap()
    }
    const start = process.hrtime.bigint()
    for (let i = 0; i < 20; i++) {
      gl.swap()
    }
    return Number(process.hrtime.bigint() - start) / 1e6
  }

  const synced = swapTime()
  gl.setSwapInterval(0)
  const immediate = swapTime()
  gl.setSwapInterval(1)
  const resynced = swapTime()
  t.ok(synced > 3 * immediate, `swap is synchronized by default: ${synced.toFixed(1)}ms against ${immediate.toFixed(1)}ms`)
  t.ok(resynced > 3 * immediate, `swap is synchronized again: ${resynced.toFixed(1)}ms against ${immediate.toFixed(1)}ms`)

  window.destroy()
  t.throws(() => gl.setSwapInterval(0), /window is destroyed/)
  gl.getExtension('WEBGL_lose_context').loseContext()
  t.doesNotThrow(() => gl.setSwapInterval(0), 'setSwapInterval does nothing on a lost context')
  gl.getExtension('STACKGL_destroy_context').destroy()
  t.end()
})

function resizeTo (window, width, height) {
  return new Promise((resolve) => {
    const timer = setTimeout(() => {
      window.off('resize', onResize)
      resolve(false)
    }, 3000)
    const onResize = () => {
      if (window.width !== width || window.height !== height) { return }
      clearTimeout(timer)
      window.off('resize', onResize)
      resolve(true)
    }
    window.on('resize', onResize)
    window.setSize(width, height)
  })
}

async function openResizableWindow (title) {
  const window = sdl.video.createWindow({ title, width: 200, height: 150, opengl: true, resizable: true })
  if (process.env.I3SOCK) {
    await new Promise((resolve) => setTimeout(resolve, 300))
    spawnSync('i3-msg', [`[title="${title}"] floating enable`])
  }
  return window
}

tape('destroying the window releases its surface', { skip: !available }, async function (t) {
  const first = await openResizableWindow('gl-window-release-1')
  const gl = createContext(first.pixelWidth, first.pixelHeight, {}, { window: first })
  gl.clearColor(1, 0, 0, 1)
  for (const [width, height] of [[400, 300], [640, 360], [300, 200], [500, 500], [220, 160], [480, 270], [350, 350]]) {
    if (!await resizeTo(first, width, height)) {
      gl.getExtension('STACKGL_destroy_context').destroy()
      first.destroy()
      t.skip('the window manager did not resize the window')
      return
    }
    gl.getExtension('STACKGL_resize_drawingbuffer').resize(first.pixelWidth, first.pixelHeight)
    gl.clear(gl.COLOR_BUFFER_BIT)
    gl.swap()
  }
  first.destroy()
  t.throws(() => gl.swap(), /window is destroyed/)
  gl.clear(gl.COLOR_BUFFER_BIT)
  t.deepEqual(pixel(gl, 0, 0), [255, 0, 0, 255], 'the context still renders offscreen')

  const second = await openResizableWindow('gl-window-release-2')
  const gl2 = createContext(second.pixelWidth, second.pixelHeight, {}, { contextType: 'webgl2', window: second })
  gl2.clearColor(0, 0, 1, 1)
  gl2.clear(gl2.COLOR_BUFFER_BIT)
  t.deepEqual(pixel(gl2, 0, 0), [0, 0, 255, 255])
  t.doesNotThrow(() => gl2.swap(), 'a new window presents')
  gl.clear(gl.COLOR_BUFFER_BIT)
  t.deepEqual(pixel(gl, 0, 0), [255, 0, 0, 255], 'the old context still works')
  gl.getExtension('STACKGL_destroy_context').destroy()
  destroy(gl2, second)
})
