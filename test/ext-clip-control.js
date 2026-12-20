'use strict'

const tape = require('tape')
const createContext = require('../index')
const drawPixel = require('./util/draw-pixel')

const CLIP_ORIGIN_EXT = 0x935C
const CLIP_DEPTH_MODE_EXT = 0x935D

const RED = [255, 0, 0, 255]
const GREEN = [0, 255, 0, 255]

const fragmentShader = `precision mediump float;
void main() {
  gl_FragColor = vec4(0.0, 1.0, 0.0, 1.0);
}`

function drawColumn (gl, position) {
  gl.clearColor(1, 0, 0, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  drawPixel(gl, fragmentShader, null, `attribute vec2 position;
void main() {
  gl_Position = ${position};
}`)
  const pixels = new Uint8Array(8)
  gl.readPixels(0, 0, 1, 2, gl.RGBA, gl.UNSIGNED_BYTE, pixels)
  return [[...pixels.subarray(0, 4)], [...pixels.subarray(4)]]
}

function drawLowerHalf (gl) {
  return drawColumn(gl, 'vec4(position.x, position.y * 0.5 - 1.25, 0.0, 1.0)')
}

function drawInFrontOfZero (gl) {
  return drawColumn(gl, 'vec4(position, -0.5, 1.0)')
}

for (const webgl2 of [false, true]) {
  tape(`EXT_clip_control: WebGL${webgl2 ? 2 : 1}`, function (t) {
    const gl = createContext(1, 2, { antialias: false }, { contextType: webgl2 ? 'webgl2' : 'webgl' })

    t.equal(gl.getParameter(CLIP_ORIGIN_EXT), null, 'getParameter returns null before it is enabled')
    t.equal(gl.getError(), gl.INVALID_ENUM, 'getParameter sets INVALID_ENUM before it is enabled')

    const ext = gl.getExtension('EXT_clip_control')
    const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
    if (!ext && /OpenGL ES/.test(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL))) {
      t.skip('the opengles backend may have no EXT_clip_control')
      gl.getExtension('STACKGL_destroy_context').destroy()
      t.end()
      return
    }

    t.ok(ext, 'available')
    t.ok(gl.getSupportedExtensions().includes('EXT_clip_control'), 'listed by getSupportedExtensions')
    t.equal(ext.LOWER_LEFT_EXT, 0x8CA1, 'LOWER_LEFT_EXT')
    t.equal(ext.UPPER_LEFT_EXT, 0x8CA2, 'UPPER_LEFT_EXT')
    t.equal(ext.NEGATIVE_ONE_TO_ONE_EXT, 0x935E, 'NEGATIVE_ONE_TO_ONE_EXT')
    t.equal(ext.ZERO_TO_ONE_EXT, 0x935F, 'ZERO_TO_ONE_EXT')
    t.equal(ext.CLIP_ORIGIN_EXT, CLIP_ORIGIN_EXT, 'CLIP_ORIGIN_EXT')
    t.equal(ext.CLIP_DEPTH_MODE_EXT, CLIP_DEPTH_MODE_EXT, 'CLIP_DEPTH_MODE_EXT')

    t.equal(gl.getParameter(ext.CLIP_ORIGIN_EXT), ext.LOWER_LEFT_EXT, 'the lower left origin at first')
    t.equal(gl.getParameter(ext.CLIP_DEPTH_MODE_EXT), ext.NEGATIVE_ONE_TO_ONE_EXT, 'the negative one to one depth mode at first')
    t.deepEqual(drawLowerHalf(gl), [GREEN, RED], 'the lower half of clip space is the bottom row')
    t.deepEqual(drawInFrontOfZero(gl), [GREEN, GREEN], 'negative clip depths are drawn')

    ext.clipControlEXT(ext.UPPER_LEFT_EXT, ext.ZERO_TO_ONE_EXT)
    t.equal(gl.getParameter(ext.CLIP_ORIGIN_EXT), ext.UPPER_LEFT_EXT, 'getParameter returns the upper left origin once set')
    t.equal(gl.getParameter(ext.CLIP_DEPTH_MODE_EXT), ext.ZERO_TO_ONE_EXT, 'getParameter returns the zero to one depth mode once set')
    t.deepEqual(drawLowerHalf(gl), [RED, GREEN], 'the lower half of clip space is the top row with the upper left origin')
    t.deepEqual(drawInFrontOfZero(gl), [RED, RED], 'negative clip depths are clipped with the zero to one depth mode')
    t.equal(gl.getError(), gl.NO_ERROR, 'no GL errors')

    ext.clipControlEXT(gl.TRIANGLES, ext.ZERO_TO_ONE_EXT)
    t.equal(gl.getError(), gl.INVALID_ENUM, 'an origin that is not one sets INVALID_ENUM')
    ext.clipControlEXT(ext.UPPER_LEFT_EXT, gl.TRIANGLES)
    t.equal(gl.getError(), gl.INVALID_ENUM, 'a depth mode that is not one sets INVALID_ENUM')
    t.equal(gl.getParameter(ext.CLIP_ORIGIN_EXT), ext.UPPER_LEFT_EXT, 'and leaves the origin as it was')
    t.equal(gl.getParameter(ext.CLIP_DEPTH_MODE_EXT), ext.ZERO_TO_ONE_EXT, 'and the depth mode as it was')

    ext.clipControlEXT(ext.LOWER_LEFT_EXT, ext.NEGATIVE_ONE_TO_ONE_EXT)
    t.deepEqual(drawLowerHalf(gl), [GREEN, RED], 'the lower half is the bottom row again')
    t.deepEqual(drawInFrontOfZero(gl), [GREEN, GREEN], 'negative clip depths are drawn again')
    t.equal(gl.getError(), gl.NO_ERROR, 'no GL errors')

    gl.getExtension('STACKGL_destroy_context').destroy()
    t.end()
  })
}
