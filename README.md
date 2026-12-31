<div align="center">

# 🫧 liquid-glass-web-component

**液态玻璃原生 Web 组件 —— 位移优先、模糊靠边。内部清透，边缘透镜折射 + 色散。零依赖单文件。**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#快速开始)
[![Web Components](https://img.shields.io/badge/Web%20Components-Custom%20Elements-blue.svg)](#用法)
[![Demo](https://img.shields.io/badge/demo-GitHub%20Pages-orange.svg)](https://plank-bbbl.github.io/liquid-glass-web-component/)

**[▶ 在线演示](https://plank-bbbl.github.io/liquid-glass-web-component/)**（拖过文字看边缘弯折，有毛玻璃对比开关，手机能玩）

</div>

---

## 毛玻璃 ≠ 液态玻璃

这是 v0.2.0 重做的核心，v0.1.0 犯的错就是做成了毛玻璃：

| | 毛玻璃（glassmorphism） | 液态玻璃（本组件） |
|---|---|---|
| 光学原理 | **散射**：大模糊把背景整块糊掉 | **弯折**：透镜折射，只在边缘掰弯背景 |
| 内部 | 一团雾，字不可读 | **清透锐利**，背景文字可读 |
| 边缘 | 和中间一样糊 | 直线明显弯曲/压缩，像水滴压在画报上 |
| 模糊量 | 10–30px | **0.6px**（只是轻微散射，配角） |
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
- **四种形态** —— 通用玻璃、按钮、卡片、导航栏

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
```

> 折射需要背后有线条/文字/色块可弯——放在文字段落、网格、照片上最明显；纯色背景上看不出弯折。**别把 `blur` 调高**，那就变回毛玻璃了。

## 用法

所有形态共用这些属性（都可选）：

| 属性 | 说明 | 默认 |
|---|---|---|
| `radius` | 圆角 px | 28（按钮/导航 999，卡片 36） |
| `blur` | 背景模糊 px（保持低！） | 0.6 |
| `refraction` | 透镜折射强度 0–200 | 110（卡片 125，按钮 85） |
| `bevel` | 折射边缘带宽度 px | 自动（≤52） |
| `dispersion` | 边缘色散 0–1 | 0.35 |
| `saturation` | 背景饱和度 % | 135 |
| `tint` | 玻璃色调（CSS 颜色） | 近乎透明 |
| `highlight` | 高光强度 0–1 | 0.8 |
| `adaptive` | `off` 关闭背景亮度自适应 | 开 |
| `interactive` | 加上按压光晕+膨胀（按钮默认开） | — |

```html
<liquid-glass radius="40" refraction="130" dispersion="0.5" interactive>
  <div style="padding:26px 36px">拖过文字看边缘</div>
</liquid-glass>

<!-- 这是毛玻璃，不是液态玻璃（演示页有对比开关） -->
<liquid-glass blur="18" refraction="0">整块都糊</liquid-glass>
```

按钮支持键盘（Enter/空格）和 `click` 事件；样式可用 `::part(glass)` / `::part(content)` 微调。

## 限制（实话）

- **透镜折射目前只有 Chromium**（Chrome/Edge 等）支持 `backdrop-filter: url(...)`；Safari、Firefox 自动降级为轻模糊 + 高光，**没有边缘弯折**，质感弱一截但能用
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
