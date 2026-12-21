# @kmamal/gl

[![Package](https://img.shields.io/npm/v/%2540kmamal%252Fgl)](https://www.npmjs.com/package/@kmamal/gl)
[![Dependencies](https://img.shields.io/librariesio/release/npm/@kmamal/gl)](https://libraries.io/npm/@kmamal%2Fgl)
[![License: BSD-2-Clause](https://img.shields.io/badge/License-BSD--2--Clause-blue.svg)](https://opensource.org/licenses/BSD-2-Clause)

Fork of [`headless-gl`](https://github.com/stackgl/headless-gl#readme) that can draw directly to windows via [`@kmamal/sdl`](https://github.com/kmamal/node-sdl#readme).

It should work on Linux (X11 and Wayland), Mac, and Windows.
Prebuilt binaries exist for x64 and arm architectures on all supported platforms.

## Installation

```sh
npm install @kmamal/gl
```

The prebuilt binaries come in a separate package for each platform, like `@kmamal/gl-linux-x64`, which npm installs automatically as an optional dependency.
No install scripts run, so there is nothing to approve.
Don't install with `--omit=optional`, since that leaves out the binaries.
On a platform without prebuilt binaries, follow the instructions for [building from source](https://github.com/kmamal/headless-gl/blob/master/docs/building-from-source.md).

## Examples

```js
const sdl = require('@kmamal/sdl')
const createContext = require('@kmamal/gl')

const window = sdl.video.createWindow({
  title: "Hello, World!",
  opengl: true,
})

// Clear screen to red
const { pixelWidth: width, pixelHeight: height } = window
const gl = createContext(width, height, {}, { window })
gl.clearColor(1, 0, 0, 1)
gl.clear(gl.COLOR_BUFFER_BIT)
gl.swap()
```

## Documentation

This document only covers what the fork changes.
For everything else see [`headless-gl`'s README](https://github.com/stackgl/headless-gl/blob/v10.0.0-rc.1/README.md).

## Differences from `headless-gl`

### Rendering to a window

Call `createContext` or `createCanvas` with the `window` option.
The window must have been created with `opengl: true`, otherwise creating the context fails.

Contexts created this way have these differences from headless contexts:

* `gl.swap()` presents the frame, and then clears the drawing buffer unless `preserveDrawingBuffer` is set, as a browser does.
* `gl.swap()` waits for the display's refresh (V-Sync) by default. `gl.setSwapInterval(0)` turns that off and `gl.setSwapInterval(1)` turns it back on.
* `drawingBufferWidth` and `drawingBufferHeight` do not follow the window. When the window is resized, call `gl.getExtension('STACKGL_resize_drawingbuffer').resize(pixelWidth, pixelHeight)` or set the canvas's `width` and `height` to update them.
* EGL allows one surface per window, so destroy a window's context before creating another one on the same window.
* The `'swiftshader'` backend can't present to a window.
* On Wayland only the `'vulkan'` backend can present to a window, so that's what `'auto'` chooses there.

### Antialiasing

To follow browser behavior more closely, headless and window contexts both enable antialiasing by default.
Pass `antialias: false` in the context attributes to get `headless-gl`'s behavior back.
If antialiasing is enabled, but the platform cannot multisample, the context falls back to a non-antialiased drawing buffer and `getContextAttributes().antialias` reports `false`.

### Worker threads

The library can be loaded in `worker_threads`, and each thread can create and use its own contexts.
A context belongs to the thread that created it and is destroyed when that thread exits.

An SDL window can only be created on the main thread, but a worker can still render to it directly from its own thread.
Post the window's `native` value to the worker, and pass `{ native }` as the `window` option there:

```js
// main thread
const window = sdl.video.createWindow({ opengl: true })
const worker = new Worker('./render.js', { workerData: { native: window.native, width: window.pixelWidth, height: window.pixelHeight } })

// render.js
const { native, width, height } = workerData
const gl = createContext(width, height, {}, { window: { native } })
```

The main thread also has to forward any resize events to the worker, and it must stop the worker before it destroys the window.

ANGLE's OpenGL backends run every context on the same native context, so with them only one thread at a time may hold contexts: rendering from a worker works as long as the main thread has no contexts of its own.
Creating a context while another thread holds some fails, for headless contexts too.
The `'swiftshader'` and `'vulkan'` [backends](https://github.com/stackgl/headless-gl/blob/v10.0.0-rc.1/README.md#backends) let several threads render at once.

### The `'vulkan'` backend

On Linux, `backend: 'vulkan'` renders with the system's Vulkan.
Like `'opengles'` it's in beta, and `'auto'` never chooses it, except for a window on Wayland.
It can't be used in the same process as `'swiftshader'`, because ANGLE runs both on the same display.

### Extensions

These extensions are available in addition to the ones in `headless-gl`:

* `WEBGL_lose_context`: `loseContext()` and `restoreContext()`, together with the `webglcontextlost` and `webglcontextrestored` events on the canvas. As in browsers, a context is only restored if a `webglcontextlost` listener called `preventDefault()`.
* `EXT_clip_control`: `clipControlEXT(origin, depth)`, for a clip space with an upper left origin or with depths from 0 to 1, as a reversed depth buffer needs.
* `WEBGL_clip_cull_distance`: `gl_ClipDistance` and `gl_CullDistance` in WebGL 2 shaders, enabled per plane with `CLIP_DISTANCE0_WEBGL` to `CLIP_DISTANCE7_WEBGL`.
* `WEBGL_compressed_texture_etc` and `WEBGL_compressed_texture_astc`: compressed texture formats. Use `getSupportedExtensions()` to see which ones the platform supports.
