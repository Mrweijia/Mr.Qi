# Mr.Qi

职业情境阅读与判断任务。研究者签发实验组和对照组的邀请链接，参与者在电脑上完成任务。两个 `IBM_*.html` 文件也可单独打开，保留原有的本地 CSV 导出方式。

## 数据怎么走

参与者通过专属链接打开实验。结束时，网页将答题记录提交给 Worker，Worker 把每次提交存成一份 CSV。上传失败时，结束页能重新上传或下载本地备份。每次完成有独立提交编号，同一次上传的重试不会产生第二份记录。

主试在自己的电脑上用 R2 的 S3 兼容凭据下载结果。实验页面的题库、说明和样式在仓库根目录的两份 `IBM_*.html` 里，可以由主试继续编辑。推送到 `main` 后，Workers Builds 会重新部署。

## Cloudflare 首次配置

使用现有名为 `mr-qi` 的 Worker 和该仓库的 `main` 分支。Workers Builds 的部署命令设为 `npx wrangler deploy`，根目录使用仓库根目录。Wrangler 会运行 `npm run build` 准备网页资产。项目需要 Node.js 22 或更高版本。

1. 在 Cloudflare 控制台开通 R2，创建私有存储桶 `mr-qi-results`。Worker 的 `RESULTS` binding 已在 `wrangler.jsonc` 声明。
2. 在本机运行 `node scripts/access.mjs invite-secret`，把输出存入密码管理器，并在 Worker 的运行时 secrets 中设置 `IBM_INVITE_SECRET`。
3. 给每位下载者签发限定到 `mr-qi-results` 的 R2 **Object Read only** 凭据。使用私密渠道向下载者交付 **Access Key ID** 和 **Secret Access Key**。下载者在自己的电脑上配置凭据。

Worker 使用 R2 binding 写入存储。实验结果和凭据留在 Git 仓库之外。

## 发实验链接

在终端临时载入与 Worker 相同的 `IBM_INVITE_SECRET` 后运行下面的命令。最后一个参数是有效天数，省略时为 30 天。实验组用 `ibm`，对照组用 `pc`，训练轮次为 `1` 至 `6`。

```powershell
node scripts/access.mjs invite https://你的站点 Q2026-017 ibm 1 30
```

## 用 AI 或脚本下载

在下载者的电脑上，用 AWS CLI 交互配置独立 profile。按提示输入 R2 的 Access Key ID 和 Secret Access Key，区域填 `auto`。AI 可以使用已配置的 profile 来下载。

```powershell
aws configure --profile mrqi-r2
aws s3 sync s3://mr-qi-results/ibm-results/ ./IBM-results --endpoint-url https://2ddc9f89fbafac3b2230a15d57abb81b.r2.cloudflarestorage.com --profile mrqi-r2
```

每次训练的 CSV 存在 `ibm-results/<组别>/s<轮次>/<被试编号>/<提交编号>.csv`。只下载某组或某一轮时，把对应子路径加到 `s3://` 后。R2 的 API Token 用于 Cloudflare API，AWS CLI 下载使用 S3 那一对凭据。
