# 掌心刷题交接（当前 v0.18.0）

交接日期：2026-10-25。交付目标：安卓刷题应用的分类练习、章节知识点系统讲解、持续追问，以及可接手开发的源码与说明。

## 接手先读

1. [README.md](README.md)：运行、使用、依赖与构建。
2. [需求分析与验收](docs/分类学习需求分析.md)：本版范围、产品行为与限制。
3. [DESIGN.md](DESIGN.md)：已应用的 Taste 风格与页面规范。
4. [版本历史](docs/版本历史.md)：既有导入/解析/背题/配图的演进依据；旧版本验证记录不代表当前全部行为。

## 架构与关键实现

Android WebView 加载同 HTTPS 源的内置 assets，通过 API 访问本机回环 Node 服务的反向代理。Web 原生 ES module，无前端框架或打包器。SQLite 使用 Node 的同步驱动，题目 data/analysis 为 JSON；离线 IndexedDB 按用户隔离。

新增 `web/study.js` 为纯函数分类模型，供客户端与服务器共同使用。`web/app.js` 的 `studyView/openStudyLesson/studyChatSummary` 提供分类、自动发起讲解与来源显示；练习对象的 `studyScope` 用于返回筛选页。原有练习、背题、增量聊天实现继续复用。

`server/chapter-study.mjs` 提供上下文摘要、范围验证和复用指纹：

- `POST /api/banks/:id/study-chat`，JSON `{chapter, point?, fresh?}`。必须指定现存章节；point 为空为整章，`__untagged__` 为未标注。返回 `{id,reused,coverage,request}`；只创建/复用对话，不直接调用模型。
- 客户端打开空课堂后，通过现有 `POST /api/chats/:id/replies` 发送 `request`；模型任务立即以 202 接受，状态由既有 GET 对话轮询返回。
- `GET /api/chats/:id` 新增可空 `study` 元数据。普通对话不受影响。轮询只读轻量快照，不反复构建整章上下文。
- 异步 `/replies` 与兼容的同步 `/messages` 都附加课堂资料，每次重新检查题库访问权并读取当前数据。
- 指纹包含范围、标题和当前所选题目/解析；题目或解析更新后重新进入课堂会创建新对话。原对话保留，旧对话继续追问采用当前资料。

数据库新增 `study_chats(chat_id,bank_id,scope,fingerprint,created,summary)`，外键关联 chats/banks。summary 为创建时的知识点目录、覆盖与来源题号，不含生成正文。无需手动迁移；启动自动建表。已有 questions.data 新增可选 knowledgePoints，旧数据默认空数组。

## 验证与交付状态

- 63 项 Node 自动测试通过，包含原有 59 项与新增 4 组分类/课堂/权限/上下文测试。
- `scripts/chapter-study-browser-test.mjs` 通过：交叉筛选、分类练习/背题、返回保留、整章自动生成、增量回答、连续追问、复用、新建、失败重试、空状态、离线练习与四种屏宽。
- `scripts/memorize-browser-test.mjs` 与 `scripts/chat-diagrams-browser-test.mjs` 回归通过。
- 真正的 AI 讲解正确性不能仅由模拟测试证明；真实模型抽查结果记录于本文末尾。
- APK 为 v0.8.0 / versionCode 11，构建后验证同签名与内置 study.js；没有实体安卓设备，仍需真机安装、文件选择器、键盘遮挡及离线重启验收。

## 当前环境与部署

当前 Node 服务是系统级 `palm-quiz.service`，不是 `systemctl --user`。工作目录为项目根；实际生产数据在仓库外 `/home/codex/.local/share/palm-quiz-data`，签名在 `/home/codex/.local/share/palm-quiz-signing`。不要把这些目录复制到 GitHub。服务监听 127.0.0.1:4526，HTTPS 地址为 `https://wiseliang.cloud/palm-quiz/`。

参考 `scripts/palm-quiz.service` 与 `scripts/nginx-location.conf`。部署新服务器须替换用户、Node/工作路径、Codex 登录/代理和 Android HOST。仓库不含已登录 Codex、数据库、题库、管理员密码、签名密钥或 Android 工具缓存，单纯 clone 不会恢复这些运行资源。

上线顺序：先在线备份 SQLite 和保留旧源文件，确认没有进行中的导入或对话；重启后端，确认 `/api/health` 返回 `0.8.0`；安装同签名新版 APK。避免生产中运行会改变题库的测试脚本。新功能浏览器/API 自动测试均使用临时数据库。

## 回滚与后续注意

- 后端代码可切回旧版本并重启，新增表可保留；不需要为了回滚删除生产数据。恢复数据库必须有明确原因，避免覆盖升级后的作答。
- Android 系统通常不允许直接覆盖安装更低 versionCode；若需回滚客户端，用旧页面重新构建更高 versionCode 的同签名修复包。不要要求用户卸载以免丢失本地离线记录。
- 标签精确匹配，不自动合并近义词；分类不新发起 AI 标注任务。无标签时可用章节课堂或手工补标签。
- 大章节最多 48 道题目摘要，约 38,000 字符预算与 180 项目录。各题原文也可能被截取。显示参考范围并要求模型引用来源，但不能保证每次生成都无遗漏或事实错误。
- 课堂历史不是离线缓存内容；上下文保留最近 16 条有效历史。超过范围的追问应明确局限。
- 模型默认超时仍为 150 秒，排队与首字速度受模型负载影响。重复打开会复用课堂，但主动新建/重试会消耗请求。
- `MainActivity.java` 有静态 ASSETS 白名单，新增 ES module 后务必同步更新并重新签名。
- GitHub 使用私有仓库；只交付本项目源码，不包含同一工作区的其他项目或 inbox/outbox。

