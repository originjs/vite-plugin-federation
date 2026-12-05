[English](./README.md) | 简体中文

# vite-plugin-federation

<p align="center">
  <a href="https://bestpractices.coreinfrastructure.org/projects/5752"><img src="https://bestpractices.coreinfrastructure.org/projects/5752/badge"></a>
  <a href="https://api.securityscorecards.dev/projects/github.com/originjs/vite-plugin-federation"><img src="https://api.securityscorecards.dev/projects/github.com/originjs/vite-plugin-federation/badge"></a>
  <a href="https://github.com/originjs/vite-plugin-federation/actions/workflows/ci.yml"><img src="https://github.com/originjs/vite-plugin-federation/actions/workflows/ci.yml/badge.svg?branch=main" alt="Build Status"></a>
  <a href="https://www.npmjs.com/package/@originjs/vite-plugin-federation"><img src="https://badgen.net/npm/v/@originjs/vite-plugin-federation" alt="Version"></a>
  <a href="https://nodejs.org/en/about/releases/"><img src="https://img.shields.io/node/v/vite.svg" alt="Node Compatibility"></a>
  <a href="https://www.npmjs.com/package/@originjs/vite-plugin-federation"><img src="https://badgen.net/npm/license/@originjs/vite-plugin-federation" alt="License"></a>
 </p>

