# CareDoer 第一阶段演示

## CareDoDo 家庭端和运营后台演示

在仓库根目录运行 `python3 tests/preview_workspace.py`，打开[家庭端](http://127.0.0.1:8791/?role=family#/zh/account)或[运营后台](http://127.0.0.1:8791/?role=staff#/zh/account)。演示使用模拟数据，刷新后重置。

在运营后台展开第二条「日常生活协助」，修改状态并保存，再添加内部备注。在同一页切回家庭端，可以看到更新的进度，内部备注仅运营人员可见。

## GitHub Pages 旧版演示（main 分支）

- CareDoDo 演示（英文）/ CareDoDo demo (EN): [https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/en](https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/en)
- CareDoDo 演示（中文）/ CareDoDo demo (ZH): [https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/zh](https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/zh)
- CareDoDo 隐私说明 / Privacy notice (EN): [https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/en/privacy](https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/en/privacy)
- CareDoDo 隐私说明 / Privacy notice (ZH): [https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/zh/privacy](https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/zh/privacy)
- CareDoer 第一阶段演示 / Main preview: [https://jo85dingzhen.github.io/caredoer-phase1-preview/](https://jo85dingzhen.github.io/caredoer-phase1-preview/)

从岗位查看工作场景、对应培训、所需凭证和申请上岗的步骤。托育儿科急救首班链接至 ALLCPR 的正式报名页。PHS 意向演示与测试记录仅保存在当前浏览器；「测试记录」可模拟儿科急救报名、取消和退款。测试表单请使用示例资料。

新增「报名与付款 / 安全保障」（`#payment-safety`，导航与页脚可达）：儿科急救报名与付款只走 ALLCPR Enrollware，PHS 仅意向登记、无付款入口；该区不写死价格，页面价格待确认（站内现有 $115 与 Kenny 方案 $119 未统一，见 `PRICE-TBC` 注释），退款规则待 Andy 提供。

本地预览可直接打开 index.html。GitHub Pages 从 main 分支的根目录发布。


## 2026-12-04：按 Andy 确认更新

- 儿科急救首班已于 2026-12-02（周三）上午 9:00 开课；正式报名仍指向 ALLCPR Enrollware。凭证名称改为暂定全称，最终以证书模板为准。后续班次待确认。
- PHS 对外文案改用 Andy 提供的意向登记原文，仍无付费入口，不宣称该课程已获批准。

## 2026-11-17：meeting 与第一周增量

- 课程详情显示岗位编号、学时、费用、交付主体、发证范围、取消退款、下一班七项信息。Andy 已确认的儿科急救保留 12/2、$115；方案里的 12/5、$119 不覆盖实际班次。
- PHS、Babysitter、EC-L1 可预览开班通知。PHS 仍保留不留联系方式的匿名兴趣演示。课程通知与自愿职业意向分别处理，PHS 不出现付费入口。
- 补三条首批场景路线与凭证分类说明；新职业意向和通知表单不把姓名邮箱存进浏览器。
- `server.py` 是仅监听 `127.0.0.1` 的本机联调服务，支持 SQLite 持久保存、重复提交处理、角色隔离、分项 CSV 导出及跟进记录。它不是生产后端，也没有邮件、支付或已确认的服务覆盖。
- 静态部署的 `preview-config.js` 默认禁止网络提交；只有本机联调服务动态提供的配置会启用提交。不要把 `mode: local` 改为生产配置。

### 本机联调

保留 CareDoDo 与 CareDoer 的兄弟目录结构，在本目录运行：

```sh
python3 server.py --port 8770 --demo-access
```

- CareDoer：`http://127.0.0.1:8770/`
- CareDoDo：`http://127.0.0.1:8770/caredodo-preview/index.html#/en/request`
- 接收台：`http://127.0.0.1:8770/caredoer-phase1-preview/admin.html`

仅使用示例资料。接收台输入 `.local-data/demo-access.json` 中对应角色的令牌：`eddie` 只能看课程通知和职业意向，`ops` 只能看家庭需求，`admin` 可查看全部本机测试记录。令牌只在接收台的内存中保留，清除后需重新输入；每次用 `--demo-access` 启动会生成新的默认令牌。不加此参数且未配置环境变量时，管理接口默认关闭。

`.local-data/` 不可上传、提交 git 或打包；其中是本机测试库和访问令牌。服务器拒绝访问此目录和 Python 源码。没有向 Eddie 或运营实际交付数据；通知导出明确标记 `not_sent_local_test`。

### 测试

```sh
python3 -m unittest discover -s tests -p 'test_*.py' -v
node tests/client.test.cjs
```

真实 ALLCPR 报名、付款、取消、退款及自动通知需要对应管理员权限和测试方式。本机测试不会改变订单，也不能作为这些交易已经验收的证据。存量「测试记录」的模拟取消退款仍只作用于浏览器中的测试数据。
