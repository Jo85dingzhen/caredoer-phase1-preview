# CareDoDo 康都都

**家庭生活支持 · 中英双语演示**

为家人寻找陪伴、日常生活协助或轻家务服务。家庭可以提交需求、跟踪进度，运营人员可以在同一条记录上跟进和交接。

[家庭端与运营后台](caredodo/README.md)　·　[数据库说明](supabase/README.md)　·　[上线前核对](caredodo/PRODUCTION-上线指南.md)

![CareDoDo 首页，家庭可根据邮编查找服务](docs/preview/home.jpg)

## 本地体验

在仓库根目录运行以下命令。演示使用内置样例数据，无需配置云端账号。

```sh
python3 tests/preview_workspace.py
```

| [家庭端](http://127.0.0.1:8791/?role=family#/zh/account) | [运营后台](http://127.0.0.1:8791/?role=staff#/zh/account) |
| :--- | :--- |
| [![家庭查看需求进度](docs/preview/family.jpg)](docs/preview/family.jpg) | [![运营查看待办并跟进需求](docs/preview/staff.jpg)](docs/preview/staff.jpg) |
| 复制编号，查询进度，查看每次状态变化 | 按状态、服务或邮编筛选，更新进度并填写内部备注 |

> 截图来自本地开发版。家庭端一键复制、按编号和进度筛选，以及后台分状态计数仍在本地测试。

### 用同一条需求体验两个角色

1. 打开家庭端，找到「日常生活协助 · 94040」，选中并复制提交时间旁的 8 位编号。
2. 在**同一标签页**顶部切换到运营端，粘贴编号并筛选。把状态改成「已联系」，保存后再写一条内部备注。
3. 切回家庭端查看进度。家庭能看到新状态，内部备注只对运营人员可见。

> 请使用虚构资料。刷新会重置样例，多个标签页之间的数据相互独立。演示不会发送邮件、安排上门或收款。

## 其他入口

GitHub Pages 展示 `main` 分支的旧版静态内容。体验上方的双角色流程请使用本地演示。

[旧版中文站](https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/zh) · [English](https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/en) · [隐私说明草稿](https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/zh/privacy) · [Privacy notice](https://jo85dingzhen.github.io/caredoer-phase1-preview/caredodo/index.html#/en/privacy) · [CareDoer 职业培训](https://jo85dingzhen.github.io/caredoer-phase1-preview/)

<details>
<summary>CareDoer 第一阶段记录与旧版联调说明</summary>

从岗位查看工作场景、对应培训、所需凭证和申请上岗的步骤。托育儿科急救首班链接至 ALLCPR 的正式报名页。PHS 意向演示与测试记录仅保存在当前浏览器；「测试记录」可模拟儿科急救报名、取消和退款。测试表单请使用示例资料。

新增「报名与付款 / 安全保障」（`#payment-safety`，导航与页脚可达）：儿科急救报名与付款只走 ALLCPR Enrollware，PHS 仅意向登记、无付款入口；该区不写死价格，页面价格待确认（站内现有 $115 与 Kenny 方案 $119 未统一，见 `PRICE-TBC` 注释），退款规则待 Andy 提供。

本地预览可直接打开 index.html。GitHub Pages 从 main 分支的根目录发布。


### 2026-12-04 · 课程更新

- 儿科急救首班已于 2026-12-02（周三）上午 9:00 开课；正式报名仍指向 ALLCPR Enrollware。凭证名称改为暂定全称，最终以证书模板为准。后续班次待确认。
- PHS 对外文案改用 Andy 提供的意向登记原文，仍无付费入口，不宣称该课程已获批准。

### 2026-11-17 · 第一周更新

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

</details>
