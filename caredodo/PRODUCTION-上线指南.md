# CareDoDo 生产上线指南

默认站点仍是预览模式：不会发送数据。只有完成以下步骤、并确认业务与法务门禁后，才可切换为生产模式。

1. Joseph 在 [Supabase](https://supabase.com/) 创建 Free tier 项目。
2. 在项目的 SQL Editor 按文件名顺序执行 `supabase/migrations/` 中尚未应用的迁移。
3. `supabase/seed.sql` 不含真实覆盖数据，可不执行。Andy 确认后再由管理员录入真实 ZIP × 服务 × 状态；不要把样例 ZIP 当成真实覆盖。
4. 在 Project Settings > API 复制 **Project URL** 和 **publishable key**（`sb_publishable_...`；旧版 anon key 也支持）。这些 key 可以出现在静态站中：权限由 RLS 限制。绝不复制、提交或使用 `service_role` 或 `sb_secret_...` key。
5. 编辑 `caredodo/preview-config.js` 中 `const runtime = validateConfig(...)` 的配置：填入 Project URL、anon key，并将 `mode` 改为 `production`。配置校验失败会自动回退为预览模式，并在控制台和页面显示提示。
6. 在 Authentication > URL Configuration 添加 Redirect URLs：
   - `https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/`
   - `http://localhost:8000/caredodo/**`（本地测试）
   - 自定义域名：**待确认 / TBC**
7. 在 Authentication 配置邮件模板。Free tier 邮件投递限制、发件域名和 SMTP 配置均需确认；如需可靠投递，配置已获批准的 SMTP（待确认）。
8. 创建首位管理员：先用站点注册账户，再在 SQL Editor 执行（替换邮箱）：

```sql
update public.profiles set role = 'admin'
where id = (select id from auth.users where email = 'admin-email@example.com');
```

账户资料中的角色不能由浏览器修改；角色调整仅由项目管理员在 SQL Editor 执行。注册时选择 CareDoer 只是用户自行选择的意向，**不是**验证；真实 CareDoer 核验状态为**待确认**。

9. 本地预览：`python3 -m http.server 8000`，然后打开 `http://localhost:8000/caredodo/index.html#/zh`。切换生产模式前，使用一个测试账户验证魔法链接、密码登录、个人资料、意向提交、ZIP 查询和管理员状态更新。

## 切换前必须确认

- Andy：真实 ZIP 覆盖、服务规则与公开状态。
- Eddie：谁接收并跟进意向、回复时效（待确认）。
- 经营主体（待确认）、保险（待确认）。
- CareDoer 背景审查、资格和授权规则（待确认）。
- 价格、取消和退款规则（待确认）；本站不收集卡号，培训付款只能跳转 Enrollware。
- Kenny/legal：隐私说明法律审核、数据保留期限（待确认）、删除与访问请求流程。
- 自定义域名：待确认 / TBC。

隐私说明在上线前后均须保留“草稿，待法务审核 / Draft, pending legal review”标记，直至法务书面批准替换。

### 新增进度记录及内部备注（仅本地验证）

- 本次未修改云端。后续获批部署前，确认测试库按顺序包含 `20261218033157_request_follow_up.sql`，在隔离环境运行 `bash tests/run_flow.sh`。该迁移增加需求状态历史和独立的运营备注表。旧库只有当前状态和提交时间，缺少的历史不会推测补写。
- 运营账号可新增和读取内部备注，家庭账号和访客均无权查看或写入。复核备注留存和人员权限后再启用。删除需求会同时删除关联备注，删除经办人账号仅清空对应作者标识。
- 验收时用两户家庭和运营账号检查状态历史隔离、重复保存同一状态以及备注不可见性。登录提交可返回自己的编号，访客提交仍不请求读取数据。