## 本次交付实测记录

- 真实 Codex：隔离的“欧姆定律”两题课堂，生成 2,789 字，含来源题号；本次约 48 秒完成。仅验证一次小范围生成，不作为大章节耗时或答案正确率保证。
- 后端已上线 v0.8.0；回环与实际 HTTPS `/palm-quiz/api/health` 均返回 200 和版本 0.8.0。系统服务 active。
- 上线前确认无运行中的解析/回答；SQLite 在线快照保存在仓库外运维目录 `章节课堂升级前_v0.7.sqlite`，未上传。
- APK v2/v3 签名通过，证书 SHA-256：`5b32f0265d416ab2ffa4c22ae1c0f1228a6e8eb4073488802d2549c2419b0c43`，与旧 APK 相同；app.js、study.js、style.css、ui.js、diagrams.js 和字体已核对与源码一致。
- APK SHA-256：`f1fadc7f96d1c072bc529540df3c20fe2b650957cbb069eba2d0529b5e7315cb`。
- 源码仓库：<https://github.com/wiseliang/palm-quiz>（私有）。本版发布页：<https://github.com/wiseliang/palm-quiz/releases/tag/v0.8.0>。

## v0.8.1 增量交接

最近对话列表在 `server/chat-list.mjs` 读取关联题目与首条用户提问生成标题，兼容历史记录，不改写已保存会话。GET /chats 新增 subtitle，旧客户端仍可直接显示动态题干标题。读取列表检查共享权限，避免无权题库的题干出现在列表。前端增加题库/章节来源与三行题干布局。

64 项自动测试、`scripts/chat-list-browser-test.mjs` 通过，覆盖旧会话、题目修改/删除、独立提问、课堂标题、用户隔离及320/412/768px。APK v0.8.1 / versionCode12，同签名构建；未进行真机测试。生产数据库备份保存在仓库外 `对话标题修复前_v0.8.0.sqlite`。

## v0.9.0：教材式知识大类交接

原始936题题库有398个细来源章节/编号，不能直接作为教材主目录。本版新增 `server/study-taxonomy.mjs`：以题干摘要、原来源和已有标签规划1–12个宽知识大类，再分批将全部来源单元归入大类。仅短编码考点（如AA001、最多12题）按单元合并；“基本技能”等宽泛来源会按题目拆分，以免被误归成单一类别。题干摘要130字符，标签按数量和长度截取，不传整份答案解析。

`study_taxonomies` 表保存 bank_id、owner、status、source_hash、输入单元、plan、assignments、completed/total、result、error、updated。每批最多70单元；一次只调用一个模型任务，与现有解析共享AI名额限制。严格校验目录不重复、归类无遗漏/重复/未知单元；失败保留前序批次，服务重启 running 回到 queued。新结果全部完成后才原子替换 result，重建时旧目录继续保留。后台由服务定时器推进，页面离开不影响任务。

接口：GET /api/banks/:id/taxonomy 读取状态/目录；POST同路径，body {fresh?:boolean}，仅所有者可启动/续传/重建。GET /banks/:id 附带 taxonomy，供本地缓存。超过30个来源章节且无记录的老题库启动时自动排队，其余由所有者首次打开分类页发起。

studyFilter 新增 category，`filterStudy(qs,scope,taxonomy)` 按 questionId→categoryId 映射筛题。categoryId 由类别标题哈希生成，避免重建后序号变化导致旧课堂指向错误类别。新题未映射时显示“待归类”，不丢题、不猜类。目录不会改写 questions.data.chapter，原编号仅在折叠的来源筛选中可见。

study-chat 支持 category，大类讲解可跨原始章节取题；原 chapter/point 会话仍兼容。课堂资料保持原有代表题预算与来源覆盖提示。目录的语义归类仍可能有误，目前所有者可重新整理，不含手工拖拽编辑。新增题目或改题后需要按需更新目录；元数据变化不会在每次打开时触发重新收费整理。

新增测试覆盖归类完整性、原章节保留、共享权限、失败续传、重启恢复、大类课堂和待归类题。66项自动测试通过；textbook-browser-test 验证教材目录、跨编号归并、知识点联动、大类练习/课堂、离线背题与320/360/412/768px布局。APK v0.9.0 / versionCode13；尚未真机验证。上线前数据库已备份为仓库外 `教材分类升级前_v0.8.1.sqlite`。

同时修复了早期版本号替换误伤 package-lock 的依赖元数据，恢复 @xmldom/xmldom 0.8.15 和 raw-body 对 iconv-lite ~0.7.0 的实际锁定声明，不升级运行时依赖。后续改项目版本请仅修改顶层 version 和 packages[""].version，禁止对整个 lockfile 作版本号字符串替换。

## v0.9.0 实际题库归类结果

936题题库的398个原来源章节已归并为8类，8/8步骤完成，映射覆盖全部936个题目ID且每题唯一归类。与升级前SQLite快照比对，所有题目的data与analysis逐行一致。

- 天然气性质与输气基础：119题
- 工程识图、材料与检维修基础：163题
- 输气管道与场站工艺设备：119题
- 输气参数测量与天然气计量：74题
- 电工基础与场站自动控制：70题
- 场站运行操作与设备维护：149题
- 生产记录与技术资料管理：28题
- 安全生产、职业健康与应急处置：214题

干净临时目录 npm ci --ignore-scripts 安装通过。线上健康检查为0.9.0；新版APK内置资源与源码一致。

