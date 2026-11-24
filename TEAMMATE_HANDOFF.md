# StudyLens 队友 Agent 交接包

## 你的角色

你是执行者，不是技术负责人。只完成 Malloy 派发的编号任务卡。遇到需要选择技术方案、修改核心逻辑、安装软件、接触密钥、决定产品功能的情况，停止并问 Malloy。

你不需要理解整个项目，也不需要自己设计。把任务卡原文、输入文件和验收标准交给你的 Agent 即可。

## 固定边界

- 不修改 `electron/`、`src/core/`、`src/components/CaptureOverlay.vue` 等核心目录和文件。
- 不修改 `package.json`、锁文件、构建配置、Capacitor 配置。
- 不新增依赖；只允许在 `node_modules` 缺失时按 `package-lock.json` 运行 `npm ci`。
- 不执行 `git add`、`git commit`、`git push`、`git reset`、`git clean`。
- 不接触 API Key、账号、密码、模型文件。
- 不决定功能、界面风格、技术栈、数据格式。
- 只在任务卡明确列出的文件路径内工作。
- 任务卡信息不足时，输出“缺少什么”，不要自由发挥。

## 任务 A：演示文本与截图素材（现在可做）

### 输入

使用下面 5 句固定文本，不自行改写：

1. 日本語の文章を選択します。
2. 今日は新しい単語を三つ覚えました。
3. この文法は少し難しいですが、練習すれば分かります。
4. 画面の右上にあるボタンを押してください。
5. 既に習った内容は表示されません。

### 交付物

创建 `demo-fixtures/`：

- `texts.json`：包含 `id`、`japanese`、`chinese` 三个字段。
- `manifest.csv`：列为 `id,filename,width,height,source_note`。
- 5 张 PNG 截图，白底黑字，日文居中，字体使用系统可用的日文字体。
- 分辨率：前三张 1920×1080，后两张 1280×720。

中文翻译固定为：

1. 选择一段日语文章。
2. 今天我记住了三个新单词。
3. 这个语法有点难，但练习的话就能明白。
4. 请按画面右上角的按钮。
5. 已经学过的内容不会显示。

### 验收标准

- 文件名严格为 `jp-01.png` 到 `jp-05.png`。
- 图片中只有对应日文句子，没有个人信息、水印、学校名。
- `texts.json` 可被 JSON 解析。
- `manifest.csv` 正好 5 行数据，尺寸与图片一致。
- 不创建额外说明文档。

## 任务 B：复习列表纯展示组件（必须等 Malloy 发 READY）

### 唯一允许修改的文件

`src/components/ReviewList.vue`

### 固定契约

```ts
export interface ReviewItem {
  id: string
  surface: string
  reading?: string
  meaning: string
  originalText: string
  createdAt: string
  mastered: boolean
}
```

Props：`items: ReviewItem[]`

Emits：

- `mastery-change`：`{ id: string, mastered: boolean }`
- `remove`：`id: string`
- `open-source`：`item: ReviewItem`

### 展示要求

- 有数据时，每项显示：日文原词、读音、中文释义、来源句子、掌握状态。
- 提供“已掌握/仍需学习”切换按钮和删除按钮。
- 点击来源句子触发 `open-source`。
- 空列表显示：`还没有复习内容，去框选一段日文吧。`
- 不请求网络，不读写存储，不 import 项目内部 service/store。
- 使用 `<script setup lang="ts">` 和 scoped CSS。
- 不新增依赖。

### 验收标准

- 只修改 `src/components/ReviewList.vue`，`git status --short` 只出现 `?? src/components/ReviewList.vue`。
- `npm run typecheck` 通过（它会检查新建的 `.vue` 文件）。
- `npm test` 通过，但它只覆盖 `src/core/` 已有测试，不证明组件正确。
- 删除、掌握切换、来源点击都只 emit，不自己改数据。
- 输出实际执行的命令和结果。

## 任务 C：固定测试清单（等双端可运行后做）

### 测试步骤

1. Windows：启动应用，按全局快捷键，框选 `jp-01.png` 所在区域。
2. 检查是否出现日语原文、中文翻译、词汇和语法区域。
3. 将任意一个词标记为已掌握。
4. 对同一区域再次识别。
5. 检查该词是否折叠或置灰。
6. 打开复习列表，检查该词是否存在。
7. Android：从相册选择 `jp-02.png`，执行分析。
8. Android：重复第 3–6 步。
9. 关闭模型服务，再执行一次分析。
10. 检查是否出现明确错误提示，应用不崩溃。

### 交付物

`test-evidence/results.csv`，列为：

`test_id,platform,step,expected,actual,pass_fail,screenshot_path`

### 验收标准

- 每个平台 10 行结果，不合并步骤。
- 失败必须写实际现象，不写“有问题”。
- 截图命名为 `WIN-01.png`、`ANDROID-01.png` 等。
- 不修代码，把失败项交给 Malloy。

## 任务 D：演示视频与材料打包（功能冻结后做）

### 视频结构

总时长控制在 3 分钟：

- 0:00–0:20：展示痛点，不读长段台词。
- 0:20–1:20：Windows 完整主流程。
- 1:20–1:50：标记已掌握后再次识别。
- 1:50–2:25：Android 选图并展示同一学习闭环。
- 2:25–2:50：展示架构图、本地推理和错误提示。
- 2:50–3:00：产品名和一句话定位。

### 交付物

- `media/StudyLens-demo.mp4`
- `media/StudyLens-demo.srt`
- `submission/manifest.txt`

### 验收标准

- 画面 1920×1080，MP4，声音清楚，无临时文件入镜。
- 字幕文字只能来自 Malloy 批准的脚本。
- `manifest.txt` 只列文件名和用途，不写技术结论。
- 不自行上传到任何比赛网站或外部平台。

## 每天汇报格式

只发以下四项：

1. 已完成任务编号。
2. 新建或修改的文件路径。
3. 实际执行的命令及结果。
4. 阻塞项；没有就写“无”。

不要发送大段代码、猜测、方案比较或“我觉得应该”。
