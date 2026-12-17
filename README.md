# Az-chain-labs · 链上实验室

四个页面、44 个可以自己动手拨参数的交互实验，把区块链和加密市场里那些常被含糊带过的机制**拆开摊在浏览器里**。
纯静态、零依赖、不联网，`git clone` 之后双击 `index.html` 就能看。

在线版：<https://azi-labs.github.io/Az-chain-labs/>

---

## 内容

| 单元 | 定位 | 章 | 实验 | 时长 |
| --- | --- | --- | --- | --- |
| `lessons/01-basics.html` 链上第一课 | 零基础 | 10 | 8 | ~25 min |
| `lessons/02-advanced.html` 链上进阶课 | 机制与安全 + 2026 专题 | 15 | 15 | ~85 min |
| `lessons/03-mechanics.html` 链上机制课 | 原理与模拟 | 21 | 21 | ~105 min |
| `dashboard/indicator-lab.html` 指标读法实验室 | 教学看板 | 6 | — | ~20 min |

具体例子以 **BNB Chain** 为主线；只有当某个机制在 BNB Chain 上没有对应物时（比如以太坊的 Rollup 分级、32 ETH 质押），才保留以太坊的版本并明确标注。

### 边界

这套东西刻意不做几件事，README 里先说清楚：

- **不含任何投资建议**，不推荐币种、平台或策略，也不预测价格。
- 第三课**只讲原理与模拟，不含实战操作**；交易部分只讲机制和风险数学，不给策略和参数。
- 指标看板在线版展示的是**固定种子生成的演示数据**，不是行情；页面顶部有横幅明说。想看真实数据用 `dashboard/build_dashboard.py` 本地重新生成。
- 各地法律差异很大，第一课第 08 章列了九个法域的现状，但那是**事实梳理，不是合规意见**。

事实核对截至 **2026-08-22**（日期只在 `assets/site.js` 的 `reviewed` 字段写一次，各页面自动引用）。口径有分歧的地方（例如不同数据源对质押量、Stage 分级的统计）正文里都标了出处和分歧本身。

---

## 目录结构

```
index.html                 首页：四个单元入口 + 全站进度
assets/
  style.css                设计令牌、深浅两套主题、四个单元点缀色
  site.js                  站点索引（单元 / 章节 / 实验），导航和搜索的唯一数据源
  glossary.js              72 条术语，正文里悬停即出解释
  labs.js                  公共实验函数：SHA-256、canvas 绘图与 hover
  shell.js                 顶栏、目录、主题、进度、⌘K 搜索、交叉引用、「深入」弹窗
  home.js                  首页卡片与总进度
lessons/0{1,2,3}-*.html/.js
dashboard/
  indicator-lab.html/.js
  build_dashboard.py       用真实公开数据重新生成一份单文件看板
tools/check.mjs            自检：链接、版本号、索引一致性、深色规则成对
.github/workflows/pages.yml 先跑自检，通过后发布到 GitHub Pages
```

页面契约：每个页面 `<body data-unit="L1" data-base="../">`，`shell.js` 靠这两个属性决定自己在站点里的位置。新增页面时同步改 `assets/site.js`，`tools/check.mjs` 会校验两边对得上。

---

## 本地跑

任何静态服务器都行，或者直接开文件：

```bash
python3 -m http.server 8000     # 然后访问 http://localhost:8000
```

改完跑一遍自检：

```bash
node tools/check.mjs
```

它检查：`<head>` 必备项、`?v=` 版本号是否全站一致、深色规则是否成对、页面契约、站内死链、`site.js` 与页面是否对得上、有没有旧变量名或外部字体残留。CI 里同一个脚本会拦住不合格的提交。

---

## GitHub Pages 部署

全站用相对路径，没有构建步骤，所以放在任意子路径下都能直接跑。

push 到 `main` 就够了：`.github/workflows/pages.yml` 先跑 `tools/check.mjs`，过了才发布。workflow 里的 `configure-pages` 带 `enablement: true`，会自己把 Pages 开好并把构建源设成 GitHub Actions，不需要先去后台点一遍。

两个例外：私有仓库在 Free 计划下没有 Pages；组织仓库如果限制了 Pages 权限，自动开启会失败，得手动去 Settings → Pages 把 Source 设成 **GitHub Actions**。

不想走 Actions 也行：Source 直接选 `main` / root，根目录已有 `.nojekyll`，Jekyll 不会去动 `assets/`——代价是发布前不再跑自检。

---

## 真实数据版看板

在线看板只能用演示数据——它托管在静态页面上，CSP 不允许访问外部接口。想看真实行情：

```bash
python3 dashboard/build_dashboard.py            # 抓真实数据，生成 dashboard/dashboard.html
python3 dashboard/build_dashboard.py --selftest # 不联网，用合成数据验证整条流水线
python3 dashboard/build_dashboard.py --days 730 # 只要两年
```

只用标准库，不装任何包。数据来自 OKX（失败自动退到 Binance）、Alternative.me 恐惧贪婪指数、DefiLlama 稳定币市值；BTC 供应量按减半表推算。原始响应会留在 `dashboard/raw/` 供核对。

产物是**单文件**——共享的 CSS/JS 全部内联进去了，可以单独拷走双击打开。它不进版本库（见 `.gitignore`）。

---

## 约定

写代码前先看 `AGENTS.md`，里面是这个仓库沿用 Azi36 主站的那几条硬规矩：深色规则必须成对、改共享资源必须同步 `?v=`、提交前必须过 `tools/check.mjs`。