## v0.9.1：划词提问交接

新增 web/quote.js：读取同一条对话气泡内的浏览器选区（不能跨消息或选择页面标题/输入框），提供悬浮工具条，保留长按原生选词机制。引用长于1000字时截取并在引用卡提示。buildQuotedQuestion 将引用和问题组合成现有 text 请求，quoteQuestionLimit 计算剩余问题长度；服务端原有4000字校验、增量任务、模型上下文与幂等保持不变。

web/app.js 按 chatId 保存未发送引用，显示引用卡、取消按钮，失败恢复原始草稿和引用。请求丢失后以相同 requestId 重试，实际发送给API仍只有 requestId/text/illustrate；内部 draftText/quote 元数据不额外发送。发送后的引用作为用户消息原文存入既有消息表，兼容旧客户端。

updateChatView 在有效选区存在时暂缓替换对话DOM和自动滚动，后台轮询仍收取最新回答，解除选区后继续显示。仅当前页面草稿保存在内存，刷新后不恢复；不同对话引用隔离，退出登录清空。工具条支持桌面鼠标和触屏点击，不接管安卓原生复制菜单。真机选词菜单/手柄行为仍需实测。

quote.js 已加入安卓离线 ASSETS 白名单、构建递归复制与离线回归测试的资源列表。客户端 v0.9.1 / versionCode14，同签名；兼容现有0.9.0后端，无服务重启和数据库迁移。

67项自动测试通过，新增引用格式/边界校验；quote-browser-test 覆盖引用、快捷解释、草稿、取消、失败恢复、模型输入、增量选区保护、会话隔离、1000字限制、非消息/跨消息排除与320/412/768px。触屏模拟通过；背题离线续背与配图回归通过。未连接安卓真机。

## v0.10.0：数学公式显示与题库检查

web/math.js 共享解析/渲染：支持标准TeX定界符、数学围栏、裸TeX常用命令，使用有限token数的运算优先级解析器转换已有斜线分式、显式上下标、Unicode单位上/下标及常见希腊字母。旧记录仅在展示时转换，不修改questions.data或analysis。变量连写不猜下标，无法确定的原文不补全。普通文字转义后输出，链接/日期/普通代码受保护；无效或不完整公式保留/提示。

KaTeX固定0.19.0，vendor中带ESM、CSS、字体和LICENSE。npm依赖用于可复现供应与测试，运行界面使用仓库内vendor。使用HTML+MathML、trust:false、maxExpand500、maxSize12，显式拒绝外部资源/HTML命令。分式在行内采用displaystyle以便手机阅读。长公式在自身区域滚动，不撑宽页面。

题目/选项/答案/原解析/AI解析/背题/预览/对话接入，编辑表单保留原文；web/quote.js在选中公式时恢复data-math-source而非重复的可视HTML/MathML。Android ASSETS新增math.js、KaTeX ESM/CSS和限制路径的字体资源，补齐mjs/woff/woff2 MIME。新增服务端math-instructions，要求今后生成标准LaTeX；后端已升级至0.10.0。

scripts/audit-math.mjs 只读SQLite，扫描现有题库与历史AI回答，输出检查报告/JSON；不做数据迁移。此次956题、7111字段、368含公式字段、581处公式/单位/化学技术表达，渲染失败0。另列5处疑似“土/±”或单位OCR问题，以及2处已有disputed原理/判分争议；未经原文件核实，不自动改数值或答案。报告含用户题库片段，只放outbox，不提交GitHub。该检查不是逐题科学正确性验证。

70项自动测试通过；math-browser-test验证题干、选项、原答案/解析、背题、对话、离线字体、公式划词和增量生成，覆盖320/360/412/768px；划词、背题离线续背、配图回归通过。APK v0.10.0/versionCode15，同签名。未进行安卓真机验证。升级前数据库在线备份位于仓库外“数学公式显示升级前_v0.9.1.sqlite”。

## v0.11.0：真实参考照片与自由绘制技术示意

前端配图模式 auto/photo/illustration/diagram，按用户保存选择。`web/illustrations.js` 校验安全场景图并生成SVG，最多60元素，支持曲线/剖面/标注；兼容模型元素 kind/type。`web/diagrams.js` 保留旧图，新增照片卡片和来源许可；照片采用鉴权fetch后blob展示、退出撤销URL。Android打包新增illustrations.js，CSP仅增加blob图片。

`server/chat-diagrams.mjs` 提供模式提示，不允许模型捏造照片URL或假称已识别检索图像。`chat-replies` 迁移visual_mode并纳入幂等校验。`server/chat-media.mjs` 新建chat_media表，回答完成后独立单工作器处理图片，重启时运行中任务转失败可重试。GET /api/chats/:id包含media，POST /api/chat-media/:id/retry，GET /api/chat-media/:id/:image均按会话及题库权限鉴权。图片文件0600，私有目录chat-media/；API不暴露缓存路径。

`server/commons-photos.mjs` 使用undici 7.16.0，按PALM_MEDIA_PROXY/HTTPS_PROXY连接；限定commons.wikimedia.org和upload/thumb.wikimedia.org，下载上限6MB，超时/重定向和字节签名校验。筛选带作者与可复用许可的位图，来源信息来自真实API。可选systemd配置scripts/palm-quiz-media-proxy.conf，本机已安装至系统级服务drop-in。外部来源可能无合适图片或不可达，页面提供失败重试；参考照片不代表用户现场，也不是模型视觉识别结果。

