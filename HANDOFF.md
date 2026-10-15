# 掌心刷题 v0.8.0 交接

交接日期：2026-10-15。交付目标：安卓刷题应用的分类练习、章节知识点系统讲解、持续追问，以及可接手开发的源码与说明。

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
