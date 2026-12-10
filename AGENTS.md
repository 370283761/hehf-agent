# 硬规则

1. 建票必须由人显式要求；讨论需求不算建票。
2. 先领后写：领取 = status/doing + 一条 claim 评论；不领不写。
3. 分支命名 `feature/<issue号>-<短描述>`；PR 描述必须写 `Closes #N`。
4. 自测证据写进 PR；没跑过不许写"已测试"。
5. QA 必须由另一个 Agent/会话独立验收，开发不自评。
6. 合并门九判据全过，且负责人摘 hold 后才合并。
7. 门挂了不合并，不许人工代合兜底。
8. 状态机：triage → ready → doing → verify → merge → done；FAIL 回 doing + rework。
