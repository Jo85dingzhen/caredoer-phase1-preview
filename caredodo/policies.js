// One paired text per section. Version identifiers describe the exact copy shown at intake.
(() => {
  'use strict';
  const pair = (zh, en) => ({ zh, en });
  const section = (zh, en, bodyZh, bodyEn) => ({ title: pair(zh, en), body: pair(bodyZh, bodyEn) });
  const privacy = pair('隐私政策', 'Privacy Policy');
  const terms = pair('网站使用条款', 'Website Terms of Use');
  const updates = section('政策变更', 'Changes to this policy',
    '我们会在本页公布修订内容、生效日期和版本号。重大变更将在生效前通过网站醒目提示告知。法律要求另行通知或取得同意时，我们会先完成相应程序，再按新用途使用资料。',
    'We will post revisions, the effective date and the version here. We will prominently announce material changes on the site before they take effect. If a new use requires separate notice or consent by law, we will provide that notice or obtain that consent first.');
  const conduct = section('合理使用与网站内容', 'Acceptable use and site content',
    '您可以为自己或家人查阅、保存和打印本站资料。请尊重他人的隐私与知识产权，不得冒用身份、提交虚假需求、绕过访问限制、批量抓取个人资料或干扰网站运行。本条款不限制法律允许的其他使用方式。',
    'You may consult, save and print information for yourself or your family. Respect privacy and intellectual property rights. Do not impersonate others, submit false requests, bypass access controls, harvest personal information or disrupt the site. Other uses permitted by law remain available.');
  const external = section('外部网站与课程', 'Other websites and courses',
    '点击外部链接后，请查看对方的隐私政策和服务条件。课程报名、付款、证书、退改由相应机构按其条款处理。课程结业不代表获得上岗许可、聘用或家庭服务订单。',
    'Review the privacy policy and terms of each external site you visit. Course providers administer enrollment, payments, credentials, changes and refunds under their own terms. Completing a course does not confer permission to work, employment or a household assignment.');
  const rights = section('法律权利与条款变更', 'Legal rights and changes',
    '您依法享有的消费者权利、救济途径及我们依法不得排除的责任不受影响。若某一条款无法执行，其余条款在法律允许的范围内继续适用。重大修订将在生效前于本站显著位置公布，注明生效日期。依法需要您另行同意的，我们会另行征求同意。',
    'These terms preserve your consumer rights and remedies and any liability that cannot lawfully be excluded. If one provision is unenforceable, the rest apply to the extent permitted by law. We will post material revisions prominently before they take effect, state the effective date and seek separate agreement when required by law.');

  const intake = {
    version: '2026-12-18.2', draftDate: '2026-12-18', effectiveOn: null, contact: '',
    privacy: {
      title: privacy,
      lead: pair('Gosvea Inc. 运营 CareDoDo。您可以先浏览服务，无需注册。本政策说明我们在您查询服务范围、管理账号或提交家庭需求时如何处理资料，以及您有哪些选择。',
        'Gosvea Inc. operates CareDoDo. You can browse without an account. This policy explains how we handle information when you check coverage, manage an account or ask for help at home, and what choices you have.'),
      sections: [
        section('查询服务范围', 'Checking coverage',
          '查询时，网站将五位邮编发送至 Supabase，用于查找该地区的服务状态。您无需提供街道地址或精确位置。仅查询邮编不会创建服务需求。',
          'A coverage check sends the five-digit ZIP code to Supabase to look up local availability. No street address or precise location is needed. A ZIP check alone does not create a service request.'),
        section('注册与登录', 'Accounts and sign-in',
          'Supabase 处理邮箱、密码或一次性登录链接，用于验证身份和维护登录状态。我们保存账号标识、角色、创建时间，以及您提供的显示名称和语言偏好。浏览器会保存登录会话和登录语言。共用设备上请在使用后退出，切勿转发登录链接。',
          'Supabase processes your email and password or one-time sign-in link to authenticate you and maintain your session. We store your account ID, role, creation date and any display name and language preference you provide. Your browser stores session and sign-in language data. Sign out on shared devices and keep sign-in links private.'),
        section('登记家庭需求', 'Information you submit',
          '请选择服务、填写邮编并确认资料处理说明。语言、意向计划、邮箱、电话和留言由您选填。若希望工作人员回复，请提供本人的联系方式。我们使用这些资料核对需求、评估可用性并与您沟通。意向计划可能与留言一同保存。',
          'Choose a service, enter a ZIP code and acknowledge the data notice. Language, plan preference, email, phone and message are optional. Supply your own contact details if you want a reply. We use this information to clarify your needs, assess availability and follow up. A plan preference may be stored with your message.'),
        section('代家人登记与敏感资料', 'Family requests and sensitive details',
          '代他人填写前，请取得本人许可或确认您具有相应权限。请只描述日常任务，例如陪同散步。不要填写服务对象姓名、诊断、用药、证件号码、具体地址、门禁信息、银行卡号或未成年人的个人资料。本站面向成年用户。',
          'Obtain permission or confirm your authority before acting for someone else. Describe everyday tasks, such as accompanying someone on a walk. Omit the recipient’s name, diagnoses, medications, ID numbers, street address, access codes, card details and information about minors. This site is intended for adults.'),
        section('处理记录与访问权限', 'Follow-up and access',
          '我们记录需求编号、确认状态、政策版本、时间及进度变化。登录提交的需求关联当前账号。访客需求也会保存，但不会自动加入日后创建的账号。获授权的运营人员可查看相关资料、联系您并添加内部备注。家庭端不显示内部备注。亲属关系本身不授予账号访问权。',
          'We record a reference, acknowledgment, policy version, timestamps and status changes. Requests made while signed in are linked to the current account. Guest requests are stored but do not appear automatically in a later account. Authorized staff can review details, contact you and add internal notes. Notes are hidden from the family dashboard. Kinship alone confers no account access.'),
        section('接收资料的服务商及其他披露', 'Providers and other disclosures',
          'Supabase 提供身份验证和数据库服务。托管、脚本分发及邮件服务商为提供网页、发送验证邮件和防范滥用，可能处理邮箱、IP 地址、浏览器信息、请求时间及安全日志中与其服务有关的部分。我们仅在履行法定义务或依法保护人身、账号及系统安全所需的范围内向有关机构披露资料。',
          'Supabase provides authentication and database services. Hosting, script delivery and email providers may process relevant email addresses, IP addresses, browser details, request times and security logs to deliver pages and verification messages and prevent abuse. We may disclose information to authorities as necessary to comply with law or lawfully protect people, accounts or systems.'),
        section('追踪、广告与外部链接', 'Tracking, advertising and links',
          '本站未安装跨站广告追踪器，也未启用允许第三方通过本站持续追踪您在不同网站活动的功能。我们不出售本站收集的个人信息，也不为跨情境行为广告共享这些信息。本站不进行此类追踪，因此浏览器的“请勿追踪”信号不会改变本站功能。我们会按适用法律处理全球隐私控制（GPC）信号。外部课程网站另行适用其隐私政策。',
          'This site uses no cross-site advertising trackers and has no feature enabled for third parties to track activity across sites over time. We do not sell personal information collected here or share it for cross-context behavioral advertising. Because we do not use such tracking, Do Not Track signals do not change site behavior. We honor Global Privacy Control signals as required by law. External course sites have their own privacy policies.'),
        section('保存与删除', 'Retention and deletion',
          '账号资料按维护账号的需要保存。需求、联系信息及内部备注按跟进和解决相关问题的需要保存。确认记录按核实授权及履行法定义务的需要保存。安全日志按调查异常、保护系统的需要保存。目的完成后删除或去标识化，依法必须保留或处理争议所需的部分除外。删除账号不会自动删除需求，请明确说明希望一并处理的记录。',
          'We retain account data while needed to maintain your account. We keep requests, contacts and notes for follow-up and dispute resolution, acknowledgments for permission and compliance records, and logs for security investigations. When no longer needed, records are deleted or de-identified, except where required by law or needed for disputes. Deleting an account does not automatically erase requests. Identify any related records you want removed.'),
        section('您的选择与隐私请求', 'Your choices and privacy requests',
          '您可以修改个人资料中的显示名称和语言。按适用法律，您或获授权代理人可申请了解、查阅、复制、更正或删除资料，或行使适用的退出和限制使用权。请说明请求类型和便于回复的方式，提供需求编号（如有）。我们可能核验身份和代理权限。请勿直接发送证件或密码。行使权利不会导致歧视性待遇。',
          'Edit your display name and language in your profile. Where applicable, you or an authorized agent may request information, access, a copy, correction or deletion, or exercise opt-out and limitation rights. Specify the request, a reply method and any reference number. We may verify identity and authority. Do not send ID documents or passwords unsolicited. We do not discriminate for exercising these rights.'),
        updates
      ]
    },
    terms: {
      title: terms,
      lead: pair('本条款适用于 Gosvea Inc. 运营的 CareDoDo 网站。您可以了解服务、查询地区和提交需求。登记免费，上门服务须由家庭与实际服务方另行确认。',
        'These terms cover the CareDoDo website operated by Gosvea Inc. You can explore services, check coverage and submit a request at no charge. A visit requires a separate arrangement between the household and the actual provider.'),
      sections: [
        section('服务范围与紧急情况', 'Service scope and emergencies',
          '本站提供老人陪伴、日常生活协助和适老化轻家务的信息与咨询。本站不提供医疗诊断、治疗、专业护理、持续安全监护或紧急响应。遇到紧急情况，请立即联系当地紧急服务，切勿等待网站回复。',
          'The site offers information and inquiries about companionship, everyday assistance and light housekeeping for older adults. It provides no diagnosis, treatment, clinical care, continuous safety monitoring or emergency response. In an emergency, contact local emergency services immediately. Do not wait for a website reply.'),
        section('账号与代理权限', 'Accounts and authority',
          '请由有权作出相关决定的成年人登记。请准确填写资料，妥善保管账号和登录凭据。代家人咨询须事先取得许可或具有合法权限。联系人、服务对象和获准查看记录的人可能不同。代填表单不授予查看他人资料、签订服务协议或代为付款的权限。',
          'Requests should come from adults authorized to act. Provide accurate details and protect your credentials. Obtain permission or legal authority before inquiring for a family member. The contact, recipient and authorized viewer may differ. Completing a form grants no authority to view another person’s records, sign a service agreement or make payments on their behalf.'),
        section('提交与进度', 'Requests and status',
          '您可登录或以访客身份提交。登录后可查看该账号提交的需求。访客无法通过账号查询该次提交。需求编号仅用于查找记录。邮编结果、页面示例及“审核中”“已联系”等状态均不保证服务覆盖、人员匹配、回复时限或上门时间。',
          'You can submit as a guest or while signed in. Your account shows requests submitted through it. Guest submissions cannot be tracked there. A reference number identifies a record. ZIP results, examples and statuses such as “Reviewing” or “Contacted” do not guarantee coverage, a match, response time or a visit.'),
        section('联系与停止跟进', 'Contact and stopping follow-up',
          '工作人员可使用您主动留下的联系方式核实本次需求。提交表单不代表同意接收营销信息、被录音录像或参与公开宣传。您可在工作人员联系时要求修改、撤回需求或停止跟进，提供编号有助于查找。停止联系与删除资料是两项不同的请求。',
          'Staff may use the contact details you supply to discuss this request. Submission gives no permission for marketing messages, recording or publicity. When staff contact you, you may amend or withdraw the request or ask them to stop following up. A reference helps locate the record. Stopping contact and deleting data are separate requests.'),
        section('人选与上门确认', 'Confirming a provider and visit',
          '网站运营方与实际上门服务方可能不同。接受安排前，请核实服务方名称和联系方式、服务人员身份、相关资质与核验范围、保险、工作内容、安全要求及紧急联系人。仅在确认安排后，通过双方认可的安全渠道提供必要的入户资料。请勿在初次留言中提供钥匙或门禁信息。',
          'The website operator and the in-home provider may differ. Before accepting a visit, verify the provider’s name and contacts, worker identity, relevant qualifications, scope of screening, insurance, tasks, safety needs and emergency contacts. Share essential entry details only after confirmation through an agreed secure channel. Never include keys or access codes in an initial message.'),
        section('费用与付款', 'Charges and payment',
          'Basic、Plus 和 Family 用于说明服务偏好。选择计划不会下单、扣款或开通自动续费。本站的需求表不收取服务费，也不接收支付资料。接受付费服务前，请向实际服务方确认时长、最低收费、总价、额外费用、付款对象和付款方式。',
          'Basic, Plus and Family express preferences. Selecting a plan creates no order, charge or automatic renewal. The request form takes no fees or payment details. Before agreeing to paid services, confirm duration, minimum charges, total price, extra costs, payee and payment method with the provider.'),
        section('改期、取消、退款与投诉', 'Changes, cancellations, refunds and complaints',
          '撤回尚未确认的免费需求不产生取消费。上门服务的改期、取消、缺席和退款规则须在您接受服务前另行说明。已有服务安排请联系确认文件中的服务方，并保留沟通记录。提出投诉时请说明日期、涉及的服务和希望解决的问题。法律赋予您的权利不受影响。',
          'Withdrawing an unconfirmed free inquiry carries no cancellation fee. Visit terms for rescheduling, cancellation, missed visits and refunds must be disclosed separately before acceptance. For an existing arrangement, contact the provider named in your confirmation and retain correspondence. For complaints, describe the date, service and requested resolution. Your statutory rights remain intact.'),
        conduct, external, rights
      ]
    }
  };

  const preview = {
    version: '2026-12-18.2-preview', draftDate: '2026-12-18', effectiveOn: null, contact: '',
    privacy: {
      title: privacy,
      lead: pair('本政策适用于 Gosvea Inc. 的 CareDoDo 公开演示网站。请使用虚构资料。演示网站不开放真实账号、需求收件、上门预约或付款。',
        'This policy covers the public CareDoDo demonstration site from Gosvea Inc. Use fictional details only. Live accounts, request intake, bookings and payments are disabled.'),
      sections: [
        section('您输入的资料', 'Information you enter',
          '邮编查询使用示例数据。需求和联系表单可演示填写姓名、联系方式、家庭关系、服务偏好、留言和确认选项。职业自评根据您的选项在浏览器中计算建议。网站不会将这些输入发给运营人员或写入客户数据库。请勿输入真实个人资料、病情、具体地址、门禁或付款信息。',
          'ZIP checks use sample data. Forms demonstrate names, contact details, family relationships, preferences, messages and acknowledgments. Career assessment suggestions are calculated in your browser. The site does not send these entries to staff or write them to a customer database. Do not enter real personal, medical, address, access or payment details.'),
        section('浏览器与托管记录', 'Browser and hosting records',
          '网页仅在演示过程中使用表单内容。浏览器的自动填充、历史记录或页面恢复功能可能保留信息。若您通过 GitHub Pages 访问，GitHub 会为保障安全记录访客 IP 地址。托管方还可能处理请求路径、时间及浏览器信息。此类日志由托管方按其隐私政策管理。',
          'The page uses form entries only for the demonstration. Browser autofill, history or session restoration may retain data. When you visit through GitHub Pages, GitHub logs visitor IP addresses for security. Hosting services may also process request paths, times and browser information. Their policies govern these logs.'),
        section('追踪与外部网站', 'Tracking and external sites',
          '本演示网站没有安装广告追踪器，不出售个人信息，也不为跨情境行为广告共享个人信息。我们未启用允许第三方跨网站持续跟踪用户的功能。由于本站不进行此类追踪，浏览器的“请勿追踪”和全球隐私控制信号不会改变演示功能。访问外部课程、报名或其他链接后，由对方网站按其政策处理信息。',
          'This demo uses no advertising trackers and does not sell personal information or share it for cross-context behavioral advertising. We have not enabled third-party tracking across websites over time. Because no such tracking is enabled, Do Not Track and Global Privacy Control signals do not change the demonstration. External course, enrollment and other sites have their own policies.'),
        section('您的选择', 'Your choices',
          '您可以不填写任何表单，直接浏览网站。需要清除本机资料时，请关闭演示页，并按浏览器设置清除自动填充资料和浏览记录。有关 GitHub Pages 日志的隐私请求，请使用 GitHub 隐私声明中的联系渠道。演示联系表单不会发送消息。',
          'You can browse without using any form. To clear local details, close the demo and remove saved autofill and history in your browser settings. For GitHub Pages log requests, use the contact options in GitHub’s privacy statement. The demo contact form does not deliver messages.'),
        updates
      ]
    },
    terms: {
      title: terms,
      lead: pair('本条款适用于 Gosvea Inc. 的 CareDoDo 公开演示网站。页面用于展示家庭如何了解服务和填写需求。所有演示表单仅供试用。',
        'These terms cover the public CareDoDo demonstration site from Gosvea Inc. The site illustrates how households can explore support and enter a request. All forms are for demonstration only.'),
      sections: [
        section('用途与安全', 'Purpose and safety',
          '网站介绍老人陪伴、日常生活协助和适老化轻家务。演示页不提供实际服务、医疗建议、诊断、治疗、专业护理或紧急响应。如遇紧急情况，请立即联系当地紧急服务。请勿通过演示表单求助、报告事件或投诉。',
          'The site illustrates companionship, everyday assistance and light housekeeping for older adults. It provides no actual visits, medical advice, diagnosis, treatment, clinical care or emergency response. For emergencies, contact local emergency services immediately. Never use demo forms to seek help, report incidents or file complaints.'),
        section('模拟提交与服务安排', 'Simulated submissions and arrangements',
          '请使用示例资料。邮编结果、计划、人员和进度仅用于说明流程。点击演示按钮不会提交真实需求、通知工作人员、安排回访、签订服务合同或产生费用。请勿据此安排照护。正式服务须另行核实服务方、人员、时间、费用、安全安排和退改规则。',
          'Use sample data. ZIP results, plans, people and status displays illustrate a process. Demo buttons send no live request, notify no staff, arrange no callback, create no service contract and incur no charge. Do not rely on them to arrange care. Real services require separate confirmation of provider, personnel, timing, charges, safety and cancellation terms.'),
        conduct, external, rights
      ]
    }
  };
  window.CarePolicies = Object.freeze({ intake, preview });
})();