74项自动测试通过；visuals-browser-test覆盖配图模式、照片等待/失败/重试、鉴权图片、来源、放大、历史、草稿和320/360/412/768px。既有数学、划词、离线背题和流程配图回归通过。visuals-live-smoke使用隔离数据库与真实Codex/Commons，分别验证实物照片和50元素压力表结构示意，无生产用户改动。实物示例来源Natural gas pressure gauge.jpg（Commons），CC BY 4.0，作者Централизованный информационный портал Республики Башкортостан。APK 0.11.0/versionCode16，沿用签名；未连接安卓真机。

上线前数据库在线备份位于仓库外掌心私有运维目录“实物照片与结构配图升级前_v0.10.0.sqlite”。生产数据、凭据、签名密钥、照片缓存不进GitHub。

## v0.11.1：滑动切题

web/app.js在app容器注册touch事件。单指横向意图判定后才阻止默认滚动；阈值60px、横纵比1.7、最长900ms。忽略输入/工具栏/答题卡/可横滚区域/选区/24px边缘，touchcancel或多指取消。触发后抑制短时合成click，避免误选答案；结束校验practice对象和index，拒绝过期手势。共用movePractice保存草稿与进度，背题收起答案并清除completed。滑动首尾不进入按钮的完成/交卷路径。

新增scripts/swipe-browser-test.mjs，使用隔离数据库覆盖方向、边界、草稿、交互冲突、背题和考试不交卷，并以CDP注入原生触屏事件；背题离线回归及74项自动测试通过。APK v0.11.1/versionCode17，沿用签名，未连接安卓真机。

## v0.11.2：题目追问返回原题

openChat(id,returnTo)接收可选入口，ask-question先收集输入和保存，捕获practice/exam/题库/tab/scroll/details展开状态。请求完成检查pageSeq、practice及题号，防止切页/切题后跳入过期会话。chat页返回优先恢复入口，先于通用exam清理逻辑；go离开chat清理入口，独立openChat默认无入口，避免旧题串入。安卓onBackPressed沿用页面back按钮，无需原生改动。入口只保存在页面内存，不承诺刷新后恢复。

新增chat-return-browser-test验证原题号、输入答案、提交与前题结果、背题展开，以及独立会话返回列表。74项自动测试通过；APK v0.11.2/versionCode18，沿用签名，未连接安卓真机。

## v0.12.0：审查问题修复

1. recordAnswer先collectText；同答案自评复用ID，改变答案则新建ID，结果页增加重新作答按钮。/attempts预检所有记录及重复ID，冲突返回409+conflictIds，不提交部分批次。客户端收到冲突后保留队列、换UUID并同步更新records和progress.recordIds，下一轮重试；不从队列中删掉未接受的变更。不能恢复旧版已经丢弃且无副本的答案。
2. domain.validateAnswer用于同步和PUT考试，拒绝非字符串数组、超限及不合法选项。已有历史异常答卷没有自动迁移。
3. 依赖直接升级及作用于mammoth/exceljs的定向overrides见package.json；argparse2的CLI帮助、DOCX与XLSX通过。npm audit当时0告警，后续定时复查。
4. xlsx-reader检查ZIP目录累计解压大小及结构，worker隔离解析，45秒/256MB JS堆上限；xlsx-worker使用有效行/列，限制单元格/有效列/实际表格槽位，保留原有200万字符默认和可配置方式。ZIP64不支持，需重新另存普通XLSX；这是读取保护，不是完整恶意文档沙箱。recognizeFile和extractDocument均使用同一读取器。
5. chat-media增加prune：默认256MB/30天；下载前预留空间，淘汰最旧done缓存，启动及每小时清理过期和孤立文件；缺文件转failed清空items，客户端可重试生成新图片。PHOTO_CACHE_MAX_MB与PHOTO_CACHE_DAYS可调；不清理题库/作答/对话正文。
6. GitHub Actions固定Node22.23.1，安装PDF/OCR工具与Chromium，80项测试+依赖扫描+6项关键浏览器脚本。运行时不使用真实AI/生产数据，contents:read权限。浏览器按PALM_CHROME_BIN或原本机Chrome路径启动。签名构建继续本机执行，不将密钥上传Actions。

本地新增回归：同步改答冲突与幂等、考试输入不污染、DOCX提取、远端稀疏Excel/ZIP上限、照片缓存容量/TTL/孤立文件/缺失重试。另有sync-browser-test覆盖重新作答、自评、刷新恢复、旧冲突队列换号。APK v0.12.0/versionCode19，沿用签名，未连接安卓真机。

## v0.12.1：照片无搜索结果修复

实际失败是slab gate valve cutaway无匹配，并非缓存/网络异常。commons-photos.photoSearchQueries最多原词、去除图解限定、末尾核心设备词3级去重，只有无合适授权结果才重试，网络故障直接报告。媒体items保存matchedQuery/broadened，前端注明“同类设备参考、不代表指定型号或剖面”。新增检索回归验证3级搜索及503不放宽；82项测试与配图浏览器通过，真实查询已找到gate valve照片。生产上对该无结果失败任务重新排队，不改题目和对话正文。APK0.12.1/versionCode20，沿用签名，未连接真机。

## v0.12.2：图片加载与检索质量修复

实际排查发现历史four way plug valve任务缓存的是公交车，three way plug valve缓存的是收音机，旧代码仅检查授权与格式，没有核心设备相关性检查。photoMatchesTopic增加核心词及三/四通限定，精确未匹配才放宽到普通plug valve并显示同类参考提示。生产仅将这两条错误任务清空图片、重新排队，正文与题库不改，升级前私有备份。

