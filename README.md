# my-opencli-clis

我自己写的 [OpenCLI](https://github.com/jackwener/opencli) 命令集合。每条命令是
一段声明式 pipeline，跑起来 **0 LLM 调用**，靠浏览器 cookie 直接复用站点登录态。

## 安装

```powershell
# 1. 先装 opencli + Browser Bridge 扩展
npm install -g @jackwener/opencli

# 2. 把这个仓库 clone 到 OpenCLI 的用户命令目录
cd $env:USERPROFILE\.opencli
git clone https://github.com/<user>/my-opencli-clis.git clis

# 3. 验证
opencli list
```

macOS / Linux 把上面的 `$env:USERPROFILE\.opencli` 换成 `~/.opencli` 即可。

## 命令一览

### wscn — 华尔街见闻

| 命令 | 作用 |
|------|------|
| `opencli wscn morning [--kind fm|member|all] [--limit N]` | 列最新早报（FM-Radio + 会员早报） |
| `opencli wscn read --id <id|url> [--format-out md|html|json]` | 把整篇早报转 markdown 打到终端 |
| `opencli wscn download --id <id|url> [--output DIR] [--download-images] [--download-audio]` | 把标题/时间/正文/图片/音频整篇打包导出 |

示例：

```bash
opencli wscn morning --kind fm --limit 5
opencli wscn read --id 3775233
opencli wscn download --id https://wallstreetcn.com/articles/3775233 --output ./wscn
```

三个命令都走 `wallstreetcn.com` 的 cookie，未登录也能拿免费 FM 早报，登录后能拿会员早报。

## 怎么自己写一条

1. `opencli browser <name> open <url>`
2. `opencli browser <name> network` 找接口
3. 在 `clis/<site>/<command>.js` 里写一段 `cli({...pipeline})`
4. `opencli <site> <command>` 运行

原理简记：每个 `.js` 文件都是一份“声明式菜谱”，OpenCLI 按 `pipeline` 顺序跑
`navigate / evaluate / fetch / map / filter / sort / limit / download` 等步骤，全程不调
大模型。

## License

MIT
