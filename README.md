# 掌心刷题 v0.10.0

源码仓库：[wiseliang/palm-quiz](https://github.com/wiseliang/palm-quiz)（私有）；[v0.10.0 安装包与发布说明](https://github.com/wiseliang/palm-quiz/releases/tag/v0.10.0)。

供自己与朋友使用的 Android 刷题应用。客户端是内置离线资源的 Android WebView，后端为 Node.js / Express / SQLite；AI 使用服务器已有的 Codex App Server 登录与模型设置。无需为客户端配置密钥。

## v0.10.0：标准数学公式显示

题干、选项、答案、原解析、AI解析、背题、导入预览和对话支持标准数学排版。使用本地打包的 **KaTeX 0.19.0** 与字体，离线可用，无需外网CDN。分式采用更易阅读的完整字号；支持根号、上下标、希腊字母、多行推导和长公式内部横向滚动。

- 标准输入：行内 `\( ... \)`、`$ ... $`，独立公式 `\[ ... \]`、`$$ ... $$`，兼容 math/latex/tex 围栏。新增AI回答要求使用这些格式。
- 旧题库中 `ρ=m/V`、`ρ=pM/(RT)`、`U_AB=φ_A−φ_B` 等纯文本自动按运算顺序排版，不需要修改原记录或重新下载题库。
- 网址、日期、普通代码和考点编号不当作公式；不把 `yi` 等连写字母猜成未显式标注的下标。复杂或有歧义的原文保留，不推断缺失数字/单位。
- 无效公式保留原文并标示，增量生成中的不完整公式暂显“公式正在生成”。选中渲染后的公式进行划词提问时，引用可还原成LaTeX源码，避免复制出重复的MathML内容。
- 渲染 `trust:false`，限制宏展开与大小，禁止外部资源和HTML命令；普通文字始终转义。字体与库的MIT授权随源码交付。

现有956题只读扫描覆盖7111字段，识别581处数学/技术表达（含单位与化学式），排版失败0处；另列5处疑似OCR符号/单位问题和2处已有原理/答案争议。**排版通过不代表物理原理、数值答案及引用标准已逐项重新核验**。未改写生产题库。

可重复检查：`node scripts/audit-math.mjs`。生产详细报告保存在outbox，包含题库原文，不提交GitHub。实现参数参考[KaTeX官方选项](https://katex.org/docs/options.html)，第三方文件在 `web/vendor/katex/`。

## v0.9.1：对话划词提问

在对话文字上长按选词或用鼠标拖选，出现“划词提问 / 解释这段”工具条：

- **划词提问**：将所选原文放到输入框上方，写下自己的问题再发送；可取消或重新选择，不会清空已有草稿。
- **解释这段**：没有草稿时直接请求通俗解释与举例；已有问题时保留该问题，等待自己发送。
- 引用最多1000字，引用与问题合计最多4000字。超过引用上限会显示截取提示，不静默丢弃问题。
- 增量生成期间保留选区，选中时暂停改写该页对话显示，回答仍在后台继续；完成选词后恢复更新。生成期间也可先引用，待回答结束后继续发送。
- 引用按当前会话隔离，请求失败恢复原问题和引用。草稿/未发送引用仅在当前页面会话内存中保存，刷新页面后不保留；发送后的引用随对话历史保存。

浏览器刷新即可生效；安卓需安装新版内置页面。此功能兼容现有 v0.9.0 后端，不改API/数据库，不需要中断正在运行的解析或对话。桌面与触屏模拟验证通过，未进行安卓真机长按验证。

## v0.9.0：教材式知识大类

现有936题题库已将398个来源章节归并为8个知识大类，完整覆盖936题。默认目录改为少量按学习顺序组织的**知识大类**，跨 AA001、AC002 等原始考点编号归并同类题目。进入大类后可选择具体知识点、题型，集中练习、背题，或对整类知识进行系统讲解与追问。

- AI 根据题库题干摘要和已有知识点规划通常 4–10 个大类（最多12类），再将所有题目归入这些大类；不重新生成题目答案或解析。
- 原章节/编号完整保留，放在折叠的“原始考点来源”中作可选精细筛选，不再占据主目录。
- 目录后台分步生成、失败可续传、重启可恢复；全部完成才替换正式目录。重新整理期间旧目录继续可用。
- 目录属于题库，所有者可整理，共享用户可直接学习；下载后与题库一起缓存，分类练习和背题可离线使用。
- 后续新增未归类题目进入“待归类”，不会被挤进不相关大类；可由所有者重新整理目录。AI 语义归类应按学习需要核对，当前不提供拖拽改类。

已有超过30个来源章节、尚无教材目录的题库，会在服务启动时排队整理一次；其他题库所有者首次进入分类学习时启动整理。日常筛选和打开已有目录不重复调用模型。

## v0.8.1：最近对话显示题目

题目追问显示关联题干及题库/章节来源；独立答疑显示首次提问；章节课堂显示对应章节或知识点。已有会话自动生效，题干修改后列表随之更新。共享权限被撤销的题目对话不在无权用户的列表展示。

## v0.8.0 新增：分类学习与章节课堂

入口：**题库详情 → 章节练习 → 分类学习**。

1. 按章节、题型、知识点交叉筛选，显示匹配数量、已练数和错题数。
2. 在当前范围内顺序/随机练习、只练错题或简答背题，返回时保留筛选。
3. 选择章节后点击“系统讲解与追问”：整理学习目标、先修概念、知识关系、解题步骤、易错点与自测题。选择知识点时可聚焦单个知识点。
4. 继续文字追问，或启用配图讲解；失败可点击“重试上次提问”。
5. 相同用户、范围和题库版本优先复用已有课堂；“新建一轮讲解”保留旧记录。题库内容变化后重新进入会创建新课堂，旧课堂追问读取当前资料。

细分知识点使用题目 `knowledgePoints` 与已有 AI 解析标签；教材大类首次整理会调用模型，日常筛选不调用模型。无标签题目归入“未标注知识点”，仍可练习、背题和讲解；题库所有者可在“编辑题目”补充标签与章节。标签按去除首尾空白后的文本精确匹配，不合并近义词。

讲解范围是所选章节/知识点，**不受题型筛选限制**。大章节采用最多 48 道代表题、约 38,000 字符的题目摘要，并携带最多 180 项已有知识点目录。界面显示总题数、参考题数和知识点数量，提示部分覆盖；不代表逐题完整审阅。AI 回答要求标注 `[题号 N]`，区分原答案、已有 AI 解析和补充推断；仍需自行核对正确性。

详细分析与验收标准见 [分类学习需求分析](docs/分类学习需求分析.md)，开发与运维交接见 [HANDOFF.md](HANDOFF.md)。

## 其他功能

- 独立用户、管理员创建朋友账号、私人/共享题库、密码修改。
- XLSX / CSV / TXT / JSON / DOCX / 文字 PDF 直接导入，扫描件/图片 OCR，AI 辅助导入、校对和批量解析；保留原答案并标记冲突。
- 单选、多选、判断、填空、简答；错题、收藏、自评、限时模拟考试与考试记录。
- 简答背题、离线续背、IndexedDB 已下载题库与作答同步。
- 持续更新的 AI 对话、可放大示意图、个人模型和推理强度设置。
- Taste 设计规范：暖白阅读底、统一 SVG 图标、本地授权字体、手机宽度布局。

## 本地运行

需要 **Node.js 22.23.1 或兼容的 Node 22 版本**（`node:sqlite`）。文档解析需要 Poppler（`pdftotext/pdfinfo/pdftoppm`）、Tesseract 及 `chi_sim` / `eng` 语言包。

```bash
npm ci
# ADMIN_PASSWORD 只在空数据库初始化时生效；实际部署请设置自己的密码。
DATA_DIR="$PWD/data" PORT=4526 npm start
```

打开 `http://127.0.0.1:4526/`。未设置初始化密码时，服务器生成随机密码并写入 `data/initial-admin.txt`，请在本机读取并首次登录后修改。

| 环境变量 | 作用 |
| --- | --- |
| `DATA_DIR` | 数据根目录；默认项目内 `data/`，生产数据应放到仓库外 |
| `PORT` | 本机监听端口，默认 `4526`，仅监听 `127.0.0.1` |
| `ADMIN_PASSWORD` | 仅空数据库首次创建管理员时使用 |
| `CODEX_BIN` | Codex 可执行程序，当前环境默认 `/home/codex/.local/bin/codex-proxy` |
| `QUIZ_MODEL` | 可选的默认模型；用户可在应用中选择模型 |
| `PALM_BUILD_CACHE` | Android 构建工具目录 |
| `PALM_SIGNING_DIR` | 仓库外签名密钥目录，后续升级必须沿用原密钥 |
| `PALM_OUTPUT_DIR` | APK 输出目录 |

本项目复用现有服务器的 Codex 登录：`server/index.mjs` 将已有 `/home/codex/.codex/auth.json` 链接至独立的 `DATA_DIR/codex-home/`，不把凭证交给客户端。迁移到其他用户名/机器时须调整此路径及 `server/codex.mjs` 的 HOME 默认值，或使用正确配置的代理程序。这里不是通用 OpenAI API Key 客户端。

## 测试

```bash
npm test
node scripts/math-browser-test.mjs
node scripts/quote-browser-test.mjs
PALM_QUOTE_TOUCH=1 node scripts/quote-browser-test.mjs
node scripts/textbook-browser-test.mjs
node scripts/chapter-study-browser-test.mjs
node scripts/memorize-browser-test.mjs
node scripts/chat-diagrams-browser-test.mjs
```

浏览器脚本使用隔离临时数据库与模拟 AI，需要 Playwright Core 和 Chrome；当前默认可执行文件 `/opt/google/chrome/chrome`。本版 70 项自动测试通过，新功能浏览器覆盖 320 / 360 / 412 / 768px。另有导入、模型设置、解析进度等浏览器脚本。

```bash
# 可选：使用真实 Codex，消耗一次模型请求；只创建临时测试题库。
node scripts/chapter-study-live-smoke.mjs
```

`*-live-*`、`production-smoke.mjs` 是显式运行的线上/真实模型验证脚本，**不属于 npm test**，部分脚本使用当前部署路径，迁移时先检查。自动测试及本版新脚本不修改真实用户题库或密码。

## Android 构建

包名 `cloud.wiseliang.palmquiz`；v0.10.0 的 `versionCode=15`，最低 Android 8.0（API 26），目标 API 35。需要 JDK、aapt2、R8/D8、Android SDK platform 35、zipalign、apksigner 与 zip。

```bash
bash scripts/build-apk.sh
```

构建脚本使用现有工具缓存，递归复制 `web/` 至 assets，使用仓库外密钥签名，输出 `掌心刷题_v0.10.0.apk`。工具缓存默认 `/home/codex/.cache/palm-quiz-build`；其中需有 `platform/**/android.jar`、`aapt2/aapt2` 和 `r8.jar`。首次构建会在签名目录生成密钥，迁移时应先安全恢复原密钥，避免生成不同签名。

客户端后端地址目前固定在 `MainActivity.java` 的 HOST / PREFIX，默认 `https://wiseliang.cloud/palm-quiz/`。换域名须修改并重建。新增离线模块须同步更新 Java 的 ASSETS 白名单。APK 需要安装新版才能更新内置页面。已完成构建与签名验证，未连接安卓真机测试。

## 部署与数据

当前服务配置示例见 `scripts/palm-quiz.service` 与 `scripts/nginx-location.conf`，部署路径需按目标环境调整。使用 HTTPS 反向代理 `/palm-quiz/` 至回环服务；更新后端代码后需重启服务，新版课堂接口要求 v0.8.0 后端。

数据库启动时自动创建 `study_chats` 和 `study_taxonomies` 表，不修改已有题目/账号/作答；上线前应使用 SQLite 在线备份保存一致性快照。服务重启会将中断的回答标记失败并保留已输出文本，用户可重试。已有解析任务仍按原逻辑恢复。

不得提交 `data/`、SQLite、Codex 登录文件、初始管理员密码、`.env`、签名密钥、构建目录或真实题库。GitHub 仓库只保存源码、测试、字体授权与文档。恢复生产数据与签名应使用独立安全通道。

## 代码索引

| 路径 | 职责 |
| --- | --- |
| `web/app.js` / `style.css` | 页面、离线学习和交互 |
| `web/math.js` / `vendor/katex/` | 标准公式排版、旧表达式识别与离线字体 |
| `web/study.js` | 客户端/服务器共享的确定性分类函数 |
| `server/study-taxonomy.mjs` | 教材目录规划、分批归并、断点恢复与原子发布 |
| `server/chapter-study.mjs` | 课堂范围、摘要、来源覆盖、指纹复用与访问控制 |
| `server/chat-replies.mjs` | 后台增量回答、幂等、恢复与章节上下文 |
| `server/index.mjs` / `db.mjs` | API、认证与数据库 |
| `server/codex.mjs` / `ai-settings.mjs` | Codex 接入与个人模型设置 |
| `server/*import*.mjs` / `analysis-worker.mjs` | 导入、校对、批量解析 |
| `android/` / `scripts/build-apk.sh` | Android 外壳、离线资源与签名构建 |
| `test/` / `scripts/*browser-test.mjs` | 自动测试与浏览器回归 |

[版本历史](docs/版本历史.md) · [设计说明](DESIGN.md) · [交接文档](HANDOFF.md)
