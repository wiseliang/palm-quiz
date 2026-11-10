# 掌心刷题发布维护

- 用户要求长期维护发布网页：`web/release/`，正式入口 `https://wiseliang.cloud/palm-quiz/release/`。
- 发布新版 APK 时同步更新 `releases/notes.json`；涉及按钮、入口或使用流程改变时，同步修订图文指南并运行 `npm run release:screenshots`。截图脚本必须使用独立演示数据，禁止截取真实用户的题库、账户和对话。
- `scripts/build-apk.sh` 完成后默认验证签名、版本并发布安装包，固定最新版下载入口不变。仅调试构建用 `PALM_PUBLISH_RELEASE=0`；正式交付时确认发布成功。
- 安装包、签名、数据库及用户附件留在仓库外；页面代码、演示截图和维护脚本随源码提交。完整维护步骤见 `docs/发布页设计与维护.md`。
