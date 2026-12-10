class WebGLDrawingBufferWrapper {
  constructor (framebuffer, color, depthStencil) {
    this._framebuffer = framebuffer
    this._color = color
    this._depthStencil = depthStencil
    this._samples = 0
    this._multisampleColor = 0
    this._resolveFramebuffer = 0
  }
}

module.exports = { WebGLDrawingBufferWrapper }