loadPhotoImages改为鉴权fetch→FileReader data URL，不依赖blob URL；20秒AbortController超时、onerror处理、photoFailures记录防止1秒轮询反复请求；增加reload-photo手动重试。原有photoUrls缓存改存data URL，退出清空；不在图片地址放令牌。新增hidden按钮CSS，避免样式覆盖hidden。配图浏览器测试模拟503、坏图片和URL.createObjectURL不可用，再验证成功显示、放大、历史及缓存失效。

83项测试及配图浏览器回归；APK0.12.2/versionCode21同签名，未连接安卓真机。真实检索可得到普通旋塞阀参考，不保证精确四通实拍存在。

## v0.12.3：设备主体提取与错误归因

最近失败query=butterfly valve disc handle。旧规则把末尾两词disc handle当主体，导致有效蝶阀照片被过滤，又统一报“完整授权”错误。equipmentQuery先去掉示意限定，再识别设备中心名词并保留前缀，供photoMatchesTopic和photoSearchQueries共用；matchedQuery记录设备主体，去除部件限定时broadened=true。原三通/四通、来源域名、许可/作者和格式校验保留。

无结果用PHOTO_NOT_FOUND并记录topic/license原因；只有这类无结果才尝试后续检索，网络错误不伪装成授权不足。终态错误按实际原因给出。新增3项回归：设备主体、部件请求的参考标记、无匹配与许可缺失区分。86项测试、配图浏览器回归通过。真实检索原失败词找到A solenoid actuated pneumatic butterfly valve.jpg。仅重新排队该失败任务，不改正文；私有目录在线备份在部署前完成。

仅服务端更新到0.12.3，不构建重复APK；客户端仍0.12.2/versionCode21。无需用户反复安装APK。

## v0.12.4：生产图片发送404根因修复

生产私有数据根在隐藏父目录下；旧绝对路径sendFile在Express/send默认dotfile检查下返回404，尽管文件存在、JPEG正常。普通/tmp测试漏掉这一差异。修复为res.sendFile(image.filename,{root:directory,dotfiles:'deny'})，根目录固定且filename经已有missing/filePath校验，不把数据目录作为静态资源开放。

先把visuals.test和visuals-browser-test的dataDir改为.private子目录；旧实现验证下载断言404而非200，修复后86项测试和配图浏览器通过。真实生产HTTPS带鉴权GET修复前404且返回21字节错误正文；部署后实测200、image/jpeg、275949字节及有效JPEG文件头。诊断短期会话只用于下载验证并在finally撤销，不改密码或用户。无前端/原生改动，客户端仍v0.12.2/versionCode21，不必再次安装APK。

升级前私有数据库在线备份“图片发送接口修复前_v0.12.3.sqlite”。不改题库、正文或照片检索结果，原有失败页面需重新加载图片或重启应用以清除内存失败状态。

## v0.13.0：专业设备产品图源与公开图库召回

最近两次失败query=dual chamber orifice fitting / gas slam shut valve cutaway。不是图片接口404，根因是Commons覆盖不足。新增reference-photos组合provider作为chat-media默认source，保留photoProvider注入。核验目录目前2类：Daniel Senior双腔孔板装置、Fisher OSE切断阀；只有类别命中才用该对应产品图，非任意URL搜索。safeOfficialImageUrl限定完整https主机/路径/查询，无凭据/端口；每次重定向重新校验，最大6MB/15秒、图片字节签名校验。厂商失败回退Commons，其他查询直接Commons。新增类型可在officialProducts中经人工核验后扩展，不能承诺全网覆盖。

items新增sourceKind/referenceNote，保留matchedQuery/broadened和来源作者字段。官方图片license明确“未声明开放许可”，licenseUrl指向实际官方产品页（界面文案为官方产品页与版权信息，不把产品页称作许可证）；不声称取得开放复用授权。renderer分别显示厂商参考与开放许可图。客户端下载仍走带鉴权私有缓存API；保留root+相对文件名的隐藏目录修复。Commons候选6→20，description500→1500，设备名词增加fitting/transmitter/flowmeter；不降低无关图与三/四通校验。

新增reference-photos测试覆盖类别命中、回退、地址/重定向安全、版权分流；配图浏览器增加厂商卡片/非开放许可/历史展示。90项自动测试与配图浏览器通过。真实下载Daniel可能按服务端协商返回WebP，按字节识别并保存，不依赖URL扩展名；Emerson返回PNG。两条历史失败任务在升级后重新排队。APK0.13.0/versionCode22，同签名；未连接真机。

## v0.13.1：滑动手势与动画

旧逻辑仅Touch Events、横纵比1.7/60px/900ms，且把只读textarea也当编辑输入屏蔽。改为Pointer Events及Touch回退：方向12px/1.2，按屏幕宽度36–48px阈值或32px快速滑动，不设硬时长；边缘16px保留系统手势。声明pan-y/pinch-zoom仅用于不包含公式的题干/答案/选项/只读输入表面，避免父容器pan-y封死公式原生横滚。只屏蔽编辑输入，文字选区按触点相交判断，不因别处残留选区阻断全页。

question-stage包裹题目内容，页头/导航不参与移动。拖动最多屏宽36%，边界阻尼；取消/短滑160ms回弹，切题190ms方向滑入；按钮/答题卡/背题标记也适用。WAAPI可中断，不等动画完成就保存/更新题号，避免异步回调切错题。prefers-reduced-motion下不动画。触控capture从原元素切换到stage时会产生lostpointercapture，必须只处理stage自身真正失去capture，不能把隐式捕获转移当取消。

