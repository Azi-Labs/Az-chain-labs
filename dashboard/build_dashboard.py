#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
build_dashboard.py — 用真实公开数据重新生成《指标读法实验室》

用法：
    python3 build_dashboard.py                       # 拉真实数据，生成 dashboard.html
    python3 build_dashboard.py --days 1400           # 指定回溯天数（默认 1400）
    python3 build_dashboard.py --template x.html     # 指定模板文件
    python3 build_dashboard.py --out y.html          # 指定输出文件
    python3 build_dashboard.py --selftest            # 不联网，用合成数据验证整条流水线

依赖：只用 Python 标准库，不需要 pip install 任何东西。

数据源（全部免密钥公开接口）：
    K 线      OKX  /api/v5/market/history-candles      失败则回退 Binance /api/v3/klines
    恐惧贪婪  Alternative.me  /fng/
    稳定币    DefiLlama  /stablecoincharts/all
    BTC 市值  收盘价 × 流通量（按减半时间表推算，误差 <1%）
    主导率    CoinGecko  /api/v3/global（仅最新值）

所有原始响应会存到 ./raw/ 下，方便你自己核对。
"""

import argparse, gzip, io, json, math, os, re, sys, time, urllib.request, urllib.error
from datetime import datetime, timedelta, timezone

UA = "Mozilla/5.0 (compatible; indicator-lab/1.0; +local script)"
RAW_DIR = os.path.join(os.path.dirname(os.path.abspath(__file__)), "raw")  # 相对脚本自身，不随 cwd 变
DAY = 86400


# ---------------------------------------------------------------- 网络

def get(url, tries=4, pause=1.5, label=None):
    """GET 一个 URL，返回解析后的 JSON。带退避重试，自动处理 gzip。"""
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url, headers={
                "User-Agent": UA, "Accept": "application/json",
                "Accept-Encoding": "gzip, identity",
            })
            with urllib.request.urlopen(req, timeout=30) as r:
                buf = r.read()
                if r.headers.get("Content-Encoding") == "gzip":
                    buf = gzip.decompress(buf)
                data = json.loads(buf.decode("utf-8"))
            if label:
                os.makedirs(RAW_DIR, exist_ok=True)
                with open(os.path.join(RAW_DIR, label + ".json"), "w", encoding="utf-8") as f:
                    json.dump(data, f, ensure_ascii=False)
            return data
        except Exception as e:                      # noqa: BLE001
            last = e
            wait = pause * (2 ** i)
            print("    ! %s（第 %d/%d 次），%.1fs 后重试" % (e, i + 1, tries, wait), file=sys.stderr)
            time.sleep(wait)
    raise RuntimeError("拉取失败：%s\n最后一次错误：%s" % (url, last))


def dstr(ts):
    """秒级时间戳 -> YYYY-MM-DD（UTC）"""
    return datetime.fromtimestamp(ts, timezone.utc).strftime("%Y-%m-%d")


# ---------------------------------------------------------------- K 线

def fetch_okx(days):
    """OKX 历史日线。每次最多 100 根，往前翻页。"""
    out, after = {}, None
    need = days + 260                      # 多取 260 根，够算 200 日均线
    while len(out) < need:
        url = ("https://www.okx.com/api/v5/market/history-candles"
               "?instId=BTC-USDT&bar=1D&limit=100")
        if after:
            url += "&after=%d" % after
        js = get(url, label="okx_%s" % (after or "head"))
        rows = js.get("data") or []
        if not rows:
            break
        for r in rows:
            ts = int(r[0]) // 1000
            out[dstr(ts)] = dict(ts=ts, o=float(r[1]), h=float(r[2]),
                                 l=float(r[3]), c=float(r[4]), v=float(r[7]))
        after = int(rows[-1][0])
        time.sleep(0.25)
    return out


def fetch_binance(days):
    """Binance 日线，作为 OKX 的备用。每次最多 1000 根。"""
    out = {}
    end = int(time.time() * 1000)
    need = days + 260
    while len(out) < need:
        url = ("https://api.binance.com/api/v3/klines"
               "?symbol=BTCUSDT&interval=1d&limit=1000&endTime=%d" % end)
        rows = get(url, label="binance_%d" % end)
        if not rows:
            break
        for r in rows:
            ts = int(r[0]) // 1000
            out[dstr(ts)] = dict(ts=ts, o=float(r[1]), h=float(r[2]),
                                 l=float(r[3]), c=float(r[4]), v=float(r[7]))
        end = int(rows[0][0]) - DAY * 1000
        time.sleep(0.25)
    return out


def fetch_candles(days):
    for name, fn in (("OKX", fetch_okx), ("Binance", fetch_binance)):
        try:
            print("  · 拉 K 线（%s）…" % name)
            got = fn(days)
            if len(got) > 300:
                print("    ✓ %d 根日 K" % len(got))
                return got, name
            print("    ! 只拿到 %d 根，换一个源" % len(got))
        except Exception as e:                      # noqa: BLE001
            print("    ! %s 不可用：%s" % (name, e))
    raise SystemExit("两个 K 线源都拉不到数据。检查一下网络，或者你所在的网络是否屏蔽了这些域名。")


# ---------------------------------------------------------------- 其它序列

def fetch_fgi():
    print("  · 拉恐惧贪婪指数（Alternative.me）…")
    js = get("https://api.alternative.me/fng/?limit=0&format=json", label="fng")
    out = {}
    for r in js.get("data", []):
        out[dstr(int(r["timestamp"]))] = int(r["value"])
    print("    ✓ %d 天" % len(out))
    return out


def fetch_stables():
    print("  · 拉稳定币总市值（DefiLlama）…")
    js = get("https://stablecoins.llama.fi/stablecoincharts/all", label="stablecoins")
    out = {}
    for r in js:
        tot = r.get("totalCirculatingUSD") or {}
        s = sum(v for v in tot.values() if isinstance(v, (int, float)))
        if s > 0:
            out[dstr(int(r["date"]))] = s
    print("    ✓ %d 天" % len(out))
    return out


def fetch_dominance():
    print("  · 拉 BTC 主导率（CoinGecko，仅最新值）…")
    try:
        js = get("https://api.coingecko.com/api/v3/global", tries=2, label="global")
        return float(js["data"]["market_cap_percentage"]["btc"])
    except Exception as e:                          # noqa: BLE001
        print("    ! 拿不到，用 None：%s" % e)
        return None


def btc_supply(ts):
    """按减半时间表推算流通量。误差 <1%，足够算市值量级。"""
    genesis = 1231006505
    blocks = max(0, (ts - genesis) / 600.0)
    supply, reward, left = 0.0, 50.0, blocks
    while left > 0 and reward > 1e-9:
        take = min(left, 210000)
        supply += take * reward
        left -= take
        reward /= 2
    return supply


# ---------------------------------------------------------------- 组装

def ffill(series, days):
    """按日期表对齐并前向填充。"""
    out, last = [], None
    for d in days:
        if d in series:
            last = series[d]
        out.append(last)
    # 头部还没有值的，用第一个非空值回填
    first = next((v for v in out if v is not None), None)
    return [first if v is None else v for v in out]


def build(days_wanted, selftest=False):
    if selftest:
        print("  · 自检模式：用合成数据走一遍完整流水线（不联网）")
        n = days_wanted + 260
        t0 = int(time.time()) - n * DAY
        candles, src = {}, "自检合成数据"
        px = 30000.0
        for i in range(n):
            ts = t0 + i * DAY
            px *= math.exp(0.0004 + 0.02 * math.sin(i / 37.0) + 0.004 * math.cos(i / 11.0))
            candles[dstr(ts)] = dict(ts=ts, o=px * 0.995, h=px * 1.02,
                                     l=px * 0.98, c=px, v=2e10)
        fgi = {d: 50 + int(20 * math.sin(i / 29.0)) for i, d in enumerate(sorted(candles))}
        stb = {d: 1.4e11 * (1 + i / 6000.0) for i, d in enumerate(sorted(candles))}
        dom = 57.3
    else:
        candles, src = fetch_candles(days_wanted)
        fgi = fetch_fgi()
        stb = fetch_stables()
        dom = fetch_dominance()

    days = sorted(candles)[-(days_wanted + 260):]
    if len(days) < 400:
        raise SystemExit("有效数据只有 %d 天，太少了，没法算 200 日均线。" % len(days))

    o = [round(candles[d]["o"], 2) for d in days]
    h = [round(candles[d]["h"], 2) for d in days]
    l = [round(candles[d]["l"], 2) for d in days]
    c = [round(candles[d]["c"], 2) for d in days]
    v = [round(candles[d]["v"], 2) for d in days]

    fgi_a = [int(x) for x in ffill(fgi, days)]
    stb_a = [round(x, 0) for x in ffill(stb, days)]
    mcap = [round(c[i] * btc_supply(candles[d]["ts"]), 0) for i, d in enumerate(days)]
    dom_a = [round(dom, 2) if dom is not None else 0 for _ in days]

    meta = {
        "mode": "demo" if selftest else "live",
        "source": ("自检合成数据（不是真实行情，仅用于验证流水线）" if selftest else
                   "%s 日线 · Alternative.me 恐惧贪婪 · DefiLlama 稳定币 · 市值按减半时间表推算" % src),
        "generated": datetime.now(timezone.utc).strftime("%Y-%m-%d %H:%M UTC"),
        "note": "BTC 主导率为拉取时点的快照值（历史序列在免费接口上拿不到），页面只在总览卡片里展示最新值。",
    }
    return {"meta": meta, "days": days, "o": o, "h": h, "l": l, "c": c, "v": v,
            "fgi": fgi_a, "stable": stb_a, "btcMcap": mcap, "dom": dom_a}


BEGIN = "/* ==== 数据注入点 ="
END = "/* ==== 数据注入点结束 ="

# 页面拆成了共享资源 + 页面脚本（方便 GitHub Pages 托管），
# 本地这一份产物则要能双击就开、不依赖同目录结构，所以在这里把它们全部内联。
ASSETS = ["style.css", "site.js", "glossary.js", "labs.js", "shell.js"]


def inject(template, data, out_path):
    here = os.path.dirname(os.path.abspath(template))
    root = os.path.dirname(here)

    def rd(*parts):
        with open(os.path.join(*parts), "r", encoding="utf-8") as f:
            return f.read()

    html = rd(template)

    # 1) 真实数据替换页面脚本里的 var DATA = null;
    page_js = rd(here, "indicator-lab.js")
    i, j = page_js.find(BEGIN), page_js.find(END)
    if i < 0 or j < 0:
        raise SystemExit("indicator-lab.js 里找不到数据注入点，确认没被改过。")
    j = page_js.index("\n", page_js.index("*/", j)) + 1
    payload = ("/* ==== 数据由 build_dashboard.py 于 %s 注入 ==== */\nvar DATA = %s;\n"
               % (data["meta"]["generated"], json.dumps(data, ensure_ascii=False, separators=(",", ":"))))
    page_js = page_js[:i] + payload + page_js[j:]

    # 2) 把共享资源内联进 HTML，产物是单文件
    css = rd(root, "assets", "style.css")
    # 用 lambda 做替换：内联内容里有 \d 之类的序列，当成模板会被 re 解释掉
    html = re.sub(r'<link rel="stylesheet" href="[^"]*style\.css[^"]*">',
                  lambda m: "<style>\n" + css + "\n</style>", html, count=1)
    html = re.sub(r'<link rel="icon"[^>]*>', "", html, count=1)

    # 在线版靠 defer 让脚本在 DOM 解析完之后才跑；内联到 <head> 会立刻执行、
    # 那时 body 还不存在。所以这里把它们统统挪到 </body> 之前，顺序保持不变。
    js_all = "\n".join(rd(root, "assets", n) for n in ASSETS if n.endswith(".js"))
    html = re.sub(r'(?:\s*<script src="(?:\.\./assets/|indicator-lab\.js)[^"]*"\s+defer></script>)+',
                  "", html, count=1)
    if '<script src="' in html:
        raise SystemExit("head 里还有没摘干净的 <script src=...>。")
    html = html.replace("</body>",
                        "<script>\n" + js_all + "\n</script>\n<script>\n" + page_js + "\n</script>\n</body>", 1)

    if "../assets/" in html:
        raise SystemExit("还有没内联干净的 ../assets/ 引用，产物不能单独使用。")

    # 3) 换掉在线版那句“页面托管在 claude.ai 上所以只能用演示数据”
    html = html.replace(
        "<b>当前展示的是内置的演示数据集，不是真实行情。</b>",
        "<b>这一份用的是真实公开数据。</b>")
    banner = ("<b>这一份用的是真实公开数据。</b>由 build_dashboard.py 于 "
              + data["meta"]["generated"] + " 从 " + data["meta"]["source"]
              + " 抓取生成，原始响应留在同目录下可自行核对。"
              "指标口径与在线版完全一致，唯一的区别是数字换成了真的。"
              "它<b>仍然不构成任何投资建议</b>，也不预测价格。")
    html = re.sub(r'(<span id="bannerText">).*?(</span>)',
                  lambda m: m.group(1) + banner + m.group(2), html, count=1, flags=re.S)
    html = html.replace('<span id="sfMode">演示数据</span>', '<span id="sfMode">真实数据</span>')
    html = html.replace('<span class="pill" id="pillMode">数据模式 <b>演示</b></span>',
                        '<span class="pill" id="pillMode">数据模式 <b>真实</b></span>')

    with open(out_path, "w", encoding="utf-8") as f:
        f.write(html)
    return len(html)


def main():
    ap = argparse.ArgumentParser(description="用真实公开数据重新生成《指标读法实验室》")
    ap.add_argument("--days", type=int, default=1400, help="回溯天数，默认 1400")
    # 默认路径都相对脚本自身，这样从仓库根目录跑也能找到模板
    here = os.path.dirname(os.path.abspath(__file__))
    ap.add_argument("--template", default=os.path.join(here, "indicator-lab.html"), help="模板 HTML")
    ap.add_argument("--out", default=os.path.join(here, "dashboard.html"), help="输出文件")
    ap.add_argument("--selftest", action="store_true", help="不联网，用合成数据验证流水线")
    a = ap.parse_args()

    if not os.path.exists(a.template):
        raise SystemExit("找不到模板文件 %s —— 把它和这个脚本放在同一个目录里。" % a.template)

    print("开始生成…")
    data = build(a.days, a.selftest)
    size = inject(a.template, data, a.out)
    print("完成：%s（%.1f MB，%d 根日 K，%s → %s）"
          % (a.out, size / 1e6, len(data["days"]), data["days"][0], data["days"][-1]))
    print("数据源：%s" % data["meta"]["source"])
    if not a.selftest:
        print("原始响应已存到 %s/，可以自己核对。" % RAW_DIR)
    print("双击打开 %s 即可。" % a.out)


if __name__ == "__main__":
    main()
