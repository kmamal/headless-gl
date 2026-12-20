'use strict'

const tape = require('tape')
const createContext = require('../index')
const drawPixel = require('./util/draw-pixel')

const MAX_CLIP_DISTANCES_WEBGL = 0x0D32
const CLIP_DISTANCE0_WEBGL = 0x3000

const RED = [255, 0, 0, 255]
const GREEN = [0, 255, 0, 255]

const fragmentShader = `#version 300 es
precision mediump float;
out vec4 color;
void main() {
  color = vec4(0.0, 1.0, 0.0, 1.0);
}`

function drawWithDistance (gl, statement) {
  gl.clearColor(1, 0, 0, 1)
  gl.clear(gl.COLOR_BUFFER_BIT)
  return drawPixel(gl, fragmentShader, null, `#version 300 es
#extension GL_ANGLE_clip_cull_distance : require
layout(location = 0) in vec2 position;
void main() {
  ${statement}
  gl_Position = vec4(position, 0.0, 1.0);
}`)
}

tape('WEBGL_clip_cull_distance: WebGL1', function (t) {
  const gl = createContext(1, 1, {}, { contextType: 'webgl' })

  t.notOk(gl.getSupportedExtensions().includes('WEBGL_clip_cull_distance'), 'not listed by getSupportedExtensions')
  t.equal(gl.getExtension('WEBGL_clip_cull_distance'), null, 'not available')

  gl.getExtension('STACKGL_destroy_context').destroy()
  t.end()
})

tape('WEBGL_clip_cull_distance: WebGL2', function (t) {
  const gl = createContext(1, 1, {}, { contextType: 'webgl2' })

  t.equal(gl.getParameter(MAX_CLIP_DISTANCES_WEBGL), null, 'getParameter returns null before it is enabled')
  t.equal(gl.getError(), gl.INVALID_ENUM, 'getParameter sets INVALID_ENUM before it is enabled')
  gl.enable(CLIP_DISTANCE0_WEBGL)
  t.equal(gl.getError(), gl.INVALID_ENUM, 'enable sets INVALID_ENUM before it is enabled')

  const ext = gl.getExtension('WEBGL_clip_cull_distance')
  const debugInfo = gl.getExtension('WEBGL_debug_renderer_info')
  if (!ext && /OpenGL ES/.test(gl.getParameter(debugInfo.UNMASKED_RENDERER_WEBGL))) {
    t.skip('the opengles backend may have no WEBGL_clip_cull_distance')
    gl.getExtension('STACKGL_destroy_context').destroy()
    t.end()
    return
  }

  t.ok(ext, 'available')
  t.ok(gl.getSupportedExtensions().includes('WEBGL_clip_cull_distance'), 'listed by getSupportedExtensions')
  t.equal(ext.MAX_CLIP_DISTANCES_WEBGL, MAX_CLIP_DISTANCES_WEBGL, 'MAX_CLIP_DISTANCES_WEBGL')
  t.equal(ext.MAX_CULL_DISTANCES_WEBGL, 0x82F9, 'MAX_CULL_DISTANCES_WEBGL')
  t.equal(ext.MAX_COMBINED_CLIP_AND_CULL_DISTANCES_WEBGL, 0x82FA, 'MAX_COMBINED_CLIP_AND_CULL_DISTANCES_WEBGL')
  for (let i = 0; i < 8; i++) {
    t.equal(ext[`CLIP_DISTANCE${i}_WEBGL`], CLIP_DISTANCE0_WEBGL + i, `CLIP_DISTANCE${i}_WEBGL`)
  }

  t.ok(gl.getParameter(ext.MAX_CLIP_DISTANCES_WEBGL) >= 8, 'at least 8 clip distances')
  t.equal(typeof gl.getParameter(ext.MAX_CULL_DISTANCES_WEBGL), 'number', 'MAX_CULL_DISTANCES_WEBGL is a number')
  t.equal(typeof gl.getParameter(ext.MAX_COMBINED_CLIP_AND_CULL_DISTANCES_WEBGL), 'number', 'MAX_COMBINED_CLIP_AND_CULL_DISTANCES_WEBGL is a number')
  t.equal(gl.getParameter(ext.CLIP_DISTANCE0_WEBGL), false, 'getParameter returns false at first')
  t.equal(gl.isEnabled(ext.CLIP_DISTANCE0_WEBGL), false, 'isEnabled returns false at first')

  t.deepEqual(drawWithDistance(gl, 'gl_ClipDistance[0] = -1.0;'), GREEN, 'a negative clip distance does not clip while disabled')

  gl.enable(ext.CLIP_DISTANCE0_WEBGL)
  t.equal(gl.isEnabled(ext.CLIP_DISTANCE0_WEBGL), true, 'isEnabled returns true once enabled')
  t.equal(gl.getParameter(ext.CLIP_DISTANCE0_WEBGL), true, 'getParameter returns true once enabled')
  t.deepEqual(drawWithDistance(gl, 'gl_ClipDistance[0] = -1.0;'), RED, 'a negative clip distance clips once enabled')
  t.deepEqual(drawWithDistance(gl, 'gl_ClipDistance[0] = 1.0;'), GREEN, 'a positive clip distance does not clip')

  gl.disable(ext.CLIP_DISTANCE0_WEBGL)
  t.equal(gl.isEnabled(ext.CLIP_DISTANCE0_WEBGL), false, 'isEnabled returns false once disabled')

  if (gl.getParameter(ext.MAX_CULL_DISTANCES_WEBGL) > 0) {
    t.deepEqual(drawWithDistance(gl, 'gl_CullDistance[0] = -1.0;'), RED, 'a negative cull distance culls')
    t.deepEqual(drawWithDistance(gl, 'gl_CullDistance[0] = 1.0;'), GREEN, 'a positive cull distance does not cull')
  }
  t.equal(gl.getError(), gl.NO_ERROR, 'no GL errors')

  gl.getExtension('STACKGL_destroy_context').destroy()
  t.end()
})
