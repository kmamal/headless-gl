// The window option of a canvas: an @kmamal/sdl window created with { opengl: true }, which the canvas's context presents to with swap, or null when there's none.
function requestedWindow (options) {
  const window = options && typeof options === 'object' ? options.window : undefined
  if (window === undefined || window === null) {
    return null
  }
  if (typeof window !== 'object' || !('native' in window)) {
    throw new TypeError('window must be an @kmamal/sdl window')
  }
  return window
}

// The window's native handle, which the native code creates the context's surface from.
function windowHandle (window) {
  if (window.destroyed) {
    throw new Error('window is destroyed')
  }
  const handle = window.native && window.native.gl
  if (!ArrayBuffer.isView(handle)) {
    throw new Error('window has no OpenGL handle, create it with { opengl: true }')
  }
  return handle
}

// On Linux and the BSDs the handle starts with the window system: 1 for X11 and 2 for Wayland.
function isWaylandHandle (handle) {
  if (!['linux', 'freebsd', 'openbsd', 'netbsd'].includes(process.platform)) {
    return false
  }
  return new DataView(handle.buffer, handle.byteOffset, handle.byteLength).getBigUint64(0, true) === 2n
}

function releaseOnClose (ctx) {
  const window = ctx._window
  if (typeof window.once !== 'function') {
    return
  }
  ctx._onWindowClose = () => ctx._releaseWindow()
  window.once('close', ctx._onWindowClose)
}

function stopReleaseOnClose (ctx) {
  if (ctx._onWindowClose) {
    ctx._window.off('close', ctx._onWindowClose)
    ctx._onWindowClose = null
  }
}

module.exports = { requestedWindow, windowHandle, isWaylandHandle, releaseOnClose, stopReleaseOnClose }
