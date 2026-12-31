<div align="center">

# 🫧 liquid-glass-web-component

**液态玻璃原生 Web 组件 —— 位移优先、模糊靠边。内部清透，边缘透镜折射 + 色散。零依赖单文件。**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#快速开始)
[![Web Components](https://img.shields.io/badge/Web%20Components-Custom%20Elements-blue.svg)](#用法)
[![Demo](https://img.shields.io/badge/demo-GitHub%20Pages-orange.svg)](https://plank-bbbl.github.io/liquid-glass-web-component/)

**[▶ 在线演示](https://plank-bbbl.github.io/liquid-glass-web-component/)**（一台手机屏：滚动内容看它从悬浮玻璃底下滑过，手机能玩）

![v0.4.0 演示：手机屏 + 控件](docs/demo-v0.4.0-desktop.png)

</div>

---

## 毛玻璃 ≠ 液态玻璃

这是本组件的核心。v0.1.0 做成了毛玻璃；v0.2.0 原理对了但折射没真生效（见下）；v0.3.0 截图验证修好：

| | 毛玻璃（glassmorphism） | 液态玻璃（本组件） |
|---|---|---|
| 光学原理 | **散射**：大模糊把背景整块糊掉 | **弯折**：透镜折射，只在边缘掰弯背景 |
| 内部 | 一团雾，字不可读 | **清透锐利**，背景文字可读 |
| 边缘 | 和中间一样糊 | 直线明显弯曲/压缩，像水滴压在画报上 |
| 模糊量 | 10–30px | **0.25px**（只是轻微散射，配角） |
| 色散 | 无 | 边缘细微 RGB 彩虹边 |
| 高光 | 整面均匀亮 | 45° / −135° 两道方向性边缘高光 |

一句话：**displacement-first, blur-second。**

## 特性

- **透镜折射** —— 按圆角矩形 SDF + 超椭圆高度剖面生成位移贴图：表面在边缘陡升、中心平坦，位移正比于表面斜率，边缘最强、中心为零。SVG `feDisplacementMap` 挂到 `backdrop-filter`，背景直线穿过边缘会弯
- **色散** —— R/G/B 三通道以不同强度位移后重组，边缘泛细微彩虹
- **方向性镜面高光** —— conic 渐变双高光（45° / −135°）随指针绕边缘移动，Fresnel 感：光在边缘，不在中间
- **自适应** —— 采样元素下方背景亮度（近似：读下层元素的背景色/渐变，照片读不准），深色背景上玻璃变亮、阴影加深，浅色背景上更清透
- **按压光晕 + 液态膨胀** —— 按下时光从指尖扩散，玻璃微微变大、圆角变大，松开弹回
- **squircle 圆角** —— `corner-shape: squircle` 渐进增强（Chromium 139+），不支持时普通圆角
- **原生 Web Component** —— Custom Elements + Shadow DOM，任何框架/无框架都能用；零依赖单文件
- **iOS 26 形态（v0.4.0）** —— 悬浮胶囊 Tab Bar（选中指示器弹簧滑动）、工具栏胶囊、圆形图标按钮、玻璃滑杆（拖动膨胀）、玻璃开关、菜单面板；`appearance="clear|tinted"` 清透/着色两种外观
- **基础形态** —— 通用玻璃、按钮、卡片、导航栏

## 快速开始

下载 [Release](https://github.com/plank-bbbl/liquid-glass-web-component/releases) 里的 `liquid-glass.js`，或直接引仓库文件：

```html
<script type="module" src="liquid-glass.js"></script>

<liquid-glass>内部清透，边缘弯折</liquid-glass>
<liquid-glass-button>按我</liquid-glass-button>
<liquid-glass-card>卡片内容</liquid-glass-card>
<liquid-glass-nav>
  <a href="#">首页</a><a href="#">关于</a>
</liquid-glass-nav>

<!-- iOS 26 形态 -->
<liquid-glass-tab-bar>
  <lg-tab icon="house" label="首页" selected></lg-tab>
  <lg-tab icon="music" label="音乐"></lg-tab>
  <lg-tab icon="person" label="我的"></lg-tab>
</liquid-glass-tab-bar>

<liquid-glass-toolbar>
  <lg-tool icon="trash" label="删除" danger></lg-tool>
  <lg-tool icon="folder" label="文件夹"></lg-tool>
  <lg-tool icon="share" label="分享"></lg-tool>
</liquid-glass-toolbar>
<liquid-glass-icon-button icon="search" aria-label="搜索"></liquid-glass-icon-button>

<liquid-glass-slider value="60"></liquid-glass-slider>
<liquid-glass-switch checked></liquid-glass-switch>

<liquid-glass-menu>
  <lg-menu-item icon="share" label="分享"></lg-menu-item>
  <lg-menu-item icon="trash" label="删除" danger></lg-menu-item>
</liquid-glass-menu>
```

> 折射需要背后有线条/文字/色块可弯——放在文字段落、网格、照片上最明显；纯色背景上看不出弯折。**别把 `blur` 调高**，那就变回毛玻璃了。

## 用法

所有形态共用这些属性（都可选）：

| 属性 | 说明 | 默认 |
|---|---|---|
| `radius` | 圆角 px | 28（按钮/导航 999，卡片 36） |
| `blur` | 背景模糊 px（保持低！） | 0.25 |
| `refraction` | 透镜折射强度 0–200 | 72（卡片 82，按钮 56） |
| `bevel` | 折射边缘带宽度 px | 自动（≤28） |
| `dispersion` | 边缘色散 0–1 | 0.10 |
| `saturation` | 背景饱和度 % | 122 |
| `tint` | 玻璃色调（CSS 颜色） | 近乎透明 |
| `highlight` | 高光强度 0–1 | 0.8 |
| `adaptive` | `off` 关闭背景亮度自适应 | 开 |
| `interactive` | 加上按压光晕+膨胀（按钮默认开） | — |
| `appearance` | `clear` 清透 / `tinted` 着色（更不透明，保可读性） | clear |

```html
<liquid-glass radius="40" refraction="100" dispersion="0.25" interactive>
  <div style="padding:26px 36px">拖过文字看边缘</div>
</liquid-glass>

<!-- 这是毛玻璃，不是液态玻璃（演示页有对比开关） -->
<liquid-glass blur="18" refraction="0">整块都糊</liquid-glass>
```

按钮支持键盘（Enter/空格）和 `click` 事件；样式可用 `::part(glass)` / `::part(content)` 微调。
Tab Bar 发 `change`（`detail: {index, value}`），工具栏发 `tool`（`detail: {label}`），
滑杆发 `input`/`change`（`detail: {value}`），开关发 `change`（`detail: {checked}`），
菜单发 `select`/`cancel`/`confirm`。图标为自绘 SVG（house/compass/music/photo/person/search/trash/folder/share/copy/eye/plus/star…）。

## v0.3.0 修复：折射为什么之前没生效

v0.2.0 把 SVG 滤镜放在 light DOM、玻璃在 Shadow DOM 里。`backdrop-filter: url(#id)` 的引用**跨不过 Shadow 边界**，url 部分静默失效，只剩 `blur()` 生效——所以看起来还是毛玻璃。v0.3.0 把滤镜移进组件自己的 Shadow Root（同树引用），桌面与安卓 Chromium 截图验证边缘弯折明显：

![修前修后对比](docs/refraction-before-after.png)

## 限制（实话）

- **透镜折射目前只有 Chromium**（桌面 Chrome/Edge、安卓 Chrome）支持 `backdrop-filter: url(...)`，已用无头 Chromium（安卓 UA、手机视口）截图验证；Safari、Firefox 自动降级为轻模糊 + 高光，**没有边缘弯折**，质感弱一截但能用
- 自适应是近似采样：只读下层元素的背景色/渐变第一色，背景是照片/canvas 时读不准，按中性处理
- 位移贴图按元素尺寸生成，尺寸变化自动重算；超大面积玻璃开销较大，建议用在按钮/卡片/导航这类小件上
- 本项目是受液态玻璃设计语言启发的独立实现，**非苹果官方产品，与 Apple Inc. 无关**，不含苹果商标/素材

## 开发

```bash
# 源码在 src/liquid-glass.js，dist/ 是同内容单文件（无构建步骤）
python3 -m http.server 8000   # 打开 http://localhost:8000 看演示
```

## 贡献

欢迎 PR：新形态、降级改进、性能优化都行。提 PR 前请在演示页上验证，并说明浏览器。

## 许可

[MIT](LICENSE) © 2026 鈴木
