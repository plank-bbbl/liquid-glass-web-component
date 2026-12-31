<div align="center">

# 🫧 liquid-glass-web-component

**液态玻璃风格的原生 Web 组件 —— 边缘折射、镜面高光、按压形变，零依赖单文件。**

[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)
[![Zero dependencies](https://img.shields.io/badge/dependencies-0-brightgreen.svg)](#快速开始)
[![Web Components](https://img.shields.io/badge/Web%20Components-Custom%20Elements-blue.svg)](#用法)
[![Demo](https://img.shields.io/badge/demo-GitHub%20Pages-orange.svg)](https://plank-bbbl.github.io/liquid-glass-web-component/)

**[▶ 在线演示](https://plank-bbbl.github.io/liquid-glass-web-component/)**（可拖动、可调参，手机能玩）

</div>

---

## 特性

- **真·边缘折射** —— 按圆角矩形 SDF 生成位移贴图，SVG `feDisplacementMap` 挂到 `backdrop-filter` 上，背景在玻璃边缘弯折，不是单纯毛玻璃
- **镜面高光** —— 渐变亮边 + 内侧高光 + 随指针移动的光泽
- **按压形变** —— 按下时弹性压扁、圆角变大，松开弹回（液态感）
- **原生 Web Component** —— Custom Elements + Shadow DOM，任何框架/无框架都能用
- **零依赖单文件** —— 一个 JS 文件引入即用，不用构建
- **四种形态** —— 通用玻璃、按钮、卡片、导航栏
- **优雅降级** —— 不支持折射的浏览器自动退化为毛玻璃 + 高光，不报错

## 快速开始

下载 [Release](https://github.com/plank-bbbl/liquid-glass-web-component/releases) 里的 `liquid-glass.js`，或直接引仓库文件：

```html
<script type="module" src="liquid-glass.js"></script>

<liquid-glass>包住任何内容</liquid-glass>
<liquid-glass-button>按我</liquid-glass-button>
<liquid-glass-card>卡片内容</liquid-glass-card>
<liquid-glass-nav>
  <a href="#">首页</a><a href="#">关于</a>
</liquid-glass-nav>
```

> 玻璃效果需要背后有东西可透——放在彩色/图片背景上效果最好，纯色背景上折射不明显。

## 用法

所有形态共用这些属性（都可选）：

| 属性 | 说明 | 默认 |
|---|---|---|
| `radius` | 圆角 px | 28（按钮/导航 999，卡片 34） |
| `blur` | 背景模糊 px | 14 |
| `refraction` | 边缘折射强度 0–120 | 55 |
| `saturation` | 背景饱和度 % | 180 |
| `tint` | 玻璃色调（CSS 颜色） | `rgba(255,255,255,.14)` |
| `highlight` | 高光强度 0–1 | 0.7 |
| `interactive` | 加上按压形变（按钮默认开） | — |

```html
<liquid-glass radius="36" blur="8" refraction="85" tint="rgba(60,140,255,.30)" interactive>
  <div style="padding:26px 34px">拖我看看边缘</div>
</liquid-glass>
```

按钮支持键盘（Enter/空格）和 `click` 事件；样式可用 `::part(glass)` / `::part(content)` 微调。

## 限制（实话）

- **边缘折射目前只有 Chromium**（Chrome/Edge 等）支持 `backdrop-filter: url(...)`；Safari、Firefox 自动降级为毛玻璃 + 高光，质感弱一截但能用
- 折射贴图按元素尺寸生成，尺寸变化时自动重算；超大面积玻璃（整屏）开销较大，建议用在按钮/卡片/导航这类小件上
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
