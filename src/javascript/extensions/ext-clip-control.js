const { gl } = require('../native-gl')

class EXTClipControl {
  constructor (ctx) {
    this.LOWER_LEFT_EXT = 0x8CA1
    this.UPPER_LEFT_EXT = 0x8CA2
    this.NEGATIVE_ONE_TO_ONE_EXT = 0x935E
    this.ZERO_TO_ONE_EXT = 0x935F
    this.CLIP_ORIGIN_EXT = 0x935C
    this.CLIP_DEPTH_MODE_EXT = 0x935D

    this._ctx = ctx
  }

  clipControlEXT (origin, depth) {
    gl.clipControlEXT.call(this._ctx, origin | 0, depth | 0)
  }
}

function getEXTClipControl (context) {
  let result = null
  const exts = context.getSupportedExtensions()

  if (exts && exts.indexOf('EXT_clip_control') >= 0) {
    result = new EXTClipControl(context)
  }

  return result
}

module.exports = { getEXTClipControl, EXTClipControl }
