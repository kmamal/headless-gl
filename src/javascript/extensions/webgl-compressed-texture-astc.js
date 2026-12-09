const BLOCKS = ['4x4', '5x4', '5x5', '6x5', '6x6', '8x5', '8x6', '8x8', '10x5', '10x6', '10x8', '10x10', '12x10', '12x12']

class WebGLCompressedTextureASTC {
  constructor () {
    for (let i = 0; i < BLOCKS.length; i++) {
      this[`COMPRESSED_RGBA_ASTC_${BLOCKS[i]}_KHR`] = 0x93B0 + i
      this[`COMPRESSED_SRGB8_ALPHA8_ASTC_${BLOCKS[i]}_KHR`] = 0x93D0 + i
    }
  }

  getSupportedProfiles () {
    return ['ldr']
  }
}

function getWebGLCompressedTextureASTC (context) {
  let result = null
  const exts = context.getSupportedExtensions()

  if (exts && exts.indexOf('WEBGL_compressed_texture_astc') >= 0) {
    result = new WebGLCompressedTextureASTC()
  }

  return result
}

module.exports = { getWebGLCompressedTextureASTC, WebGLCompressedTextureASTC }
