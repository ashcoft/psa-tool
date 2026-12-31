# Changelog

All notable changes to this project are documented in this file. This file is generated automatically by [semantic-release](https://github.com/semantic-release/semantic-release) from the commit history.

## [1.13.5](https://github.com/ashcoft/psa-tool/compare/v1.13.4...v1.13.5) (2026-12-31)

### Bug Fixes

* **deps:** patch minimatch, glob and glob-match advisories ([#399](https://github.com/ashcoft/psa-tool/issues/399)) ([b00ceab](https://github.com/ashcoft/psa-tool/commit/b00ceab866ca7f9d94ba91c3502ef2286778ee63))

## [1.13.4](https://github.com/ashcoft/psa-tool/compare/v1.13.3...v1.13.4) (2026-12-23)

### Bug Fixes

* **canvas:** anchor a device dropped on a line to the junction, not the cursor ([4381212](https://github.com/ashcoft/psa-tool/commit/438121273968cf3e7e81f8bf52479d7935553fd1))
* **canvas:** carry a bus's devices with it when the bus is dragged ([e545beb](https://github.com/ashcoft/psa-tool/commit/e545beb2a5a0288cae318cad40197243fb587c03))
* **canvas:** only devices that attach to a bus take the junction ([c1c37f2](https://github.com/ashcoft/psa-tool/commit/c1c37f26566f917b042a0cd84f406a2600bc80fe))
* **project:** do not translate a component that is wired between two buses ([41747d1](https://github.com/ashcoft/psa-tool/commit/41747d1f23f59bfbf76c429a0b0be73cafb4ba1c))

## [1.13.3](https://github.com/ashcoft/psa-tool/compare/v1.13.2...v1.13.3) (2026-12-22)

### Bug Fixes

* **canvas:** accept a bus only inside the radius the rubber band rings ([207c65c](https://github.com/ashcoft/psa-tool/commit/207c65ce2f3d6c75bf7998109cb43683eedd8614))
* **canvas:** drop the wide bus fallback and clarify the ring in the guide ([61f08a2](https://github.com/ashcoft/psa-tool/commit/61f08a29946dcdba2ef9ffc5c5ea31801e48c011))
* **canvas:** keep a ringed bus as the connect target ([986e21c](https://github.com/ashcoft/psa-tool/commit/986e21c23f181f8a8c7f42e6529691beada8bcca))
* **canvas:** let the connect gesture own the click ([bdd0fb7](https://github.com/ashcoft/psa-tool/commit/bdd0fb7efd5807b74be446c8cedae2e7cf29810d))
* **canvas:** let the connect gesture win over handles, devices and double-clicks ([af4eb53](https://github.com/ashcoft/psa-tool/commit/af4eb536d06339e3853fc7ac7d3f48abe9a8dcbe))
* **canvas:** match the preview when picking the bus under the cursor ([8fcbbb1](https://github.com/ashcoft/psa-tool/commit/8fcbbb1bad075057f1974209542346944ac1e574))
* **canvas:** skip the source bus when picking the ringed target ([85c0511](https://github.com/ashcoft/psa-tool/commit/85c0511376eec1707da9fac532c8d9ecfd1a29d4))

## [1.13.2](https://github.com/ashcoft/psa-tool/compare/v1.13.1...v1.13.2) (2026-12-22)

### Bug Fixes

* **canvas:** attach branch devices when wired and drop duplicate palette entries ([ac92f32](https://github.com/ashcoft/psa-tool/commit/ac92f32f45efeb0826c1b7b316cc14a80d9b55b8))

## [1.13.1](https://github.com/ashcoft/psa-tool/compare/v1.13.0...v1.13.1) (2026-12-22)

### Bug Fixes

* **deps:** raise brace-expansion and minimatch overrides to patched versions ([2875254](https://github.com/ashcoft/psa-tool/commit/287525481eb2281f35577a1b91b309cb08d37d5f))

# [1.13.0](https://github.com/ashcoft/psa-tool/compare/v1.12.0...v1.13.0) (2026-12-18)

### Bug Fixes

* **sld:** address review findings on connect mode and splitting ([016fdfa](https://github.com/ashcoft/psa-tool/commit/016fdfa9934b0d5cbf00d60d47bce11e835adc5c))

### Features

* **sld:** connect-mode toggle, port snapping and mid-line splitting ([a270880](https://github.com/ashcoft/psa-tool/commit/a270880d3e0a67b2cb445c84ca268e0440b7e9e5))

# [1.12.0](https://github.com/ashcoft/psa-tool/compare/v1.11.0...v1.12.0) (2026-12-18)

### Bug Fixes

* **sld:** address review findings on the bend handles ([19e96ae](https://github.com/ashcoft/psa-tool/commit/19e96ae12ae00f9deb50db272e5e9b8e2c9db1eb))

### Features

* **sld:** draggable bend handles on the diagram ([ad8ce6b](https://github.com/ashcoft/psa-tool/commit/ad8ce6bdba76f3a6c4c3b97618401c4bc99319e8))

# [1.11.0](https://github.com/ashcoft/psa-tool/compare/v1.10.0...v1.11.0) (2026-12-18)

### Features

* **sld:** route branches through the canvas and expose routing controls ([8127a0d](https://github.com/ashcoft/psa-tool/commit/8127a0deae375f880f4539d72da4548aa754a082))

# [1.10.0](https://github.com/ashcoft/psa-tool/compare/v1.9.4...v1.10.0) (2026-12-18)

### Features

* **sld:** branch routing data model and orthogonal router ([7788d06](https://github.com/ashcoft/psa-tool/commit/7788d06fda8e52ed6116d610fd5b38e2041768a4))

## [1.9.4](https://github.com/ashcoft/psa-tool/compare/v1.9.3...v1.9.4) (2026-12-12)

### Bug Fixes

* **deps:** patch cross-spawn, glob and websocket-driver CVEs ([#334](https://github.com/ashcoft/psa-tool/issues/334)) ([52b42ab](https://github.com/ashcoft/psa-tool/commit/52b42ab1687aead21555c5e7cb37302eeb935504))

## [1.9.3](https://github.com/ashcoft/psa-tool/compare/v1.9.2...v1.9.3) (2026-12-08)

### Bug Fixes

* **api:** restore the numpy 2.4.x pin ([4107e22](https://github.com/ashcoft/psa-tool/commit/4107e22580db33e14200929c7a9e3d6f71e20e55)), closes [#313](https://github.com/ashcoft/psa-tool/issues/313)

## [1.9.2](https://github.com/ashcoft/psa-tool/compare/v1.9.1...v1.9.2) (2026-12-08)

### Bug Fixes

* **api:** pin numpy to 2.4.x and hold Python at 3.14 ([8ad24c1](https://github.com/ashcoft/psa-tool/commit/8ad24c1904a0eaeda95225f522833bb47115b973)), closes [#301](https://github.com/ashcoft/psa-tool/issues/301)

## [1.9.1](https://github.com/ashcoft/psa-tool/compare/v1.9.0...v1.9.1) (2026-12-01)

### Bug Fixes

* **deps:** target Python 3.14 and restore the numpy pin ([f7cf53d](https://github.com/ashcoft/psa-tool/commit/f7cf53dc9dd5aa4db079ea911b1fb275a8eae172))

# [1.9.0](https://github.com/ashcoft/psa-tool/compare/v1.8.1...v1.9.0) (2026-11-27)

### Bug Fixes

* address Sonar security and maintainability findings ([1121e58](https://github.com/ashcoft/psa-tool/commit/1121e58f926537e0e8fa09242b70f246f6a3dfbe))
* apply review findings on taps, limits, data and isolation ([2d01a76](https://github.com/ashcoft/psa-tool/commit/2d01a7688650c20315fdc1a50e574f5632fd852a))
* **ci:** quote the pip install command ([b244c66](https://github.com/ashcoft/psa-tool/commit/b244c6643fac292c55fe37b6aeb685c7a8c2bf1f))
* exclude every external grid from the bus-balance residual ([1e79d8e](https://github.com/ashcoft/psa-tool/commit/1e79d8ec32ef2718713157c6ae0aa786f97efc75))

### Features

* add optional server tier and large grid samples ([b6a9bf3](https://github.com/ashcoft/psa-tool/commit/b6a9bf3bc86ecc19367fc809d6e5a79368827a0c))

## [1.8.1](https://github.com/ashcoft/psa-tool/compare/v1.8.0...v1.8.1) (2026-11-26)

### Bug Fixes

* **ui:** address review follow-ups on symbols and study overlays ([18d4d47](https://github.com/ashcoft/psa-tool/commit/18d4d479fa21b99255c84abbe87e44c861e29488))

# [1.8.0](https://github.com/ashcoft/psa-tool/compare/v1.7.0...v1.8.0) (2026-11-26)

### Features

* **ui:** add symbol-sheet badges for meters, relays and network elements ([41ef968](https://github.com/ashcoft/psa-tool/commit/41ef968b6f4024c37c9ee92e92dcc0dd752fda8f))

# [1.7.0](https://github.com/ashcoft/psa-tool/compare/v1.6.0...v1.7.0) (2026-11-26)

### Bug Fixes

* **ci:** target the repository when dispatching Pages ([90608af](https://github.com/ashcoft/psa-tool/commit/90608af70d56872089c81fee5ac4d87444a960e7))
* **ui:** address review feedback on diagram results ([5334d0a](https://github.com/ashcoft/psa-tool/commit/5334d0ab28c947388b8b498df0dda87c007e3265))

### Features

* show study results on the one-line diagram ([c06488e](https://github.com/ashcoft/psa-tool/commit/c06488e5ca80906ee7061257d7da64c1a167ba6e))

# [1.6.0](https://github.com/ashcoft/psa-tool/compare/v1.5.0...v1.6.0) (2026-11-26)

### Bug Fixes

* **ui:** address Codacy review warnings ([805adc4](https://github.com/ashcoft/psa-tool/commit/805adc4813f9494aa6058bb496646bee67205624))
* **ui:** address review feedback on responsive panes ([19cb5f5](https://github.com/ashcoft/psa-tool/commit/19cb5f59dfafb8536a2d507b3acfa2e3c92a8736))

### Features

* **ui:** add collapsible panes and compact palette ([c2d43d4](https://github.com/ashcoft/psa-tool/commit/c2d43d470103da213aed276394fc600bd24e33c0))

# [1.5.0](https://github.com/ashcoft/psa-tool/compare/v1.4.0...v1.5.0) (2026-11-25)

### Bug Fixes

* address CAD selection review findings ([b06bdfa](https://github.com/ashcoft/psa-tool/commit/b06bdfa843a031547ff4185bbf3c7fa851e3ca26))
* complete CAD selection review follow-ups ([4624508](https://github.com/ashcoft/psa-tool/commit/462450893004d73845ff85ae081bd170ffb5b4d6))
* keep group and primary delete actions distinct ([9f82b5d](https://github.com/ashcoft/psa-tool/commit/9f82b5da92c4c810dc33b35b088d742c24bcdd63))
* stabilize move callbacks and finish review follow-ups ([330269c](https://github.com/ashcoft/psa-tool/commit/330269c99d0427cd0774b7a0903252a1d3820c1d))

### Features

* add CAD-style multi-selection and select all ([a5487e1](https://github.com/ashcoft/psa-tool/commit/a5487e174e4c40dfa970e30005ac4a32606fe327))

# [1.4.0](https://github.com/ashcoft/psa-tool/compare/v1.3.0...v1.4.0) (2026-11-25)

### Bug Fixes

* address PR 250 review findings ([db4b2c3](https://github.com/ashcoft/psa-tool/commit/db4b2c31aebb86c4bd3bdc3c92fc98429a3d7b46))
* address review feedback across placement, symbols and deployment ([5c1660b](https://github.com/ashcoft/psa-tool/commit/5c1660b0f22d9dd607d28b515e403a731671b59e))
* satisfy SonarCloud and Codacy on close project changes ([252022c](https://github.com/ashcoft/psa-tool/commit/252022c815bf8998d0e071d1e4b1151b07f1602e))
* satisfy SonarCloud on workflow permissions and canvas complexity ([e1031ec](https://github.com/ashcoft/psa-tool/commit/e1031ec81a59075c75f08fbf1345cdbec5b4d2cc))

### Features

* close project and remind about unsaved changes ([012af7a](https://github.com/ashcoft/psa-tool/commit/012af7add32329e3d1afb0f327d72863636873a2))
* move Pages to ashcoft.github.io/psa ([8ed72b1](https://github.com/ashcoft/psa-tool/commit/8ed72b1551fa206d7de5359c452babea5eaba9d3))
* rename to PSA, save .psa projects and add a toggleable menu bar ([56da1d9](https://github.com/ashcoft/psa-tool/commit/56da1d96a95f3c84207c58ccc3c50eba547d4d6b))

# [1.3.0](https://github.com/ashcoft/psat-web/compare/v1.2.0...v1.3.0) (2026-11-25)

### Features

* free component placement and topology-aware layout ([e3d1009](https://github.com/ashcoft/psat-web/commit/e3d1009cb2cb6bf9586d4fed983a16475120c981))

# [1.2.0](https://github.com/ashcoft/psat-web/compare/v1.1.2...v1.2.0) (2026-11-24)

### Features

* complete the PSAT component library ([91907bb](https://github.com/ashcoft/psat-web/commit/91907bb4bc95174ba5076813bda0ef106f1c5b2b))

## [1.1.2](https://github.com/ashcoft/psat-web/compare/v1.1.1...v1.1.2) (2026-11-24)

### Bug Fixes

* avoid StrictMode overwriting stored settings on load ([0775674](https://github.com/ashcoft/psat-web/commit/07756746da8ca87fb97b533ab3b0ee264dcdb28a))

## [1.1.1](https://github.com/ashcoft/psat-web/compare/v1.1.0...v1.1.1) (2026-11-24)

### Bug Fixes

* persist study settings immediately and harden reload test ([5682c69](https://github.com/ashcoft/psat-web/commit/5682c6902db4eabc831af6efa1dd1cab43e44d4f))

# [1.1.0](https://github.com/ashcoft/psat-web/compare/v1.0.1...v1.1.0) (2026-11-24)

### Bug Fixes

* coordinate default relays and polish TCC log-axis labels ([6f813e6](https://github.com/ashcoft/psat-web/commit/6f813e6069aae04a4aafb10863c4bbae421a10c0))

### Features

* add ETAP-style specialty studies ([97f6aa2](https://github.com/ashcoft/psat-web/commit/97f6aa2b0d6200444ebfc1ab6f5fa0b4f21e83e5))
* build a fully working ETAP-style PSAT workbench ([e941a4f](https://github.com/ashcoft/psat-web/commit/e941a4f939bd0bb9c38288dd4d0904f1742c44f2))

## [1.0.1](https://github.com/ashcoft/psat-web/compare/v1.0.0...v1.0.1) (2026-11-03)


### Bug Fixes

* **deps:** add missing @tailwindcss/oxide-wasm32-wasi to lockfile ([22f1d74](https://github.com/ashcoft/psat-web/commit/22f1d745b3fac11f5bbd35d12013ea79f0cf565f))

# 1.0.0 (2026-10-15)


### Bug Fixes

* bump vulnerable transitive deps via overrides ([6cd1e7e](https://github.com/ashcoft/psat-web/commit/6cd1e7e1840a21957a5a13e1abd7366b2818b8fd))
* **ci:** bump react-dom to 19.3.0 to match react ([187208e](https://github.com/ashcoft/psat-web/commit/187208ecad26040c8dfa4d64bc39a46c7364bad3))
* correct symbol types and properties for tests ([dd1e850](https://github.com/ashcoft/psat-web/commit/dd1e850f5dedac78484f5e1493d8b4b2cdb5e0e5))
* **deps:** bump react-dom to 19.3.1 to match react 19.3.1 ([148eb68](https://github.com/ashcoft/psat-web/commit/148eb6826d60ad6b00702f78273f133a7ea8ed40)), closes [#182](https://github.com/ashcoft/psat-web/issues/182)
* **deps:** restore missing @next/swc-win32-arm64-msvc lockfile entry ([29fe107](https://github.com/ashcoft/psat-web/commit/29fe107cf5cfab157cb1b24d48e3c7162ea111ab))
* downgrade eslint to v9 for Next.js compatibility ([c483998](https://github.com/ashcoft/psat-web/commit/c4839984095376357d0bbf790dfc91406b17e5c7))
* patch postcss vulnerability with npm override ([6e99244](https://github.com/ashcoft/psat-web/commit/6e992444f0c78aabe616ee4cc07496b9c739147f))
* resolve type errors and add Playwright E2E tests ([06c9f32](https://github.com/ashcoft/psat-web/commit/06c9f3238da56ccbcaa4ec6a991bbc007fddca0a))
* resolve vitest v5 peer dependency conflict ([8c27e65](https://github.com/ashcoft/psat-web/commit/8c27e65210286df6203468e3aa228385235d4677))
* resolve workflow conflicts and make Python checks advisory ([704234e](https://github.com/ashcoft/psat-web/commit/704234e15c2e2b83adf7824212fb0f9b964ad51c))
* simplify Playwright workflow - use webServer config ([4170c25](https://github.com/ashcoft/psat-web/commit/4170c25b22edd3d82727828cfff952523976920c))
* use Chromium-only for Playwright (browser compatibility) ([51fce12](https://github.com/ashcoft/psat-web/commit/51fce12bbbf4c7ac5ec86b3681c2a0117849fc27))


### Features

* Add comprehensive IEC symbol library and Python test workflow ([1b9136c](https://github.com/ashcoft/psat-web/commit/1b9136c2d8590d907233c80bfec36cdd338e4fc2))
* Add Continuation Power Flow (CPF) module ([342d4c3](https://github.com/ashcoft/psat-web/commit/342d4c35fac8cc86dd6f7c3b529a1be4a69aa4b0))
* Add Fault Analysis module ([3da3da0](https://github.com/ashcoft/psat-web/commit/3da3da04a6757f041d6a605ae7b012ae6b6a74d1))
* Add graphical editor hooks and report generation ([2a6c5e9](https://github.com/ashcoft/psat-web/commit/2a6c5e92953f9dcb6ab57e843e78fc6523aa67a7))
* Add multiple power flow methods (DC, Fast-Decoupled, Gauss-Seidel, Newton-Raphson) ([6ac4b90](https://github.com/ashcoft/psat-web/commit/6ac4b902277ac53f983a0ac4b85639f0e3190c55))
* Add Optimal Power Flow (OPF) module ([3c7bac4](https://github.com/ashcoft/psat-web/commit/3c7bac468c5b9fcfe3f586fb81e225532a4f99f9))
* Add Small Signal Stability Analysis module ([9a31eb5](https://github.com/ashcoft/psat-web/commit/9a31eb5443a6132b352bec67aa422b91d31f9a26))
* Add Time Domain Simulation module ([486e13a](https://github.com/ashcoft/psat-web/commit/486e13ac946799d908d8aad5c753b659ad828166))
* Implement PSAT/IEEE standard electrical symbols ([688d918](https://github.com/ashcoft/psat-web/commit/688d918f6138fe83a7fd3f5f927f20f7edc94bc0))
