# CareDoDo static site

Static demonstration of non-medical companionship, daily assistance and light housekeeping. English and Chinese pages share the same service and ZIP-code flows.

All coverage, prices and service arrangements remain examples or pending confirmation. The checked-in default is `preview` mode: forms do not send or store personal information, and login is not available. The CareDoer link opens the separate training preview.

Production mode is opt-in and requires a Supabase Project URL plus anon public key. It lazily loads Supabase only after configuration validation, and falls back to preview mode if configuration is invalid or resembles a prohibited `service_role` key. See [PRODUCTION-上线指南.md](PRODUCTION-上线指南.md) and `../supabase/` for setup, RLS, seeds, and retention guidance. Privacy Notice remains “草稿，待法务审核 / Draft, pending legal review”.

No build is required. GitHub Pages serves this directory from the existing repository. See assets/photos/CREDITS.md and the font license files for asset credits.

## 家庭端和运营后台演示

在仓库根目录运行 `python3 tests/preview_workspace.py`，然后打开[家庭端](http://127.0.0.1:8791/?role=family#/zh/account)或[运营后台](http://127.0.0.1:8791/?role=staff#/zh/account)。只使用示例资料，刷新后重置。

### 进度记录与内部备注

登录家庭账户提交后，可用回执上的 8 位编号查找需求。展开「我的需求」可查看实际发生的状态变化，最新记录在上方。访客提交不返回编号，也不开放按编号查询个人资料。

在「需求跟进」里展开详情，输入不含敏感信息的交接内容后点「保存备注」。可单独记录下一步，不会同时更改状态或通知家庭。列表显示最近 20 条内部备注。切换到家庭端，同一需求应只显示状态记录和原始申请内容。演示请在同一标签页切换角色，各标签页的模拟数据互相独立。