保留草稿/成绩/背题展开规则和末题不自动交卷。swipe-browser-test扩充合成与CDP真实触控、已提交按钮、只读textarea、慢斜滑、减少动态效果、动画及长公式原生横滚；90项自动测试，背题/原题返回/数学回归通过。APK0.13.1/versionCode23，同签名；未连接安卓真机。需升级APK以替换内置app.js/CSS。

## v0.14.0：配图与考点对齐

修复把结构专用题配成普通设备外观图的问题。照片检索保留通数、单双腔、阀型和指定品牌/型号，禁止退化为普通同类设备；厂商目录只在主题条件匹配时使用。外观照片不能代替内部剖面、流路或动作原理图，缺少匹配来源时明确提示改画示意图。

教学图新增“本图对应考点”和编号读图说明，要求图上标注与图外解释逐一对应；状态比较使用并排状态和统一颜色，动作与介质流向分开标注。实物照片显示通用观察提示及适用范围，不声称模型已查看检索照片的像素。历史可识别的跨类别泛化图和外观代剖面图会隐藏，保留对话正文；点击“按本题考点重新画图讲解”在原对话中发起新图解。

真实模型的压力表内部结构图已验证包含考点、部件编号与逐步读图说明；手机默认完整显示示意图，可放大看细节。93项自动测试通过，配图浏览器回归验证重新画图、设置持久化、照片鉴权/重试/放大、历史和四种屏宽。APK v0.14.0 / versionCode24，沿用签名；尚未连接安卓真机。网页刷新生效，APK需覆盖安装。来源标题与说明匹配属于元数据筛选，不能保证每张照片视觉细节都与题目一致；AI生成图仍是简化教学示意。

实现位置：server/chat-diagrams.mjs（考点图解规范）、commons-photos.mjs/reference-photos.mjs（设备条件与照片能力限制）、chat-media.mjs（历史不兼容图过滤）、web/illustrations.js/diagrams.js（安全图解字段）、app.js（重新画图）。无数据库结构变更；历史过滤只影响API展示，不删除媒体文件或改写旧回答。与旧客户端兼容，但新增按钮和读图说明需更新APK。升级前已在线备份私有数据库，备份与密钥均在仓库外。

## 2026-10-24：GitHub安全审计失败修复

v0.14.0提交e942608的仓库检查在npm audit --audit-level=moderate失败；此前npm ci和93项单元测试通过，浏览器步骤因该失败被跳过。审计命中body-parser 2.3.0和multer 2.4.0的高危拒绝服务漏洞，公告于2026-10-22发布。此前通过的检查不能代表当前漏洞库仍通过。

已将multer精确升级至2.5.0，通过锁文件将Express间接依赖body-parser升级至2.4.0（同步其qs依赖至6.16.1）。保留原安全门槛，没有忽略漏洞或跳过审计。本地npm audit已为0漏洞，93项测试通过。服务端依赖更新，APK内置资源没有变化，无需重新安装APK。

