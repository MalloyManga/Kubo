# 可直接粘贴给队友 Agent 的 Prompt

```text
你在 DeepSeekHarness 中是 StudyLens 项目的执行型编码 Agent。只完成下面这个独立组件任务，不做架构决策，不改其他文件。

项目根目录就是当前仓库。

首次准备：如果根目录没有 node_modules，先运行一次 `npm ci`。它严格按 package-lock.json 安装，不会修改锁文件。如果 npm ci 失败，停止并报告，不要改跑 npm install，也不要修改 package.json 或锁文件。

然后阅读 src/core/types.ts 中的 ReviewItem 类型，再创建 src/components/ReviewList.vue。

唯一允许修改的文件：
- src/components/ReviewList.vue

不要执行任何 git 命令：不 git add、不 git commit、不 git push、不切换或删除分支。提交由队友本人完成。

功能契约：
- Props: items: ReviewItem[]
- Emits:
  - mastery-change: { id: string; mastered: boolean }
  - remove: id: string
  - open-source: item: ReviewItem
- ReviewItem 字段: id, surface, reading?, meaning, originalText, createdAt, mastered
- 所有用户操作只通过 emit 上报，组件内部不改数据

界面要求：
1. 每个条目显示 surface、reading（存在时）、meaning、originalText、mastered。
2. 提供“已掌握/仍需学习”切换按钮，点击只 emit mastery-change。
3. 提供删除按钮，点击只 emit remove。
4. 点击 originalText 只 emit open-source。
5. 空列表显示：还没有复习内容，去框选一段日文吧。
6. mastered 为 true 的条目视觉上置灰。
7. 使用 <script setup lang="ts">、scoped CSS，不新增依赖。
8. 不请求网络，不读写 localStorage，不 import service/store，不改 App.vue。

完成后必须执行（顺序不能变）：
- npm run typecheck
- npm test

说明：typecheck 会检查你新建的组件文件，必须全绿。npm test 目前只覆盖 src/core 下已有的测试，它通过不代表组件正确，不能代替 typecheck。

如果命令失败，只修复 ReviewList.vue 自身问题；如果失败来自其他文件，停止并报告，不要修改其他文件。

最终只汇报：
1. 修改的文件路径；
2. 两条命令的执行结果；
3. 阻塞项，没有就写“无”。
```
