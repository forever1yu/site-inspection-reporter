# Site Inspection Reporter | 工地巡检通报助手

A local-first inspection report organizer. Import CSV/XLSX, review uncertain
alerts, and export mobile-friendly notices. No account, server or model API is
required at runtime.

在浏览器中整理工地异常报表：载入文件，筛选和复核，再复制群通报或导出图片。
文件在本地处理，依赖已打包，可离线使用。

## 使用

1. 下载仓库 ZIP 并解压，双击 [`dist/site-inspection-reporter.html`](dist/site-inspection-reporter.html)，使用现代 Chrome 或 Edge 打开。
2. 点击“载入抓拍表”，选择自己的 CSV 或 XLSX。页面初始为空，再次导入会替换当前数据。
3. 在内部待复核区确认或排除不确定记录；选择分公司、问题级别和日期范围。
4. 复制群通报文字，或按页下载 PNG 图片。每张最多 10 条，适合手机查看。
5. 如需保存人工复核结果，下载复核 CSV；下次导入该文件可继续使用。刷新页面会清空当前数据。

[`examples/site_inspections.csv`](examples/site_inspections.csv) 是独立编写的 20 条模拟数据，项目、人员、设备和告警全部虚构。示例文件单独提供，应用不自动载入示例。

## 功能与默认规则

- “水电隐蔽不合格”和“现场抽烟”列为红线，置顶显示。
- “未戴安全帽”“地面杂乱”“摄像头离线”列为一般问题。
- 排除已闭店分部以及已竣工、已停工的施工区。
- 人工“AI误判”优先排除，人工“已确认”优先保留。
- 未复核且置信度低于 80% 的记录只进入内部待复核区；阈值可调整。
- 同分部、施工区、问题、摄像头、同一天，距本组首条不超过 10 分钟的抓拍合并。时间窗可调整，原始编号保留。
- 不同日期再次出现的问题独立保留并标注；不据此推断曾经完成整改。
- 主负责人空缺或离职时使用次负责人，主次均无效时提示补录。
- 数据异常记录隔离，可查看处理原因和下载 JSON 明细。重复编号默认保留首条、隔离后续记录。

默认问题类型与状态目前为固定集合；公开阈值和合并时间窗可在界面修改，其他分类修改位于 `src/engine.js`。

## 输入格式

CSV 第一行或 XLSX 工作表第一行包含以下 13 列英文表头：

| 列名 | 内容 |
| --- | --- |
| `record_id` | 唯一记录编号，文本 |
| `captured_at` | 抓拍时间，如 `2025-01-06 09:00:00`；XLSX 也支持原生日期单元格 |
| `branch_name` | 分部名称 |
| `branch_status` | `正常营业` / `已闭店` |
| `site_name` | 施工区或工地名称 |
| `site_status` | `在建` / `已竣工` / `已停工` |
| `issue_type` | 上述五种问题类型之一 |
| `ai_confidence` | 0 到 1 的数值；这是输入字段，工具本身不执行识别 |
| `manual_review` | `未复核` / `已确认` / `AI误判` |
| `primary_owner` | 主负责人，可留空；含“离职”视为不可用 |
| `backup_owner` | 次负责人，可留空 |
| `camera_id` | 摄像头编号 |
| `snapshot_desc` | 抓拍内容的文字说明 |

支持 UTF-8 / BOM CSV，对包含 UTF-8 替换字符的文本尝试 GB18030 解码。
XLSX 会选择第一个包含全部必要列的工作表，不合并多个工作表。
单文件限制 15 MB、10000 行。空行忽略，异常行隔离。
时间按输入的本地墙上时间解释，不进行跨时区换算。

## 构建与测试

运行成品只需要浏览器。修改源码后重新构建需要 Python 3.10+；规则测试需要 Node.js 18+。构建和测试均无额外包安装步骤。

```sh
python scripts/build.py
node --test tests/engine.test.cjs
python tests/distribution_test.py
```

重新生成独立模拟样例：

```sh
python scripts/generate_sample.py
```

模拟样例的默认结果为 20 条原始记录、12 个公开事件（红线 6、一般 6）、2 条待复核、2 条误判、3 条无效状态；合并减少 1 条连续抓拍。

## 使用边界

- 这是报表整理工具，不连接摄像头，不做图像识别，也不自动访问任何 AI 服务。
- 内容仅在当前页面会话中保留。导出的文件由使用者自行保管。
- 生成的 `@姓名` 是普通文本；在微信等平台实际提醒成员时需手动选择对应人员。工具不自动发送消息。
- 它根据提供的数据执行规则，不能确认现场事实、人员身份或实际整改是否完成。
- 导出 CSV 时，对可能触发电子表格公式的文本添加保护前缀；用户内容插入预览前进行 HTML 转义。

## 代码与许可

应用界面、规则与构建代码采用 [Apache-2.0](LICENSE)。开发过程中使用 OpenAI Codex 辅助实现、测试与迭代。

表格解析依赖 SheetJS CE，通过 `@e965/xlsx@0.20.3` 分发包获取，已内嵌用于离线使用。来源、固定版本和哈希见 [`vendor/README.md`](vendor/README.md)，第三方许可见 [`vendor/LICENSE.txt`](vendor/LICENSE.txt) 和 [`NOTICE`](NOTICE)。

问题反馈或功能建议可通过仓库 Issues 提交。请使用虚构或脱敏样例复现问题，勿上传真实人员或客户数据。
