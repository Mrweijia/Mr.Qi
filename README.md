# Mr.Qi

职业情境阅读与判断任务。研究者签发实验组和对照组的邀请链接，参与者在电脑上完成任务。两个 `IBM_*.html` 文件也可单独打开，保留原有的本地 CSV 导出方式。

## 数据怎么走

参与者通过专属链接打开实验。结束时，网页将答题记录提交给 Worker，Worker 把每次提交存成一份 CSV。上传失败时，结束页能重新上传或下载本地备份。每次完成有独立提交编号，同一次上传的重试不会产生第二份记录。

主试访问 `/admin/`，用单独发给自己的下载令牌登录。可以按组别、训练轮次和被试编号筛选，下载单份 CSV 或当前页 ZIP。

## Cloudflare 首次配置

使用现有名为 `mr-qi` 的 Worker 和该仓库的 `main` 分支。Workers Builds 的部署命令设为 `npx wrangler deploy`，根目录使用仓库根目录。Wrangler 会运行 `npm run build` 准备网页资产。项目需要 Node.js 22 或更高版本。

1. 在 Cloudflare 控制台开通 R2，创建私有存储桶 `mr-qi-results`。Worker 的 `RESULTS` binding 已在 `wrangler.jsonc` 声明。
2. 在本机运行 `node scripts/access.mjs invite-secret`，把输出存入密码管理器，并在 Worker 的运行时 secrets 中设置 `IBM_INVITE_SECRET`。
3. 给每位下载者单独运行一次 `node scripts/access.mjs export-token`。通过私密渠道交付下载令牌，把每枚令牌对应的**哈希**加入 Worker 运行时 secret `IBM_EXPORT_TOKEN_HASHES`，用逗号分隔。移除某枚哈希即可停用对应令牌。
4. 重试 Git 构建，先用模拟被试试提交，再打开管理页验证下载。

Worker 使用 R2 binding 访问存储。云端账户 API Token 和 S3 密钥应保存在个人凭据库，下载页接受本项目生成的下载令牌。

## 发实验链接

在终端临时载入与 Worker 相同的 `IBM_INVITE_SECRET` 后运行下面的命令。最后一个参数是有效天数，省略时为 30 天。实验组用 `ibm`，对照组用 `pc`，训练轮次为 `1` 至 `6`。

```powershell
node scripts/access.mjs invite https://你的站点 Q2026-017 ibm 1 30
```

## 用 AI 或脚本下载

把给该下载者签发的令牌临时载入 `IBM_EXPORT_TOKEN`，AI 就可以调用下载脚本。末尾的组别和轮次可省略，省略时下载全部。

```powershell
node scripts/download-results.mjs https://你的站点 "F:\实验结果" ibm 1
```

如果你的朋友用 S3 客户端，也可以给他单独签发限定到 `mr-qi-results` 的 R2 **Object Read only** 凭据，用 R2 的 S3 端点直接下载 `ibm-results/` 下的 CSV。
