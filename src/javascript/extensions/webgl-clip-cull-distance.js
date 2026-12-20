class WebGLClipCullDistance {
  constructor () {
    this.MAX_CLIP_DISTANCES_WEBGL = 0x0D32
    this.MAX_CULL_DISTANCES_WEBGL = 0x82F9
    this.MAX_COMBINED_CLIP_AND_CULL_DISTANCES_WEBGL = 0x82FA
    for (let i = 0; i < 8; i++) {
      this[`CLIP_DISTANCE${i}_WEBGL`] = 0x3000 + i
    }
  }
}

function getWebGLClipCullDistance (context) {
  let result = null
  const exts = context.getSupportedExtensions()

  if (exts && exts.indexOf('WEBGL_clip_cull_distance') >= 0) {
    result = new WebGLClipCullDistance()
  }

  return result
}

module.exports = { getWebGLClipCullDistance, WebGLClipCullDistance }
