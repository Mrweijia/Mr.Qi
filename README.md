# Mr.Qi

职业情境阅读与判断任务。主试把实验组或对照组的链接发给参与者，参与者在电脑上完成任务。两个 `IBM_*.html` 文件也可单独打开，保留原有的本地 CSV 导出方式。

## 数据怎么走

参与者打开对应组别的实验页，填入主试分配的编号并选择轮次。结束时，网页将答题记录提交给 Worker，Worker 把每次提交存成一份 CSV。上传失败时可以下载本地备份。每次完成有独立提交编号，同一次上传的重试只记录一次。

主试在自己的电脑上用 R2 的 S3 兼容凭据下载结果。实验页面的题库、说明和样式在仓库根目录的两份 `IBM_*.html` 里，可以由主试继续编辑。推送到 `main` 后，Workers Builds 会重新部署。

## Cloudflare 首次配置

使用现有名为 `mr-qi` 的 Worker 和该仓库的 `main` 分支。Workers Builds 的部署命令设为 `npx wrangler deploy`，根目录使用仓库根目录。Wrangler 会运行 `npm run build` 准备网页资产。项目需要 Node.js 22 或更高版本。

1. 在 Cloudflare 控制台开通 R2，创建私有存储桶 `mr-qi-results`。Worker 的 `RESULTS` binding 已在 `wrangler.jsonc` 声明。
2. 给每位下载者签发限定到 `mr-qi-results` 的 R2 **Object Read only** 凭据。使用私密渠道向下载者交付 **Access Key ID** 和 **Secret Access Key**。下载者在自己的电脑上配置凭据。

Worker 使用 R2 binding 写入存储。实验结果和凭据留在 Git 仓库之外。

## 发实验链接

- [实验组](https://mrqi.weijiahub.top/experiment/)
- [对照组](https://mrqi.weijiahub.top/control/)

可以在链接里用 `pid` 和 `session` 预填被试编号和轮次。参与者先确认，再开始实验。编号支持 1 至 48 位英文字母、数字、短横线或下划线，以字母或数字开头。轮次为 1 至 6。 [预填链接示例](https://mrqi.weijiahub.top/experiment/?pid=QTEST&session=1)

## 用 AI 或脚本下载

在下载者的电脑上，用 AWS CLI 交互配置独立 profile。按提示输入 R2 的 Access Key ID 和 Secret Access Key，区域填 `auto`。AI 可以使用已配置的 profile 来下载。

```powershell
aws configure --profile mrqi-r2
aws s3 sync s3://mr-qi-results/ibm-results/ ./IBM-results --endpoint-url https://2ddc9f89fbafac3b2230a15d57abb81b.r2.cloudflarestorage.com --profile mrqi-r2
```

每次训练的 CSV 存在 `ibm-results/<组别>/s<轮次>/<被试编号>/<提交编号>.csv`。只下载某组或某一轮时，把对应子路径加到 `s3://` 后。R2 的 API Token 用于 Cloudflare API，AWS CLI 下载使用 S3 那一对凭据。
