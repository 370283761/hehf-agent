状态机命令说明。

- claim: status/doing + claim 评论
- ready: status/ready (+hold)
- verify: status/verify
- merge: status/merge (+hold)
- close: status/done + 关票

## sweep.py --json 输出契约

- 输出单行 JSON（`json.dumps(..., ensure_ascii=False)`），stdout 只有这一行；调试信息一律走 stderr。
- 结构：`{"repo","generated_at","groups":[{"key","title","items":[{"number","title","url","labels","held"}]}]}`
- 参数白名单：只接受 `--json`。其他任何参数（含 `--json=1`、`--jsonx`）一律 stderr 报错、非 0 退出，stdout 保持 0 字节。

held 字段名：held

`hold` 是**叠加**标记，不是互斥状态：一张票挂了 hold，会同时出现在 `hold` 桶和它原本的状态桶里。

因此六组**不是**对票的划分，**不能相加**——求和会重复计数。机器消费请用 `held` 字段判断是否挂起，或按票号去重后再统计。
