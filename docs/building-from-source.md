# Building from source

`@kmamal/gl` ships its prebuilt binaries in a separate package for each supported platform (`@kmamal/gl-linux-x64`, `@kmamal/gl-darwin-arm64`, `@kmamal/gl-win32-x64`, ...).
Nothing runs at install time, so on a platform without prebuilt binaries (like musl-based Linux), or if you want your own build, you have to build the package yourself.
There are two ways to do that, described below.

At runtime, the package looks for the binaries in this order:

1. The folder in `GL_DIST`, if that variable is set.
2. The package's own `dist/` folder, where an in-place build puts them.
3. The prebuilt package for the current platform.

## Prerequisites

You need [node-gyp](https://github.com/nodejs/node-gyp#installation) with all its dependencies.
On Ubuntu, `scripts/install-deps-ubuntu.sh` installs them.

You don't need to build ANGLE.
The build downloads prebuilt ANGLE and SwiftShader libraries from upstream's `angle-electron-*` release and checks their SHA-256 sums.
Without network access, set `HEADLESS_GL_ANGLE_MIRROR` to a URL or a local folder that holds the same `.gz` files.
On musl-based Linux, the build uses the musl ANGLE libraries in `deps/linuxmusl*`, which only exist in a clone of the repository.

## Building in place

Add the packages that the build needs to your own project:

```bash
npm install node-gyp detect-libc
```

Then run the build inside the installed package:

```bash
npm explore @kmamal/gl -- npm run build-from-source
```

The binaries land in `node_modules/@kmamal/gl/dist/`, and take precedence over the prebuilt package.
Reinstalling the package (for example with `npm ci`) deletes them, so you have to run the build again afterwards.

## Building in a clone

Clone the repository and build it there:

```bash
git clone https://github.com/kmamal/headless-gl.git
cd headless-gl
npm install
npm run build
```

Then point your project at the result by setting `GL_DIST` to the clone's `dist/` folder when you run it:

```bash
GL_DIST=/path/to/headless-gl/dist node app.js
```

This works however deep `@kmamal/gl` is nested in your dependencies (for example under `@kmamal/three`), and survives reinstalls.
You can also copy `dist/` anywhere you like (for example next to a packaged app) and point `GL_DIST` at the copy.

## Contributing

These npm scripts in `package.json` can help you:

- `npm run clean` deletes all folders that the build creates, as well as `node_modules`.
- `npm run build-from-source` is the same as `build`, under the name that the other `@kmamal` binding packages use for in-place builds.
- `npm run build` calls `node-gyp` to build the package and collects the addon, ANGLE and the license texts into `dist/`.
- `GL_FROM_SOURCE=1 npm test` runs `build` before the tests.

I normally run `npm run clean` to start fresh, run `npm i` once, and then run `npm run build` to rebuild the package as I make changes.
