English | [简体中文](./README-zh.md)
# vite-plugin-federation

<p align="center">
  <a href="https://bestpractices.coreinfrastructure.org/projects/5752"><img src="https://bestpractices.coreinfrastructure.org/projects/5752/badge"></a>
  <a href="https://api.securityscorecards.dev/projects/github.com/originjs/vite-plugin-federation"><img src="https://api.securityscorecards.dev/projects/github.com/originjs/vite-plugin-federation/badge"></a>
  <a href="https://github.com/originjs/vite-plugin-federation/actions/workflows/ci.yml"><img src="https://github.com/originjs/vite-plugin-federation/actions/workflows/ci.yml/badge.svg?branch=main" alt="Build Status"></a>
  <a href="https://www.npmjs.com/package/@originjs/vite-plugin-federation"><img src="https://badgen.net/npm/v/@originjs/vite-plugin-federation" alt="Version"></a>
  <a href="https://nodejs.org/en/about/releases/"><img src="https://img.shields.io/node/v/vite.svg" alt="Node Compatibility"></a>
  <a href="https://www.npmjs.com/package/@originjs/vite-plugin-federation"><img src="https://badgen.net/npm/license/@originjs/vite-plugin-federation" alt="License"></a>
 </p>

A Vite/Rollup plugin which support Module Federation.
Inspired by Webpack and compatible with [Webpack Module Federation](https://webpack.js.org/concepts/module-federation/).

## Navigation

- [Running results](#running-results)
- [Install](#install)
- [Usage](#usage)
- [Example projects](#example-projects)
- [Compatibility](#compatibility)
- [Features](#features)
- [Configuration](#configuration)
- [Runtime add remotes with `virtual:__federation__`](#runtime-add-remotes-with-virtual__federation__)
- [Add other example projects?](#add-other-example-projects)
- [FAQ](#faq)
- [Star History](#star-history)
- [Wiki](#wiki)

## Running results

![Preview](./README-Preview.gif)

## Install

```
npm install @originjs/vite-plugin-federation --save-dev
```

or

```
yarn add @originjs/vite-plugin-federation --dev
```

or

```
pnpm add -D @originjs/vite-plugin-federation
```

## Usage
Using the `Module Federation` usually requires more than 2 projects, one as the `host side` and one as the `remote side`.
#### Step 1: Configure the remote side.
- for a vite project, modify `vite.config.js`:

```js
// vite.config.js
import federation from "@originjs/vite-plugin-federation";
export default {
    plugins: [
        federation({
            name: 'remote-app',
            filename: 'remoteEntry.js',
            // Modules to expose
            exposes: {
                './Button': './src/Button.vue',
            },
            shared: ['vue']
        })
    ]
}
```

- for a rollup project, modify `rollup.config.js`:

```js
// rollup.config.js
import federation from '@originjs/vite-plugin-federation'
export default {
    input: 'src/index.js',
    plugins: [
        federation({
            name: 'remote-app',
            filename: 'remoteEntry.js',
            // Modules to expose
            exposes: {
                './Button': './src/button',
            },
            shared: ['vue']
        })
    ]
}
```

#### Step 2: Configure the host side

- for a vite project, modify `vite.config.js`:

```js
// vite.config.js
import federation from "@originjs/vite-plugin-federation";
export default {
    plugins: [
        federation({
            name: 'host-app',
            remotes: {
                remote_app: "http://localhost:5001/assets/remoteEntry.js",
            },
            shared: ['vue']
        })
    ]
}
```

- for a rollup project, modify `rollup.config.js`:

```js
// rollup.config.js
import federation from '@originjs/vite-plugin-federation'
export default {
    input: 'src/index.js',
    plugins: [
        federation({
            name: 'host-app',
            remotes: {
                remote_app: "http://localhost:5001/remoteEntry.js",
            },
            shared: ['vue']
        })
    ]
}
```

#### Step 3: Using remote modules on the host side

Using a Vue project as an example

```js
import { createApp, defineAsyncComponent } from "vue";
const app = createApp(Layout);
...
const RemoteButton = defineAsyncComponent(() => import("remote_app/Button"));
app.component("RemoteButton", RemoteButton);
app.mount("#root");
```
Using remote components in templates

```vue
<template>
    <div>
        <RemoteButton />
    </div>
</template>
```

## Example projects

| Examples                                                                                                                                | Host                                  | Remote                              |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------- |
| [basic-host-remote](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/basic-host-remote)                   | `rollup`+`esm`                        | `rollup`+`esm`                      |
| [react-in-vue](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/react-in-vue)                             | `vite`+`esm` (Vue)                    | `vite`+`esm` (React)                |
| [react-vite](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/react-vite)                                 | `vite`+`esm` (React)                  | `vite`+`esm` (React)                |
| [simple-react-esm](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/simple-react-esm)                     | `rollup`+`esm`                        | `rollup`+`esm`                      |
| [simple-react-systemjs](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/simple-react-systemjs)           | `rollup`+`systemjs`                   | `rollup`+`systemjs`                 |
| [simple-react-webpack](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/simple-react-webpack)             | `rollup`+`systemjs`                   | `webpack`+`systemjs`                |
| [vue3-advanced-demo](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-advanced-demo)                 | `vite`+`esm` <br/>`vue-router`/`pinia` | `vite`+`esm`<br/>`vue-router`/`pinia` |
| [vue3-demo-esm](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-esm)                           | `vite`+`esm`<br/>runtime remotes      | `vite`+`esm`                        |
| [vue3-demo-esm-expose-store](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-esm-expose-store) | `vite`+`esm`                          | `vite`+`esm`<br/>exposes a `pinia` store |
| [vue3-demo-esm-shared-store](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-esm-shared-store) | `vite`+`esm`<br/>`packagePath` shared | `vite`+`esm`                        |
| [vue3-demo-systemjs](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-systemjs)                 | `vite`+`systemjs`                     | `vite`+`systemjs`                   |
| [vue3-demo-webpack-esm-esm](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-esm-esm)   | `vite/webpack`+`esm`                  | `vite/webpack`+`esm`                |
| [vue3-demo-webpack-esm-var](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-esm-var)   | `vite`+`esm`                          | `webpack`+`var`                     |
| [vue3-demo-webpack-systemjs](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-systemjs) | `vite`+`systemjs`                     | `webpack`+`systemjs`                |
| [webpack-host](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/webpack-host)                             | `webpack` (React)                     | `vite`+`esm` (React)                |

## Compatibility

* CI builds and tests the examples with Vite 7 and Rollup 4.
* Vite 8 (Rolldown) is not supported yet, see [#740](https://github.com/originjs/vite-plugin-federation/issues/740).

## Features
### Integration with Webpack
It is now possible to use Module Federation without the restrictions of `Vite` and `Webpack`! That is, you can choose to use the components exposed by `vite-plugin-federation` in `Webpack` or the components exposed by `Webpack ModuleFederationPlugin` in `Vite`. But you need to pay attention to the configuration in `remotes`, for different frameworks you need to specify `remotes.from` and `remotes.format` to make them work better. A couple of example projects can be found here.

* [vue3-demo-webpack-esm-esm](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-esm-esm)

* [vue3-demo-webpack-esm-var](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-esm-var)

* [vue3-demo-webpack-systemjs](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-systemjs)

* [webpack-host](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/webpack-host)

⚠️ **Note:**
1. `Vite` is relatively easy to use with the `Webpack` component, but `Webpack` is best used with the `vite-plugin-federation` component using the `esm` format, as the other formats lack complete test cases for now.

2. It is not recommended to mix `Vite` and `Webpack` in `React` projects, as there is no guarantee that `Vite/Rollup` and `Webpack` will generate the same `chunk` when packaging `commonjs`, which may cause problems with `shared`.

### Vite Dev mode

As Vite is built on esbuild in dev development mode, we provide separate support for dev mode to take advantage of Vite's high performance development server in the case of remote module deployment.

⚠️ **Note:**

* Only the Host side supports dev mode, the Remote side requires the RemoteEntry.js package to be generated using `vite build`. This is because Vite Dev mode is **Bundleless** and you can use `vite build --watch` to achieve a hot update effect.

### Static import

Static import and dynamic import of components are supported, the following shows the difference between the two methods, you can see examples of dynamic import and static import in the project in `examples`, here is a simple example.

+ Vue

```javascript
// dynamic import
const myButton = defineAsyncComponent(() => import('remote/myButton'));
app.component('my-button' , myButton);
// or
export default {
  name: 'App',
  components: {
    myButton: () => import('remote/myButton'),
  }
}
```
```javascript
// static import
import myButton from 'remote/myButton';
app.component('my-button' , myButton);
// or
export default {
  name: 'App',
  components: {
    myButton: myButton
  }
}
```

+ React

```js
// dynamic import
const myButton = React.lazy(() => import('remote/myButton'))

// static import
import myButton from 'remote/myButton'
```

⚠️ **Note:**
* Static imports of remote modules and imports of `shared` modules are compiled to [top-level `await`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await#browser_compatibility). Vite 7's default `build.target` supports it. With an older target, see the [FAQ](#error-top-level-await-is-not-available-in-the-configured-target-environment).

## Configuration

### `name: string`
The name of the container. On the remote side it is also used in the `window` key of [`dontAppendStylesToHead`](#exposes).

### `filename:string`
As the entry file of the remote module, not required, default is `remoteEntry.js`

### `transformFileTypes:string[]`
* Only used in dev mode (host side). The file types the plugin transforms default to `['.js', '.ts', '.jsx', '.tsx', '.mjs', '.cjs', '.vue', '.svelte']`. If other file types import remote or shared modules, add their extensions here; they are added to the defaults.


### `exposes`
* As the remote module, the list of components exposed to the public, required for the remote module.
```js
exposes: {
// 'externally exposed component name': 'externally exposed component address'
    './remote-simple-button': './src/components/Button.vue',
    './remote-simple-section': './src/components/Section.vue'
},
```

* If you need a more complex configuration
```js
exposes: {
    './remote-simple-button': {
        import: './src/components/Button.vue',
        dontAppendStylesToHead: true
    },
},
```
The `import` property is the address of the module. The chunk of an exposed module is always named `__federation_expose_<key>`.

The `dontAppendStylesToHead` property is used if you don't want the plugin to automatically append all styles of the exposed component to the `<head>` element, which is the default behavior. It's useful if your component uses a ShadowDOM and the global styles wouldn't affect it anyway. The plugin will then expose the addresses of the CSS files in the global `window` object, so that your exposed component can append the styles inside the ShadowDOM itself. The key under the `window` object used for styles will be `css__{name_of_the_app}__{key_of_the_exposed_component}`. In the above example it would be `css__App__./remote-simple-button`, assuming that the global `name` option is `App`. The value under this key is an array of strings, which contains the addresses of CSS files. In your exposed component you can iterate over this array and manually create `<link>` elements with `href` attribute set to the elements of the array like this:
```ts
const styleContainer = document.createElement("div");
const hrefs = window["css__App__./remote-simple-button"];

hrefs.forEach((href: string) => {
    const link = document.createElement('link')
    link.href = href
    link.rel = 'stylesheet'
    styleContainer.appendChild(link);
});
```

----
### `remotes`

The remote module entry file referenced as a local module

#### `external:string`
* remote module address, e.g. https://localhost:5011/remoteEntry.js
* You can simply configure it as follows

```js
remotes: {
    // 'remote module name': 'remote module entry file address'
    'remote-simple': 'http://localhost:5011/remoteEntry.js',
}
```
* Or do a slightly more complex configuration, if you need to use other fields
``` javascript
remotes: {
    'remote-simple': {
        external: 'http://localhost:5011/remoteEntry.js',
        format: 'var',
    }
}
```
#### `externalType: 'url'|'promise'`
* `default: 'url'`
* Set the type of external. To compute the address at runtime, set `externalType` to `'promise'` and set `external` to a **string of JavaScript code** that evaluates to a `Promise<string>`. The code is inserted into the bundle as is, so make sure it is valid, otherwise the build or the page will fail. For example:

``` js
remotes: {
    home: {
        external: `Promise.resolve('your url')`,
        externalType: 'promise'
    },
},

// or from network
remotes: {
    'remote-simple': {
        external: `fetch('your url').then(response=>response.json()).then(data=>data.url)`,
        externalType: 'promise'
    }
}
```

#### `format:'esm'|'systemjs'|'var'`

* `default:'esm'`
* Specify the format of the remote component, this is more effective when the host and the remote use different packaging formats, for example the host uses vite + esm and the remote uses webpack + var, in which case you need to specify `format: 'var'`
* With `format: 'var'` the remote entry is loaded with a `<script>` tag and the container is read from `window[<remote name>]`, so the key in `remotes` must match the remote's container `name`.

#### `from` : `'vite'|'webpack'`

* `default : 'vite'`
* Specify the source of the remote component, from `vite-plugin-federation` select `vite`, from `webpack` select `webpack`

----
### `shared`

Dependencies shared by local and remote modules. Local modules need to configure the dependencies of all used remote modules; remote modules need to configure the dependencies of externally provided components.

A shared module is matched by its import name. Both ESM `import` and CommonJS `require()` inside dependencies are routed to the shared copy, so for example `react/jsx-runtime`, `react-dom` and `use-sync-external-store` use the shared `react`. Subpaths are matched separately: `react-dom/client` is bundled into each app unless you share it too, but the `react-dom` it requires is the shared one.

#### `import: boolean`

* `default: true`
* The default is `true`, whether to add shared to the module, only for the `remote` side, `remote` will reduce some of the packaging time when this configuration is turned on, because there is no need to package some of the `shared`, but once there is no `shared` module available on the `host` side, it will report an error directly, because there is no fallback module available

#### `shareScope: string`

* `default: 'default'`
* Shared scope name. ⚠️ At the moment every shared module is registered in the `default` scope, so different `shareScope` values do not isolate shared modules. Keep the default.

#### `version: string`
Only works on `host` side, the version of the shared module provided is `version` of the `package.json` file in the shared package by default, you need to configure it manually only if you can't get `version` by this method. It must be an exact version such as `'18.2.0'`, not a range like `'^18.2.0'`, otherwise no `requiredVersion` will match it.

#### `requiredVersion: string`
Only for the `remote` side, it specifies the required version of the `host shared` used, when the version of the `host` side does not meet the `requiredVersion` requirement, it will use its own `shared` module and log a warning (`[federation] shared "<name>": provided version(s) ... do not satisfy requiredVersion ...`), provided that it is not configured with `import=false`. Not set by default, which accepts any provided version.

#### `packagePath: string`
* Allow custom packages to be shared via packagePath (previously limited to those under node_modules). Works in both dev and build mode.
For Example
You can only define similar shared
```js
shared :{
    packageName:{
        ...
    }
}
```
* packageName must be a package under node_modules, such as vue, react, etc., but you cannot define your own package.
But now you can share a custom package by specifying the package path, for example
```js
shared: {
    packageName: {
        packagePath: './src/a/index.js'
    }
}
```
* Import it by its key (`import { a } from 'packageName'`), because shared modules are matched by import name.

#### `generate : boolean`
* `default: true`
* generate a shared chunk file or not , if you make sure that the host side has a share that can be used, then you can set not to generate a shared file on the remote side to reduce the size of the remote's chunk file, which is only effective on the remote side, the host side will generate a shared chunk no matter what.
```js
shared: {
    packageName: {
        generate: false
    }
}
```

#### `modulePreload : boolean`
* `default: false`
* if true, the shared dependency bundle file append to html head as link modulepreload, only work in prod mode.
```js
shared: {
    packageName: {
        modulePreload: true
    }
}
```

## Runtime add remotes with `virtual:__federation__`
It is not always possible to define the list of remote applications in advance in `vite.config`. Some applications may load the list of these remotes asynchronously when the user visits the website. In such cases, you can use the `virtual:__federation__` API.

> Note: This is a virtual module, for a deeper understanding of virtual modules in Vite, see: https://vite.dev/guide/api-plugin#virtual-modules-convention

⚠️ The module is only generated when `remotes` contains at least one remote. With an empty `remotes: {}` the page fails with `ReferenceError: __rf_placeholder__shareScope is not defined`.

### API `virtual:__federation__`

Using methods from the `virtual:__federation__` module, you can implement dynamic loading of a remote application.

```ts
import {
  __federation_method_getRemote as getRemote,
  __federation_method_setRemote as setRemote,
  __federation_method_unwrapDefault as unwrapModule,
} from "virtual:__federation__";

const renderComponent = (name: string, component: unknown) => {
  throw Error("Not implemented");
}

const loadCrmPlugins = async () => {
  try {
    // e.g. [{ name: "crm", entry: "https://.../assets/remoteEntry.js", component: "./Button" }]
    const pluginsResponse = await fetch("some-backed.com/plugins");
    const pluginsJson = await pluginsResponse.json();

    const unresolvedPlugins = pluginsJson.map(async (plugin) => {
      setRemote(plugin.name, {
        url: plugin.entry,
        format: "esm",
        from: "vite",
      });

      // the second argument is the key in the remote's `exposes`, e.g. "./Button"
      const remoteModule = await getRemote(plugin.name, plugin.component);
      const remoteComponent = unwrapModule(remoteModule);
      renderComponent(plugin.name, remoteComponent);
    });

    await Promise.all(unresolvedPlugins);
  } catch (e) {
    console.error(e);
  }
};
```

Available methods:

<details>
<summary><strong>__federation_method_setRemote</strong></summary>

**Syntax**

```ts
/**
 * Adds a new remote to the shared map of all remotes on the page.
 * @param {string} name - The name of the remote.
 * @param {IRemoteConfig} config - The configuration of the remote.
 */
function __federation_method_setRemote(name: string, config: IRemoteConfig): void;
```

**Types**

```ts
interface IRemoteConfig {
    url: (() => Promise<string>) | string;
    format: "esm" | "systemjs" | "var";
    from: "vite" | "webpack";
}
```

</details>

<details>
<summary><strong>__federation_method_getRemote</strong></summary>

**Syntax**

```ts
/**
 * Returns a module from a remote.
 * @param {string} remoteName - The name of the remote.
 * @param {string} componentName - The key in the remote's `exposes`, e.g. "./Button".
 * @returns {Promise<unknown>} - The retrieved module.
 */
function __federation_method_getRemote(remoteName: string, componentName: string): Promise<unknown>;
```

</details>

<details>
<summary><strong>__federation_method_unwrapDefault</strong></summary>

**Syntax**

```ts
/**
 * Unwraps a module and returns its default export or the module itself.
 * @param {unknown} module - The module to unwrap.
 * @returns {unknown} - The default export or the module itself.
 */
function __federation_method_unwrapDefault(module: unknown): unknown;
```

</details>

<details>
<summary><strong>__federation_method_wrapDefault</strong></summary>

**Syntax**

```ts
/**
 * Checks for a default export and creates a wrapper if necessary.
 * @param {unknown} module - The module to process.
 * @param {boolean} need - A flag indicating whether to create a wrapper.
 * @returns {unknown} - The wrapped module or the original.
 */
function __federation_method_wrapDefault(module: unknown, need: boolean): unknown;
```

</details>

<details>
<summary><strong>__federation_method_ensure</strong></summary>

**Syntax**

```ts
/**
 * Checks if a module is initialized and initializes it if necessary.
 * @param {string} remoteName - The name of the remote.
 * @returns {Promise<unknown>} - The initialized remote.
 */
async function __federation_method_ensure(remoteName: string): Promise<unknown>;
```
</details>

---

### Using `virtual:__federation__` with TypeScript

If you are using TypeScript, define the module types using `declare module`.

<details>
<summary>declare module example</summary>

To ensure correct functionality in the TypeScript environment, describe the module in a `*.d.ts` file:

```ts
declare module "virtual:__federation__" {
  interface IRemoteConfig {
    url: (() => Promise<string>) | string;
    format: "esm" | "systemjs" | "var";
    from: "vite" | "webpack";
  }

  export function __federation_method_setRemote(
    name: string,
    config: IRemoteConfig,
  ): void;

  export function __federation_method_getRemote(
    name: string,
    exposedPath: string,
  ): Promise<unknown>;

  export function __federation_method_unwrapDefault(
    unwrappedModule: unknown,
  ): unknown;

  export function __federation_method_ensure(
    remoteName: string,
  ): Promise<unknown>;

  export function __federation_method_wrapDefault(
    module: unknown,
    need: boolean,
  ): unknown;
}
```
</details>

Now you can load remote applications without predefining them in `vite.config`.
- [Example vue3-demo-esm](https://github.com/originjs/vite-plugin-federation/blob/main/packages/examples/vue3-demo-esm/layout/src/Layout.vue)


## Add other example projects?

First of all, you need to determine whether the test is suitable for `dev` mode or `build&serve` mode, or both.

The test opens `localhost:5000` by default, so the `host` should listen on port `5000`. If it can't, add the example and its port to `portMap` in `packages/examples/vitestSetup-serve.ts` (and `vitestSetup-dev.ts`).

### How to set the test of `dev` mode or `build&serve` mode?

According to the file name of the test file, which lives in the example's `__tests__` directory.

For example, `vue3-demo-esm.dev&serve.spec.ts` means that tests will be built in `dev` mode and `build&serve` mode.

The `vue3-demo-esm.dev.spec.ts` will only build tests in `dev` mode, as summarized as follows

| Mode | File Name |
| ------------------------ | ------------------- |
| Only for `dev` mode | *.dev.spec.ts |
| Only for `build&serve` mode | *.serve.spec.ts |
| `dev` and `build&serve` mode | *.dev&serve.spec.ts |

The name must end in `.spec.ts` (or `.spec.js`), otherwise the test is not picked up.

### Testing in `Dev` mode

Since the current plug-in only supports the `dev` mode of `vite` on the `host` end, the `dev` mode test will execute the following code on the root path of the test project in turn.

1. `pnpm run dev:hosts`
2. `pnpm run serve:remotes` (started before the build, kept running)
3. `pnpm run build:remotes`
4. Wait until every port in the sub-packages' `serve` scripts (`--port <n>`) responds
5. Execute test cases
6. `pnpm run stop`

This also means that there are at least four instructions in the `package.json` file of the project in `dev` mode.

``` json
  "scripts": {
    "build:remotes": "pnpm --filter \"./remote\" build",
    "serve:remotes": "pnpm --filter \"./remote\" serve",
    "dev:hosts": "pnpm --filter \"./host\" dev",
    "stop": "kill-port --silent 5000 5001"
  }
```



### Testing in `Build&Serve` mode

The `build&serve` mode will execute the following instructions in turn

1. `pnpm run serve` (started before the build, kept running)
2. `pnpm run build`
3. Wait until every port in the sub-packages' `serve` scripts (`--port <n>`) responds
4. Execute test cases
5. `pnpm run stop`

This also means that there are at least three instructions in the `package.json` file of the project in `build&serve` mode.

``` json
  "scripts": {
    "build": "pnpm --parallel --filter \"./*\" build",
    "serve": "pnpm --parallel --filter \"./*\" serve",
    "stop": "kill-port --silent 5000 5001"
  }
```

`kill-port` comes from the `kill-port-process` dev dependency. Sub-packages are picked up by the repository's `pnpm-workspace.yaml`, and should depend on the plugin with `"@originjs/vite-plugin-federation": "workspace:*"`.

## FAQ

### ERROR: `Top-level` await is not available in the configured target environment

Static imports of remote modules and imports of `shared` modules use top-level `await`. Vite 7's default `build.target` already supports it. With an older Vite or a custom target, set `build.target` to `esnext`, which you can find at https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await to see the support for this feature in each browser.

```ts
build: {
    target: "esnext"
  }
```
or
```js
 build: {
    target: ["chrome89", "edge89", "firefox89", "safari15"]
 }
```

Or you can try using the plugin [`vite-plugin-top-level-await`](https://github.com/Menci/vite-plugin-top-level-await) to eliminate `top-level-await`, as demonstrated in [vue3-demo-esm](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-esm)

### Is not generating chunk properly?

Please check if you have started the project in `dev` mode with `vite`, currently only the fully pure host side can use `dev` mode, the `remote` side must use `build` mode to make the plugin take effect.



### React: `Cannot read properties of null (reading 'useState')` or `Invalid hook call`

These errors mean two copies of React are running on the page.

* Share `react` and `react-dom` on both sides, plus every library that holds React context and is used on both sides (e.g. `react-router-dom`, `react-redux`).
* Check the console for the `[federation] shared ... do not satisfy requiredVersion` warning. When versions don't match, the remote falls back to its own copy. On the host side, `version` must be an exact version.
* Up to 1.4.1, CommonJS dependencies (`react/jsx-runtime`, `react-dom`, `use-sync-external-store` used by zustand/react-redux/swr, React Compiler's `compiler-runtime`, UMD component libraries) always used a private copy of React bundled into the remote. This was fixed in [#756](https://github.com/originjs/vite-plugin-federation/pull/756).



### The remote module failed to load the share of the local module, for example`localhost/:1 Uncaught (in promise) TypeError: Failed to fetch dynamically imported module: http://your url`

In dev mode, the host's shared modules are served by the Vite dev server, and their address is built from `server.origin` (or `window.location.origin` when it isn't set) plus `base`. If the page is opened through a different address than the dev server (a proxy, another host or port), the address is wrong.

Solutions：

Set `server.origin` in the host's `vite.config.ts` to the address the dev server is reachable at:

```ts
export default defineConfig({
  server: {
    origin: "http://192.168.56.1:5100",
  },
})
```

### `ReferenceError: __rf_placeholder__shareScope is not defined`

The host has no remote in `remotes`. Configure at least one remote, also when the remotes are added at runtime with [`virtual:__federation__`](#runtime-add-remotes-with-virtual__federation__).

### error TS2307: Cannot find module
Add declarations in the d.ts file, like this
```ts
declare module "router-remote/*"{}
```

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=originjs/vite-plugin-federation&type=Date)](https://star-history.com/#originjs/vite-plugin-federation&Date)

## Wiki

[Detailed design](https://github.com/originjs/vite-plugin-federation/wiki)