支持模块联邦Module Federation的 Vite/Rollup 插件，可以与 [Webpack Module Federation](https://webpack.js.org/concepts/module-federation/) 兼容。

## 目录

- [运行效果](#运行效果)
- [安装](#安装)
- [使用](#使用)
- [示例工程](#示例工程)
- [兼容性](#兼容性)
- [特性](#特性)
- [配置项说明](#配置项说明)
- [使用 `virtual:__federation__` 在运行时添加远程模块](#使用-virtual__federation__-在运行时添加远程模块)
- [添加其他的Example工程？](#添加其他的example工程)
- [FAQ](#faq)
- [Star History](#star-history)
- [Wiki](#wiki)

## 运行效果

![Preview](./README-Preview.gif)

## 安装

```
npm install @originjs/vite-plugin-federation --save-dev
```

或者

```
yarn add @originjs/vite-plugin-federation --dev
```

或者

```
pnpm add -D @originjs/vite-plugin-federation
```

## 使用

使用Module Federation通常需要2个以上的工程，一个作为Host端，一个作为Remote端。

#### 步骤一：Remote端配置暴露的模块

* 使用Vite构建的项目，修改`vite.config.js`

```js
// vite.config.js
import federation from "@originjs/vite-plugin-federation";
export default {
    plugins: [
        federation({
            name: 'remote-app',
            filename: 'remoteEntry.js',
            // 需要暴露的模块
            exposes: {
                './Button': './src/Button.vue',
            },
            shared: ['vue']
        })
    ]
}
```
*  使用Rollup构建的项目，修改`rollup.config.js`

```js
// rollup.config.js
import federation from '@originjs/vite-plugin-federation'
export default {
    input: 'src/index.js',
    plugins: [
        federation({
            name: 'remote-app',
            filename: 'remoteEntry.js',
            // 需要暴露的模块
            exposes: {
                './Button': './src/button'
            },
            shared: ['vue']
        })
    ]
}
```

#### 步骤二：Host端配置远程模块入口

* 使用Vite构建的项目，修改`vite.config.js`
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
*  使用Rollup构建的项目，修改`rollup.config.js`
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

#### 步骤三：Host端使用远程模块

以Vue项目为例

```js
import { createApp, defineAsyncComponent } from "vue";
const app = createApp(Layout);
...
const RemoteButton = defineAsyncComponent(() => import("remote_app/Button"));
app.component("RemoteButton", RemoteButton);
app.mount("#root");
```

在模板中使用远程组件

```vue
<template>
    <div>
        <RemoteButton />
    </div>
</template>
```

## 示例工程

| Examples                                                                                                                                | Host                                  | Remote                              |
| --------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------- | ----------------------------------- |
| [basic-host-remote](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/basic-host-remote)                   | `rollup`+`esm`                        | `rollup`+`esm`                      |
| [react-in-vue](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/react-in-vue)                             | `vite`+`esm` (Vue)                    | `vite`+`esm` (React)                |
| [react-vite](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/react-vite)                                 | `vite`+`esm` (React)                  | `vite`+`esm` (React)                |
| [simple-react-esm](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/simple-react-esm)                     | `rollup`+`esm`                        | `rollup`+`esm`                      |
| [simple-react-systemjs](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/simple-react-systemjs)           | `rollup`+`systemjs`                   | `rollup`+`systemjs`                 |
| [simple-react-webpack](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/simple-react-webpack)             | `rollup`+`systemjs`                   | `webpack`+`systemjs`                |
| [vue3-advanced-demo](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-advanced-demo)                 | `vite`+`esm` <br/>`vue-router`/`pinia` | `vite`+`esm`<br/>`vue-router`/`pinia` |
| [vue3-demo-esm](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-esm)                           | `vite`+`esm`<br/>运行时添加远程模块     | `vite`+`esm`                        |
| [vue3-demo-esm-expose-store](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-esm-expose-store) | `vite`+`esm`                          | `vite`+`esm`<br/>暴露 `pinia` store  |
| [vue3-demo-esm-shared-store](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-esm-shared-store) | `vite`+`esm`<br/>`packagePath` 共享    | `vite`+`esm`                        |
| [vue3-demo-systemjs](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-systemjs)                 | `vite`+`systemjs`                     | `vite`+`systemjs`                   |
| [vue3-demo-webpack-esm-esm](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-esm-esm)   | `vite/webpack`+`esm`                  | `vite/webpack`+`esm`                |
| [vue3-demo-webpack-esm-var](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-esm-var)   | `vite`+`esm`                          | `webpack`+`var`                     |
| [vue3-demo-webpack-systemjs](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-systemjs) | `vite`+`systemjs`                     | `webpack`+`systemjs`                |
| [webpack-host](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/webpack-host)                             | `webpack` (React)                     | `vite`+`esm` (React)                |

## 兼容性

* CI 使用 Vite 7 和 Rollup 4 构建并测试示例工程。
* 暂不支持 Vite 8（Rolldown），见 [#740](https://github.com/originjs/vite-plugin-federation/issues/740)。

## 特性

### 与 Webpack 集成

现在可以不受 `Vite` 和 `Webpack` 的限制而使用Module Federation了! 也就是说，你可以选择在 `Webpack` 中使用 `vite-plugin-federation` 暴露的组件，也可以选择在 `Vite` 中使用 `Webpack ModuleFederationPlugin` 暴露的组件。但需要注意对于不同的打包框架，你需要指定 `remotes.from` 和 `remotes.format`属性以便使它们更好地工作。具体可以参考如下几个示例工程：

* [vue3-demo-webpack-esm-esm](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-esm-esm)

* [vue3-demo-webpack-esm-var](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-esm-var)

* [vue3-demo-webpack-systemjs](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-webpack-systemjs)

* [webpack-host](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/webpack-host)

⚠️**注意：**

1.  `Vite` 使用 `Webpack` 组件相对容易，但是 `Webpack` 使用 `vite-plugin-federation` 组件时最好使用 `esm` 格式，因为其他格式暂时缺少完整的测试用例。

2. `React` 项目中不建议 `Vite`和 `Webpack` 混合使用，因为现在无法保证 `Vite/Rollup` 和 `Webpack` 打包 `commonjs` 时生成一致的 `chunk`，这可能会导致使用`shared` 出现问题。

### Vite Dev开发模式支持

因为 Vite 在 dev开发模式下基于 esbuild构建，所以我们单独提供了对 dev 模式的支持，可以在远程模块部署的情况下，利用 Vite 的高性能开发服务器。

⚠️**注意：**

* 只有Host端支持dev模式，Remote端需要使用`vite build`生成RemoteEntry.js包。这是由于Vite Dev模式是**Bundleless**不打包的，您可以使用`vite build --watch`到达类似热更新的效果。

### 静态导入

支持组件的静态导入和动态导入，下面展示两种方式的区别，你可以在`examples`中的项目中看到动态导入和静态导入的例子，下面是一个简单的示例：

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
⚠️**注意：**

* 远程模块的静态导入和 `shared` 模块的导入都会编译成 [top-level `await`](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await#browser_compatibility)。Vite 7 默认的 `build.target` 已经支持；如果使用更旧的 target，请看 [FAQ](#error-top-level-await-is-not-available-in-the-configured-target-environment)。

## 配置项说明

### `name：string`
* 容器名称。在 Remote 端，它也用于 [`dontAppendStylesToHead`](#exposes) 的 `window` 键名。

### `filename：string`
* 作为远程模块的入口文件，非必填，默认为`remoteEntry.js`

### `transformFileTypes:string[]`
* 仅在 dev 模式（Host 端）下使用。插件处理的文件类型默认为`['.js','.ts','.jsx','.tsx','.mjs','.cjs','.vue','.svelte']`。如果其他类型的文件中导入了远程模块或共享模块，请把扩展名加到这个数组中，它们会追加到默认值之后。

### `exposes`

* 作为远程模块，对外暴露的组件列表，远程模块必填。
```js
exposes: {
    // '对外暴露的组件名称':'对外暴露的组件地址'
    './remote-simple-button': './src/components/Button.vue',
    './remote-simple-section': './src/components/Section.vue'
}
```

* 如果需要更复杂的配置
```js
exposes: {
    './remote-simple-button': {
        import: './src/components/Button.vue',
        dontAppendStylesToHead: true
    },
},
```
`import` 为模块地址。暴露模块的 chunk 名称固定为 `__federation_expose_<key>`。

`dontAppendStylesToHead` 用于不希望插件自动把暴露组件的样式追加到 `<head>` 中的场景（默认会追加），例如组件使用了 ShadowDOM，全局样式对它不起作用。开启后，插件会把 CSS 文件地址放到全局 `window` 对象上，由组件自己把样式插入 ShadowDOM。键名为 `css__{应用的 name}__{暴露组件的 key}`，在上面的例子中，假设全局 `name` 为 `App`，键名就是 `css__App__./remote-simple-button`。值是 CSS 文件地址组成的字符串数组，可以在组件中遍历它，创建 `<link>` 元素：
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
作为本地模块，引用的远端模块入口文件

#### `external:string`
* 远程模块地址，例如：https://localhost:5011/remoteEntry.js
* 你可以简单地进行如下配置

```js
remotes: {
    // '远端模块名称':'远端模块入口文件地址'
    'remote-simple': 'http://localhost:5011/remoteEntry.js',
}
```
* 或者做一个稍微复杂的配置，如果你需要使用其他字段的话

```javascript
remotes: {
    'remote-simple': {
        external: 'http://localhost:5011/remoteEntry.js',
        format: 'var',
        from: 'webpack'
    }
}
```

#### `externalType:'url'|'promise'`

* `default:'url'`

* 设置`external`的类型。如果需要在运行时计算地址，把 `externalType` 设为 `'promise'`，并把 `external` 设为一段**结果为 `Promise<string>` 的 JavaScript 代码字符串**。这段代码会原样插入到产物中，请确保它是正确的，否则会导致打包或页面运行失败。示例：
```js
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

#### `format` : `'esm'|'systemjs'|'var'`

* `default:'esm'`
* 指定远程组件的格式，当主机和远程端使用不同的打包格式时，这样做更有效，例如主机使用 `vite` + `esm`，远程使用 `webpack` + `var`，这时需要指定`format: 'var'`
* `format: 'var'` 时会用 `<script>` 标签加载远程入口，并从 `window[<远端模块名称>]` 读取容器，所以 `remotes` 中的 key 必须和远程容器的 `name` 一致。

#### `from` : `'vite'|'webpack'`

* `default : 'vite'`
* 指定远程组件的来源，来源于 `vite-plugin-federation` 选择 `vite`，来源于 `webpack` 选择 `webpack`

----
### `shared`

本地模块和远程模块共享的依赖。本地模块需配置所有使用到的远端模块的依赖；远端模块需要配置对外提供的组件的依赖。

共享模块按导入名称匹配。ESM 的 `import` 和依赖内部 CommonJS 的 `require()` 都会指向共享的那一份，例如 `react/jsx-runtime`、`react-dom`、`use-sync-external-store` 都会使用共享的 `react`。子路径单独匹配：`react-dom/client` 如果没有单独共享，会被打包进各自的应用，但它内部 require 的 `react-dom` 是共享的那一份。

#### `import: boolean`

* `default: true`
* 默认为 `true` ，是否加入shared共享该模块，仅对 `remote` 端生效，`remote` 开启该配置后，会减少部分打包时间，因为不需要打包部分` shared`，但是一旦 `host` 端没有可用的 `shared` 模块，会直接报错，因为没有可用的回退模块

#### `shareScope: string`

* `default: 'default'`
* 共享域名称。⚠️ 目前所有共享模块都注册在 `default` 共享域中，设置不同的 `shareScope` 并不能隔离共享模块，请保持默认值。

#### `version: string`

* 仅对 `host` 端生效，提供的share模块的版本，默认为share包中的 `package.json` 文件的 `version` ，只有当以此法无法获取 `version` 时才需要手动配置。必须是确切版本号（如 `'18.2.0'`），不能是范围（如 `'^18.2.0'`），否则任何 `requiredVersion` 都匹配不上。

#### `requiredVersion: string`

* 仅对 `remote` 端生效，规定所使用的 `host shared` 所需要的版本，当 `host` 端的版本不符合 `requiredVersion` 要求时，会使用自己的 `shared` 模块并在控制台输出警告（`[federation] shared "<name>": provided version(s) ... do not satisfy requiredVersion ...`），前提是自己没有配置 `import=false`。默认不设置，即接受任何提供的版本

#### `packagePath: string`

* 允许自定义软件包通过packagePath共享（以前只限于node_modules下的软件包），dev 模式和 build 模式都支持。
比如你只能定义类似的共享

```js
shared :{
    packageName:{
        ...
    }
}
```
* packageName必须是node_modules下的一个包，如vue、react等，但你不能定义自己的包。
但是现在你可以通过指定包的路径来共享一个自定义的包，比如说

```js
shared: {
    packageName: {
        packagePath:'./src/a/index.js'
    }
}
```
* 需要通过 key 导入它（`import { a } from 'packageName'`），因为共享模块是按导入名称匹配的。

#### `generate : boolean`
* `default: true`
* 是否生成shared chunk文件 ，如果你确定host端有一个可以使用的shared，那么你可以在remote端设置不生成共享文件，以减少remote端的块文件的大小，该配置只在remote有效，host端无论如何都会生成自己的shared。
```js
shared: {
  packageName: {
    generate: false
  }
}
```

#### `modulePreload : boolean`
* `默认值: false`
* 如果为 true，则会将 shared 依赖的 bundle 文件以 link modulepreload 的方式插入到 html head，仅在生产模式下生效。
```js
shared: {
    packageName: {
        modulePreload: true
    }
}
```

## 使用 `virtual:__federation__` 在运行时添加远程模块

并不是所有场景都能提前在 `vite.config` 中定义远程应用列表，有的应用会在用户访问时才异步获取这些远程模块。这种情况可以使用 `virtual:__federation__` API。

> 注意：这是一个虚拟模块，关于 Vite 虚拟模块请参考：https://vite.dev/guide/api-plugin#virtual-modules-convention

⚠️ 只有当 `remotes` 中至少配置了一个远程模块时才会生成该模块。如果是空的 `remotes: {}`，页面会报错 `ReferenceError: __rf_placeholder__shareScope is not defined`。

### API `virtual:__federation__`

使用 `virtual:__federation__` 模块中的方法，可以实现远程应用的动态加载。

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
    // 例如 [{ name: "crm", entry: "https://.../assets/remoteEntry.js", component: "./Button" }]
    const pluginsResponse = await fetch("some-backed.com/plugins");
    const pluginsJson = await pluginsResponse.json();

    const unresolvedPlugins = pluginsJson.map(async (plugin) => {
      setRemote(plugin.name, {
        url: plugin.entry,
        format: "esm",
        from: "vite",
      });

      // 第二个参数是远程模块 `exposes` 中的 key，例如 "./Button"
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

可用的方法：

<details>
<summary><strong>__federation_method_setRemote</strong></summary>

```ts
/**
 * 把一个新的远程模块加入页面中所有远程模块的映射表。
 * @param {string} name - 远程模块名称
 * @param {IRemoteConfig} config - 远程模块配置
 */
function __federation_method_setRemote(name: string, config: IRemoteConfig): void;

interface IRemoteConfig {
    url: (() => Promise<string>) | string;
    format: "esm" | "systemjs" | "var";
    from: "vite" | "webpack";
}
```

</details>

<details>
<summary><strong>__federation_method_getRemote</strong></summary>

```ts
/**
 * 从远程模块中获取一个模块。
 * @param {string} remoteName - 远程模块名称
 * @param {string} componentName - 远程模块 `exposes` 中的 key，例如 "./Button"
 * @returns {Promise<unknown>} - 获取到的模块
 */
function __federation_method_getRemote(remoteName: string, componentName: string): Promise<unknown>;
```

</details>

<details>
<summary><strong>__federation_method_unwrapDefault</strong></summary>

```ts
/**
 * 返回模块的 default 导出，没有则返回模块本身。
 * @param {unknown} module - 要处理的模块
 * @returns {unknown} - default 导出或模块本身
 */
function __federation_method_unwrapDefault(module: unknown): unknown;
```

</details>

<details>
<summary><strong>__federation_method_wrapDefault</strong></summary>

```ts
/**
 * 检查 default 导出，需要时创建一个包装对象。
 * @param {unknown} module - 要处理的模块
 * @param {boolean} need - 是否需要包装
 * @returns {unknown} - 包装后的模块或原模块
 */
function __federation_method_wrapDefault(module: unknown, need: boolean): unknown;
```

</details>

<details>
<summary><strong>__federation_method_ensure</strong></summary>

```ts
/**
 * 检查远程模块是否已初始化，需要时进行初始化。
 * @param {string} remoteName - 远程模块名称
 * @returns {Promise<unknown>} - 初始化后的远程模块
 */
async function __federation_method_ensure(remoteName: string): Promise<unknown>;
```
</details>

---

### 在 TypeScript 中使用 `virtual:__federation__`

在 `*.d.ts` 文件中用 `declare module` 声明模块类型：

<details>
<summary>declare module 示例</summary>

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

这样就可以不在 `vite.config` 中预先定义而加载远程应用。
- [示例 vue3-demo-esm](https://github.com/originjs/vite-plugin-federation/blob/main/packages/examples/vue3-demo-esm/layout/src/Layout.vue)

## 添加其他的Example工程？

首先需要判断测试适用于`dev`模式还是`build&serve`模式，或者两者都需要。

当前的测试默认访问`localhost:5000`，所以`host`端应监听`5000`端口。如果不能使用该端口，请在 `packages/examples/vitestSetup-serve.ts`（以及 `vitestSetup-dev.ts`）的 `portMap` 中添加该示例和端口。

### 如何设置`dev`模式或者`build&serve`模式的测试？

根据测试文件（位于示例的 `__tests__` 目录）的文件名称区分

 例如 `vue3-demo-esm.dev&serve.spec.ts`表示会在`dev`模式和`build&serve`模式下构建测试，
 而`vue3-demo-esm.dev.spec.ts`则只会在`dev`模式下构建测试，总结如下

| 模式                     | 文件名称            |
| ------------------------ | ------------------- |
| 仅用于`dev`模式          | *.dev.spec.ts       |
| 仅用于`build&serve`模式  | *.serve.spec.ts     |
| `dev`和`build&serve`模式 | *.dev&serve.spec.ts |

文件名必须以 `.spec.ts`（或 `.spec.js`）结尾，否则不会被执行。

### `Dev`模式下的测试

由于当前插件只有`host`端支持`vite`的`dev`模式，所以`dev`模式测试时，会依次在测试项目的根路径执行以下代码

1. `pnpm run dev:hosts`
2. `pnpm run serve:remotes`（在构建之前启动，并保持运行）
3. `pnpm run build:remotes`
4. 等待各子项目 `serve` 脚本中的端口（`--port <n>`）全部可以访问
5. 执行测试用例
6. `pnpm run stop`

这也表示在`dev`模式下项目的`package.json`文件中至少包含四条指令

``` json
  "scripts": {
    "build:remotes": "pnpm --filter \"./remote\" build",
    "serve:remotes": "pnpm --filter \"./remote\" serve",
    "dev:hosts": "pnpm --filter \"./host\" dev",
    "stop": "kill-port --silent 5000 5001"
  }
```

### `Build&Serve`模式下的测试

`build&serve`模式将会依次执行以下指令

1. `pnpm run serve`（在构建之前启动，并保持运行）
2. `pnpm run build`
3. 等待各子项目 `serve` 脚本中的端口（`--port <n>`）全部可以访问
4. 执行测试用例
5. `pnpm run stop`

这也表示在`build&serve`模式下项目的`package.json`文件中至少包含三条指令

``` json
  "scripts": {
    "build": "pnpm --parallel --filter \"./*\" build",
    "serve": "pnpm --parallel --filter \"./*\" serve",
    "stop": "kill-port --silent 5000 5001"
  }
```

`kill-port` 命令来自 `kill-port-process` 开发依赖。子项目由仓库的 `pnpm-workspace.yaml` 统一管理，插件依赖请写成 `"@originjs/vite-plugin-federation": "workspace:*"`。

## FAQ

### ERROR: `Top-level` await is not available in the configured target environment

远程模块的静态导入和 `shared` 模块的导入都依赖浏览器的`top-level-await`特性。Vite 7 默认的 `build.target` 已经支持；使用更旧的 Vite 或自定义 target 时，如果目标环境不支持该特性就会出现该报错，解决办法是将`build.target`设置为`esnext`，你可以在[这里查看](https://developer.mozilla.org/en-US/docs/Web/JavaScript/Reference/Operators/await)各个浏览器对该特性的支持情况。

`build.target`也可以设置为
```js
 build: {
    target: ["chrome89", "edge89", "firefox89", "safari15"]
 }
```

或者使用插件[`vite-plugin-top-level-await`](https://github.com/Menci/vite-plugin-top-level-await)来消除`top-level-await`，在[vue3-demo-esm](https://github.com/originjs/vite-plugin-federation/tree/main/packages/examples/vue3-demo-esm)中演示了这种用法

### 没有正常生成chunk？

请检查是否使用`vite`的`dev`模式启动了项目，当前仅有完全纯净的host端才可以使用`dev`模式，`remote`端必须使用`build`模式才能使插件生效。

### React：`Cannot read properties of null (reading 'useState')` 或 `Invalid hook call`

这类报错说明页面上同时运行着两份 React。

* 在两端都共享 `react` 和 `react-dom`，以及两端都会用到、并持有 React context 的库（例如 `react-router-dom`、`react-redux`）。
* 检查控制台是否有 `[federation] shared ... do not satisfy requiredVersion` 警告。版本不匹配时，Remote 端会回退到自己的那一份。Host 端的 `version` 必须是确切版本号。
* 1.4.1 及以前的版本中，CommonJS 依赖（`react/jsx-runtime`、`react-dom`、zustand/react-redux/swr 使用的 `use-sync-external-store`、React Compiler 的 `compiler-runtime`、UMD 组件库）总是使用打包进 Remote 的私有 React，该问题已在 [#756](https://github.com/originjs/vite-plugin-federation/pull/756) 中修复。

### 远程模块加载本地模块的共享依赖失败，例如`localhost/:1 Uncaught (in promise) TypeError: Failed to fetch dynamically imported module: http:your url`

原因：dev 模式下，Host 端的共享模块由 Vite 开发服务器提供，地址由 `server.origin`（未设置时为 `window.location.origin`）加上 `base` 拼成。如果页面不是通过开发服务器本身的地址打开的（例如经过代理、换了主机或端口），这个地址就是错的。

解决：

在 Host 端的 `vite.config.ts` 中把 `server.origin` 设置为开发服务器可以访问到的地址：

```ts
export default defineConfig({
  server: {
    origin: "http://192.168.56.1:5100",
  },
})
```

### `ReferenceError: __rf_placeholder__shareScope is not defined`

Host 端的 `remotes` 中没有任何远程模块。请至少配置一个远程模块，即使远程模块是通过 [`virtual:__federation__`](#使用-virtual__federation__-在运行时添加远程模块) 在运行时添加的。

### error TS2307: Cannot find module
在 d.ts 文件中添加声明，例如
```ts
declare module "router-remote/*"{}
```

## Star History

[![Star History Chart](https://api.star-history.com/svg?repos=originjs/vite-plugin-federation&type=Date)](https://star-history.com/#originjs/vite-plugin-federation&Date)

## Wiki

[详细设计说明](https://github.com/originjs/vite-plugin-federation/wiki)