依据：[失败检查日志](https://github.com/wiseliang/palm-quiz/actions/runs/40093205278)、[body-parser公告](https://github.com/advisories/GHSA-27r3-jxmh-p828)、[multer公告](https://github.com/advisories/GHSA-q7qp-rjg7-q26m)。

## v0.14.1：同类实物参考与教学图兜底

按学习目的选图，不再要求品牌、型号和所有修饰词完全匹配。照片检索最多按原词、设备名、设备类别逐步尝试，只有无匹配结果才放宽，网络异常不重复泛化。允许用其他品牌/型号的同类设备认识外观；型号、通数或内部构造差异会明确说明，不能把外观照当本题内部结构的证据。不同设备类别仍不混用，来源域名、作者与许可校验保留。

请求实物图时，同时要求提供一张对应本题的编号教学示意图。模型只给照片检索计划时，后端会保留原回答并自动补绘，无需再次提问；照片检索与补绘独立进行。若照片和AI服务均不可用，会明确提示重试，不伪造照片。历史同类设备参考恢复展示，跨设备类别的误配仍隐藏。原题、答案与历史正文不改写。

真实模型隔离验证通过：燃气安全切断阀实物图已实际下载（291459字节），同时生成正常供气与超压切断的考点示意图。95项单元测试通过，新增照片失败仍有考点示意图的回归；配图浏览器验证照片鉴权、失败重试、同时显示照片/示意图、历史、重新画图与四种屏宽。npm audit为0漏洞。APK v0.14.1 / versionCode25，沿用原签名，未连接安卓真机。网页刷新生效，APK覆盖安装可更新提示与缺图说明。

实现：commons-photos.teachingPhotoQuery提取设备类别；reference-photos允许相同设备类别的已核验产品参考；chat-media仅阻挡跨设备类别历史图。chat-replies在已开启配图且包含photo而没有有效illustration时，自动补绘一次，沿用同次请求的模型选择及AI并发名额，文字/照片检索先返回；示意图JSON仍经validateIllustration校验后持久化，失败不丢失原回答。新增scripts/teaching-photo-live-smoke.mjs用于明确调用真实AI与图源的隔离验证，不加入CI。无数据库结构迁移。

## v0.15.0：详细图解与部件高亮

针对仅画轮廓、名词多而推理少的问题，结构/原理/比较题默认按整体位置、关键局部剖面、必要的动作前后或类型对比组织图面；手机优先上下分区。图中画出实际起作用的接触面、间隙、通道或锁紧配合，图外说明部件位置和作用、4至8步动作因果、如何对应原题答案和容易混淆之处。不会为增加细节编造无法确定的具体型号构造。

新增可点选高亮的部件作用说明，点选时突出对应图形，再点一次恢复；旧图缺少部件关联时仍正常显示。图例单独显示，曲线支持箭头和虚线；修复箭头尖颜色固定、与介质流向线颜色不一致的问题。结构图容量上限由60个元素调整为140个，单图JSON上限64,000字符，保留脚本、外链、颜色、部件引用及尺寸校验。所有示意图新增“看不懂，拆开详细讲解”，在当前题目和对话中重新画图，不改写旧回答。继续保留同类实物参考与照片缺失自动补图。

99项自动测试和配图浏览器验证通过，覆盖部件高亮/恢复、详细追问、图例/答案对应、曲线箭头配色、较大图解和安全校验，兼容320/360/412/768px。安全审计0漏洞。APK v0.15.0 / versionCode26，沿用签名；未连接安卓真机。网页刷新生效，APK覆盖安装更新内置页面。新绘制的图可使用详细字段；旧图可点击详解重新生成。

实现位置：chat-diagrams.mjs增加多分区详解规范；illustrations.js校验components/legend/answerLink/misconception/partId，渲染按线条颜色独立生成箭头marker，保留安全JSON绘图；diagrams.js展示部件作用与详解入口；app.js按部件分组控制SVG高亮并在原对话发起详解。未关联到图形的部件只展示文字，不显示无效高亮按钮。无数据库结构变更，不批量改写题库或旧图。新增99项测试中的4项验证详解字段、安全引用、彩色箭头与图形容量；浏览器增加部件切换和详解按钮，真实AI验证脚本增加部件关联及答案对应断言。

真实模型验收：捕获的压力表详图包含69个图形元素、5个关键部件和5步读图说明；修复粗曲线表示管壁时被旧线宽上限12拒绝的问题，允许受限的粗线绘制。已将真实输出加入回归样例，并回放验证完整图、部件高亮与答案对应显示。

## v0.16.0：按学习方式分类练习

在题库详情新增“按学习方式练习”，提供数字专项、背诵记忆、理解原理、计算与应用四个入口。一题可同时适合多个方式，数字专项与学习方式交叉，题数允许重叠；支持已有教材大类、原章节、数字用途及待复习/不会/模糊/熟练筛选。

打开即可使用基于题干和原答案的初步分类；“AI细化分类”只进一步处理参数及语义不够明确的题目，25题一批，不重做答案解析，支持失败后继续。每题展示分类理由，支持单题和每批最多200题手动纠正。分类与复习状态按账号隔离；手动分类不被AI覆盖，原题变更时提醒复核，过期AI分类退回初步分类。

数字卡从原题与正确答案选项提取数值、单位和上下文，区分需记参数与计算给定数据；不从错误选项、错误判断陈述中提取待背参数，不将题号和条款序号当作数值。计算数据不当固定参数背诵。同范围的其他参数可展开逐题对照设备及工况，不提示数值可互换。背诵卡核对原答案要点，理解与应用卡按学习目的继续问AI并返回原题，保留原有配图讲解。

用不会/模糊/熟练记录掌握程度，分别在10分钟/1天/7天后列入复习；数值、单位、漏背要点、原理困难单独记录。不同专项的同一道题分别保存掌握状态，不污染答题正确率或考试成绩。下载后支持离线专项练习和掌握标记，待同步事件同步写入本地并在联网后幂等上传；分类修改和AI细化需联网。

108项自动测试通过，新增学习方式浏览器回归，验证批量修正、AI不覆盖、数值与单位、草稿、追问返回原题、断网重开、联网同步和320/360/412/768px。既有背题、返回原题、滑动切题回归通过，npm audit为0漏洞。隔离环境真实AI分类验证通过，未使用生产题库调用模型。APK v0.16.0 / versionCode27，同签名，未连接安卓真机。网页刷新生效；安卓覆盖安装后可使用新入口与离线模块。

实现文件：web/learning.js共享判定、原文参数提取、筛选与间隔；learning-view.js专项目录及复习卡；app.js接入缓存、队列、人工纠正、追问与返回。server/learning-methods.mjs注册GET /banks/:id/learning、PUT .../classifications、POST .../classify和.../ratings。新增learning_classifications、learning_jobs、learning_ratings、learning_events四张表；全部按用户隔离并关联题目外键删除。AI结果校验完整性、源内容摘要及人工覆盖；复习事件幂等，旧离线事件不覆盖较新记录。学习用途与原教材taxonomy分开，不修改questions.data、答案或attempts。

安卓ASSETS与离线浏览器资源集合已加入learning.js/learning-view.js。CI新增learning-browser-test；learning-live-smoke为明确调用真实模型的隔离脚本，不进入CI。初步分类是可纠正的学习建议；对缺失原答案、已有解析争议、改题后的人工标签均提示复核，不由分类过程补造答案或单位。同步队列新增localStorage备份及IndexedDB恢复合并，修复立即离线重开时异步落盘尚未完成的问题。

## v0.16.1：参数数值保真

在学习方式分类基础上补充数值格式校验，参数记忆卡完整保留负号、负数范围、科学计数法、分数与误差范围，避免局部数字被错误截取。109项自动测试通过，学习方式浏览器与原有回归保持通过。APK versionCode28，同签名。使用入口仍为“题库详情 → 按学习方式练习”。

参数提取正则与遮罩共用规则；新增负号/区间/指数/分数/误差/复合单位等实际样例断言。已保留v0.16.0发布记录，当前建议安装v0.16.1。

## v0.17.0：错题按学习方式复习

入口为“复习 → 错题本”，可按数字专项、背诵记忆、理解原理、计算与应用四种方式复习当前错题，并按来源题库、教材大类、章节、数字用途和掌握状态筛选。支持跨题库练习、单题或跨库批量修正分类、追问并回到原题、离线复习及联网同步。进入时自动补下载错题所在题库；离线时显示已下载数与全部错题数。

错题范围以最近一次实际作答为准，已答对和已纠正的题目不参加新发起的错题AI分类或批量修改。“不会/模糊/熟练”只更新原题对应专项的个人掌握状态；“直接重做当前范围错题”提交正确答案后才移出错题本。分类和专项掌握状态与题库内练习共用，不重复建题、不修改原答案。

111项单元测试通过；新增错题浏览器回归覆盖跨题库下载、限定AI范围、批量调整、原题追问返回、熟练不误移出、重做答对移出、离线重开与同步、四种屏宽。APK v0.17.0 / versionCode29，同签名，未连接安卓真机。网页刷新生效，安卓覆盖安装更新内置页面。

实现：web/learning.js新增wrongLearningQuestions统一最近一次作答判定；app.js聚合各来源题库的分类、教材大类和专项评级，分类修改及复习事件按真实bankId写回。GET /records补充bankId用于新设备定位错题来源，下载仍经现有题库鉴权。POST /banks/:id/learning/classify新增可选questionIds，校验范围后仅将这些题目加入新任务，原有全库接口兼容；已在运行的分类任务继续执行。数据库无结构变更，用户和原题数据不需迁移。CI增加wrong-learning-browser-test.mjs，全部八组关键交互串行执行；测试使用临时数据和AI桩，不修改生产作答、不调用真实模型。

## v0.18.0：逐题语义审核学习方式

修复旧关键词规则把计算机归为运算、所有错误判断归为理解、作答数量和型号数字混入参数的问题。取消规则的高置信度跳过机制：规则结果只作候选，不能计入四个正式专项。联网进入学习方式或错题分类时，对当前范围自动排队逐题审核；错题范围仍仅包含最近一次答错的题目。

分类以答对本题的实际学习行为为准：固定事实、名称定义、规定值、符号含义及固定步骤归记忆；因果机理与条件变化归理解；实际运算或给定工况推断归应用。只有需要记住的数值或实际解题数据才进入数字专项，题号、标准/型号、公式中的偶然数字及“列举三种”等作答要求不作为数字考点。

每批最多25题，先逐题判定，再复核；主类及数字用途两轮一致，次要标签只取两轮共识、证据能逐字对应原题/原答案/已有解析且任务校验通过时才采用。分歧、低把握或缺证据的题目进入“待确认分类”，展示原因和证据，不用于正式专项复习。两轮模型审核仍可能出错，不承诺专业判断百分之百正确；手动确认保留、不会被覆盖。旧AI分类按策略版本失效，掌握记录保留。已有答案争议单独提醒，不由分类流程重写答案。

122项单元测试通过，学习方式、错题分类、原题返回、滑动和改答同步浏览器回归通过；npm audit为0漏洞。APK v0.18.0 / versionCode30，沿用原签名，尚未连接安卓真机。网页刷新生效；安卓需要覆盖安装以更新内置页面及离线逻辑。

实现：server/learning-review.mjs集中定义学习任务判据、完整题目上下文、逐字证据、两轮一致性及保守应用任务校验；learningHash增加已有解析/争议信息。learning-methods不再跳过所谓高分规则，每题两轮审核后保存status与policyVersion；可重试pending，人工分类始终保留。web/learning.js使旧AI缓存失效并将规则标记pending，新增待确认筛选；learning-view展示确认状态和原文证据，pending不能开始专项练习。loadLearning自动排队当前范围的新审核，账号/版本改变后丢弃旧回包。无数据库结构迁移。

scripts/audit-learning-bank.mjs为显式执行的真实模型现库审核工具：只读生产快照，默认两并发、每批25题，逐题两轮判定，结果及断点保存在仓库外私有ops目录，不自动更改题目或写入生产分类，不加入CI。scripts/learning-test-fixture.mjs只提供合成浏览器交互标签，不参与生产分类。新回归覆盖旧缓存、候选不计入专项、逐字证据、两轮分歧、公式/计算机/错误判断/标准型号与数字语义。

兼容旧APK：API对待确认分类只返回空的正式methods与none数字用途，候选放在candidate字段；新版在待确认列表恢复候选展示。旧客户端即使不识别status，也不会把服务端待确认题目加入专项。旧APK内置规则和离线逻辑仍需覆盖安装更新。

审核快照发布工具：scripts/apply-learning-audit.mjs默认仅预览；显式--apply才在备份后原子写入题库所有者的个人机器分类。逐题重新校验当前内容摘要、题库归属与两轮证据，保留手动和较新有效结果，有运行中任务时拒绝写入。不写题目/答案/作答/掌握记录。

长批次资源保护：Codex在累计6次调用且没有活跃请求、模型查询或RPC时回收连接进程，下一次自动重连；不在流式回答中途回收。现库审计每批独立连接进程，完成即关闭，避免长批次后台资源累积。单元测试覆盖并发、失败计数和回收时机。

审核按25题及约9000字符上下文双上限切批，较长解析自动使用更小批次；理由和证据输出保持简短，减少断流后重试损失。审计日志记录已脱敏模型错误类别，区分连接断流与题目分类校验失败。
