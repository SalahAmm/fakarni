# v2.1 copy additions — shop app, staff, campaigns, filters

- Status: copy additions for review — merge into `docs/COPY.md` and `lib/i18n/v2` **before** UI (D2/D3 gate). No source edits in this file.
- Date: 2026-12-14 · Owner: copywriter.
- Sources: `docs/design/v2-1/01–08`, ADRs 0008/0009/0010, `docs/COPY.md` v2 deck, `.agents/product-marketing.md`.
- Scope: only the v2.1 surfaces (shop app, staff, Home/People, filters/segments/bulk, Messages/campaigns, onboarding, settings, claim/pass fixes, statuses/flags). The v2 voice, Darja rules, banned terms and claims register stay in force unchanged.

**How to read:** every row is paste-ready (`| Key | العربية | Français |`). Rows marked **(reuse)** take an existing `docs/COPY.md` value unchanged. Rows marked **(change)** replace an existing key's value. `{placeholders}` are inline; AR and FR must keep the identical placeholder set per key. No component may hard-code any of this.

## 0. Copy decisions locked for v2.1

1. **The gift is not "free".** `claim.summaryPrice` is «بلا دفع اليوم» / "Sans paiement aujourd'hui", never «مجاني» / «gratuit» / "Offert". The condition stays adjacent: first mattress or bed, one per customer, subject to stock. The claim form charges nothing; that is the fact being said.
2. **Automatic WhatsApp is never implied.** The owner-facing name is «واتساب رسمي» / "WhatsApp officiel" (or «الواتساب التلقائي» for the capability). It can show "activated" only when provider, approved template, marketing consent and spend cap are all green; every other state says «ماشي مفعّل» and manual stays the default.
3. **No one-tap-to-many.** The manual channel is «يدوي، واحد واحد» / "Manuel, un par un", capped at 20; above 20 the copy names the real requirement (official WhatsApp). No «إرسال جماعي» / "envoi groupé", no fake bulk button.
4. **No guaranteed delivery.** Status vocabulary is fixed: 2xx = «مقبول», webhook = «توصّل», owner confirmation = «بعثت», missing webhook = «ما عندناش تأكيد». Nothing else may imply a message arrived.
5. **Marketing consent is a separate word.** `consent.marketing` is «رضا الخبار» / "Accord nouveautés", with the hint that gift-reminder consent does not cover news. STOP/«توقف»/«إيقاف» suppresses marketing and cancels pending news; the STOP line is auto-added and not editable.
6. **Staff safety.** Only the owner resets a staff PIN; staff copy sends them to the owner. The owner's recovery is a printed one-time code; no "forgot PIN" backdoor appears anywhere.
7. **Time ranges** are written «من 21:00 حتى 09:00» / «de 21 h à 9 h» and «من 09:00 حتى 19:00» (this fixes the reversed-range bug). Quiet hours and the window are states, never persuasion.
8. **Test rows are labelled** «تجربة» / "Test" wherever they could be mistaken for a customer, and are excluded from counters and results. No invented proof, no reviewer quotes, no counts the app cannot observe.
9. **Experiment `claim_v21` adds no customer-visible copy.** Variants change layout/behaviour only; no "new", "beta", "essai" or "bientôt" labels ship to customers.
10. **French is written, not calqued.** «قفل للعميل» is rendered "Verrouiller devant le client" (the lock is for the customer standing there, not a lock owned by the customer).

## 1. Merge plan and namespace map

| Surface | Prefix | Destination file | Action |
|---|---|---|---|
| Shop shell, nav, More, lock/login, install | `shop.*` | `lib/i18n/v2/shop.ts` (new) | new |
| Staff setup, invite/join, recovery, team, devices, own PIN | `staff.*` | `lib/i18n/v2/shop.ts` | new |
| Home | `today.*` | moved from `owner.ts` to `shop.ts` | reuse + changes below |
| People list | `visitors.*` | moved to `shop.ts` | reuse, count via `formatVisitors` |
| People filters | `filters.*` | `shop.ts` | new |
| Saved segments | `segments.*` | `shop.ts` | new |
| Bulk bar / tag / export / delete | `bulk.*`, `tags.*` | `shop.ts` | new |
| Person sheet | `sheet.*` + `person.*` | `shop.ts` | reuse + new |
| Scan additions | `scan.*` | `shop.ts` | new keys only |
| Messages + composer + templates + automations | `messages.*`, `templates.*`, `automation.*` | `lib/i18n/v2/messages.ts` (new) | new |
| Consent + STOP | `consent.*` | `messages.ts` | new |
| Onboarding | `onboarding.*` | `shop.ts` | new |
| Settings subpages | `settings.*` | `shop.ts` | reuse + new |
| Claim/pass fixes | `claim.*`, `pass.*`, `success.*`, `common.*` | `lib/i18n/v2/customer.ts` | changes below |
| Staff push | `push.staff.*` | `messages.ts` | new |
| Flags, shared errors/empty/aria | `flags.*`, `error.*`, `empty.*`, `aria.*` | `shop.ts` / `common.ts` | new |

Recommended API: keep `getCopy(locale)` for the customer app and add `getShopCopy(locale)` in `lib/i18n/v2/index.ts`; shape-identical AR/FR, same compile-time parity rule. Retire `queue.*`, `today.strip.*`, `login.*`, `setup.*` after the `/admin` → `/shop` redirects land (mapping in §12).

## 2. Shop shell and navigation

| Key | العربية | Français |
|---|---|---|
| `shop.appName` | المحل — ماي لايف | Boutique — My Life |
| `shop.appShort` | المحل | Boutique |
| `shop.tab.home` | اليوم | Accueil |
| `shop.tab.people` | الزوار | Clients |
| `shop.tab.messages` | الرسائل | Messages |
| `shop.tab.more` | المزيد | Plus |
| `shop.scan.open` | امسح بطاقة | Scanner une carte |
| `shop.scan.close` | سدّ | Fermer |
| `shop.role.owner` | المالك | Propriétaire |
| `shop.role.manager` | مسؤول | Responsable |
| `shop.role.counter` | كاشير | Vendeur |
| `shop.switchStaff` | بدّل الحساب | Changer de compte |
| `shop.header.account` | حسابك | Votre compte |
| `shop.header.language` | اللغة | Langue |
| `shop.lockForCustomer` | قفل للعميل | Verrouiller devant le client |
| `shop.lockNow` | اقفل درك | Verrouiller maintenant |
| `shop.more.title` | المزيد | Plus |
| `shop.more.insights` | الأرقام | Chiffres |
| `shop.more.settings` | الإعدادات | Réglages |
| `shop.more.team` | الفريق | Équipe |
| `shop.more.poster` | البوستر | Affiche |
| `shop.more.newVisitor` | زيد زائر | Ajouter un client |
| `shop.more.export` | حمّل الزوار CSV | Télécharger les clients (CSV) |
| `shop.more.help` | المساعدة والدعم | Aide et support |
| `shop.more.install` | ثبّت التطبيق | Installer l'application |
| `shop.more.insightsHint` | نسبة الرجوع والمتابعة. | Taux de retour et suivi. |
| `shop.more.settingsHint` | المحل، الهدية، الأمان. | Boutique, cadeau, sécurité. |
| `shop.more.teamHint` | الموظفين والأجهزة. | Équipe et appareils. |
| `shop.more.posterHint` | اطبع بوستر الباب. | Imprimer l'affiche. |
| `shop.more.newVisitorHint` | سجّل زبون بيدك. | Enregistrer un client vous-même. |
| `shop.more.exportHint` | نزّل الزوار في ملف. | Exporter les clients. |
| `shop.more.helpHint` | حالة التطبيق والمساعدة. | État de l'app et aide. |
| `shop.more.rosterHint` | المسؤول ياخد أكثر من الكاشير. | Le responsable a plus d'accès que le vendeur. |
| `shop.more.lockHint` | اقفل الشاشة قدام الزبون. | Verrouiller devant le client. |
| `shop.more.logout` | خروج | Se déconnecter |
| `shop.more.logoutHint` | يتحيّد هذا الجهاز. الرمز مطلوب باش تدخل من جديد. | Cet appareil est révoqué. Code requis pour revenir. |
| `shop.offline` | بلا شبكة. آخر نسخة {time}. | Hors ligne. Dernière version {time}. |
| `shop.offlineWrites` | بلا شبكة. ما تقدرش تسجّل درك. | Hors ligne. Actions désactivées. |
| `shop.onlineBack` | رجعت الشبكة. | Connexion rétablie. |
| `shop.error.generic` | ما قدرناش. عاود. | Ça n'a pas marché. Réessayez. |
| `shop.error.forbidden` | ماشي عندك صلاحية. كلّم المالك. | Accès non autorisé. Contactez le propriétaire. |
| `shop.error.notFound` | هذي الصفحة ما كانتش. | Page introuvable. |
| `shop.error.stale` | الصفحة قديمة. عاود حمّلها. | Page obsolète. Rechargez. |
| `shop.error.offline` | بلا شبكة. عاود كي ترجع. | Hors ligne. Réessayez au retour du réseau. |
| `shop.install.title` | المحل في هاتفك | La boutique sur votre téléphone |
| `shop.install.body` | تلقاه بسرعة، ويخدم حتى بلا شبكة. | Accès rapide, fonctionne hors ligne. |
| `shop.install.cta` | ثبّت | Installer |
| `shop.install.later` | من بعد | Plus tard |
| `shop.install.why` | علاش؟ | Pourquoi ? |
| `shop.install.steps` | من قائمة المتصفح: «إضافة إلى الشاشة الرئيسية». | Dans le menu du navigateur : « Ajouter à l'écran d'accueil ». |
| `shop.install.done` | تثبّت. | Installée. |
| `shop.aria.tabs` | أقسام المحل | Sections de la boutique |
| `shop.aria.account` | حسابك | Votre compte |
| `shop.aria.language` | بدّل اللغة | Changer de langue |
| `shop.aria.offline` | بلا شبكة | Hors ligne |
| `shop.aria.online` | الشبكة رجعت | Connexion rétablie |
| `shop.aria.selected` | محدد | Sélectionné |
| `shop.aria.loading` | جاري التحميل… | Chargement… |

Tab labels are the only ≤9-character AR strings; FR tabs use « Accueil / Clients / Messages / Plus ». The Scan FAB keeps a label and an aria name, never text alone.

`shop.appName` keeps the ADR 0008 em dash («المحل — ماي لايف») as the app's name; it is a brand name, not a headline, CTA or push line, so the short-copy em-dash rule does not apply to that one key.

## 3. Staff: setup, login, lock, invite, recovery, team, devices

### 3.1 Setup and first login

| Key | العربية | Français |
|---|---|---|
| `staff.setup.title` | إعداد المحل | Configurer la boutique |
| `staff.setup.sub` | اسمك، رمز 6 أرقام، وكود استرجاع تطبعو. | Votre nom, un code à 6 chiffres et un code de récupération à imprimer. |
| `staff.setup.name` | اسمك | Votre nom |
| `staff.setup.pin` | رمز الدخول (6 أرقام) | Code d'accès (6 chiffres) |
| `staff.setup.pinConfirm` | أعد الرمز | Confirmez le code |
| `staff.setup.pinHint` | 6 أرقام. ما كانش استرجاع من التطبيق. | 6 chiffres. Aucune récupération dans l'app. |
| `staff.setup.pinAck` | فهمت، حفظتو | Compris, je l'ai noté |
| `staff.setup.recoveryTitle` | كود الاسترجاع | Code de récupération |
| `staff.setup.recoveryBody` | اطبعو وحطّو في مكان آمن. يخدم مرة وحدة إلا ضاع الرمز. | Imprimez-le et gardez-le en lieu sûr. Il sert une fois si vous perdez le code. |
| `staff.setup.recoveryPrint` | اطبع الكود | Imprimer le code |
| `staff.setup.recoveryAck` | طبعتو وحفظتو | Imprimé et rangé |
| `staff.setup.recoveryWarning` | بلا هذا الكود، الرجوع يتم مع الدعم. | Sans ce code, la récupération passe par le support. |
| `staff.setup.cta` | ابدا | Commencer |
| `staff.setup.errName` | اكتب اسمك. | Entrez votre nom. |
| `staff.setup.errPin` | الرمز لازم يكون 6 أرقام. | Le code doit contenir 6 chiffres. |
| `staff.setup.errPinWeak` | ما تستعملش 000000 ولا 123456. | N'utilisez pas 000000 ni 123456. |
| `staff.setup.errPinMatch` | الرمزان ماشي كيف كيف. | Les deux codes ne correspondent pas. |
| `staff.setup.errAck` | لازم تأكد بلي حفظت الكود. | Confirmez avoir noté le code. |
| `staff.setup.errFailed` | ما قدرناش نكملو. عاود. | La configuration n'a pas abouti. Réessayez. |
| `staff.setup.locked` | المحل راهو معدّ. الإعداد ما يتعاودش. | La boutique est déjà configurée. L'installation ne se refait pas. |

### 3.2 Login, lock and customer-safe lock

| Key | العربية | Français |
|---|---|---|
| `shop.login.title` | دخول المحل | Connexion boutique |
| `shop.login.sub` | اختار اسمك ودخّل الرمز. | Choisissez votre nom et entrez le code. |
| `shop.login.pickStaff` | شكون أنت؟ | Qui êtes-vous ? |
| `shop.login.pin` | الرمز | Code |
| `shop.login.cta` | دخول | Ouvrir |
| `shop.login.remember` | تذكّر هاد الهاتف 7 أيام | Se souvenir de ce téléphone 7 jours |
| `shop.login.ownerFallback` | أنا المالك | Je suis le propriétaire |
| `shop.login.support` | نسيت الرمز؟ كلّم المالك. | Code oublié ? Appelez le propriétaire. |
| `shop.login.offline` | التحقق يحتاج شبكة. | La vérification nécessite une connexion. |
| `shop.login.rate` | جربتي بزاف. عاود بعد {minutes} دقيقة. | Trop d'essais. Réessayez dans {minutes} min. |
| `shop.login.wrong` | الرمز ماشي صحيح. محاولات باقية: {n} | Code incorrect. Essais restants : {n} |
| `shop.login.deactivated` | حسابك موقوف. كلّم المالك. | Votre compte est suspendu. Contactez le propriétaire. |
| `shop.lock.reason.background` | تقفل بعد 5 دقائق في الخلفية. | Verrouillé après 5 min en arrière-plan. |
| `shop.lock.reason.idle` | تقفل بعد 15 دقيقة بلا حركة. | Verrouillé après 15 min d'inactivité. |
| `shop.lock.reason.cold` | دخّل الرمز باش تفتح. | Entrez le code pour ouvrir. |
| `shop.lock.reason.manual` | قفلتها بيدك. | Verrouillé manuellement. |
| `shop.lock.reason.customer` | قفلتها للعميل. | Verrouillé devant le client. |
| `shop.lock.reason.changed` | تبدّل شي في حسابك. دخّل من جديد. | Votre accès a changé. Reconnectez-vous. |
| `shop.lock.reason.deactivated` | حسابك موقوف. كلّم المالك. | Compte suspendu. Contactez le propriétaire. |
| `shop.lock.reason.handoff` | قفلنا بعد 30 دقيقة. | Verrouillé après 30 min. |
| `shop.lock.notMe` | ماشي أنا؟ | Ce n'est pas moi ? |
| `shop.lock.customerTitle` | الشاشة مقفولة | Écran verrouillé |
| `shop.lock.customerHint` | نادِ الفريق. | Appelez l'équipe. |
| `shop.lock.forgot` | نسيت الرمز؟ | Code oublié ? |
| `shop.lock.noRecovery` | ما كانش استرجاع من التطبيق. كلّم المالك. | Aucune récupération dans l'app. Contactez le propriétaire. |

### 3.3 Invite, join and recovery

| Key | العربية | Français |
|---|---|---|
| `staff.invite.title` | زيد صاحبك | Inviter un collègue |
| `staff.invite.sub` | اختار الدور وابعث الرابط. يخدم 24 ساعة ومرة وحدة. | Choisissez le rôle et envoyez le lien. Valable 24 h, une seule fois. |
| `staff.invite.name` | اسمه | Son nom |
| `staff.invite.role` | الدور | Rôle |
| `staff.invite.roleManagerHint` | الرسائل، الفلاتر، التصدير، والبوستر. | Messages, filtres, export et affiche. |
| `staff.invite.roleCounterHint` | المسح، الزوار، النتائج، واتساب بيدو. | Scan, clients, résultats, WhatsApp manuel. |
| `staff.invite.cta` | اعمل دعوة | Créer l'invitation |
| `staff.invite.code` | كود الدعوة | Code d'invitation |
| `staff.invite.share` | ابعث الرابط على واتساب | Envoyer le lien sur WhatsApp |
| `staff.invite.copy` | انسخ الرابط | Copier le lien |
| `staff.invite.copied` | تنسخ. | Copié. |
| `staff.invite.expires` | يصلح حتى {time} | Valable jusqu'à {time} |
| `staff.invite.pending` | ما زال ما دخلش. | N'a pas encore rejoint. |
| `staff.invite.revoke` | حيّد الدعوة | Révoquer l'invitation |
| `staff.invite.error` | ما قدرناش نعملو الدعوة. عاود. | L'invitation n'a pas abouti. Réessayez. |
| `staff.join.title` | انضم للمحل | Rejoindre la boutique |
| `staff.join.sub` | {shop} عطاك دعوة. اختار اسمك ورمزك. | {shop} vous invite. Choisissez votre nom et votre code. |
| `staff.join.role` | دورك: {role} | Votre rôle : {role} |
| `staff.join.name` | اسمك | Votre nom |
| `staff.join.pin` | رمز الدخول (6 أرقام) | Code d'accès (6 chiffres) |
| `staff.join.pinConfirm` | أعد الرمز | Confirmez le code |
| `staff.join.cta` | انضم | Rejoindre |
| `staff.join.expired` | الدعوة انتهت. اطلب من المالك وحدة جديدة. | Invitation expirée. Demandez-en une nouvelle au propriétaire. |
| `staff.join.used` | هذي الدعوة تستعملت. | Cette invitation a déjà servi. |
| `staff.join.error` | ما قدرناش نضمّوك. عاود. | L'accès n'a pas abouti. Réessayez. |
| `staff.recover.title` | رجّع رمز المحل | Récupérer l'accès |
| `staff.recover.sub` | اكتب كود الاسترجاع ورمز جديد. | Entrez le code de récupération et un nouveau code. |
| `staff.recover.code` | كود الاسترجاع | Code de récupération |
| `staff.recover.pin` | الرمز الجديد | Nouveau code |
| `staff.recover.confirm` | أعد الرمز الجديد | Confirmez le nouveau code |
| `staff.recover.cta` | رجّع الدخول | Récupérer l'accès |
| `staff.recover.used` | هاد الكود تستعمل. لازم كود جديد من الدعم. | Ce code a déjà servi. Un nouveau code passe par le support. |
| `staff.recover.wrong` | الكود ماشي صحيح. محاولات باقية: {n} | Code incorrect. Essais restants : {n} |
| `staff.recover.rate` | جربتي بزاف. عاود بعد {minutes} دقيقة. | Trop d'essais. Réessayez dans {minutes} min. |
| `staff.recover.newCode` | كود استرجاع جديد | Nouveau code de récupération |
| `staff.recover.newCodePrint` | اطبع الكود الجديد وحطّو في مكان آمن. | Imprimez le nouveau code et rangez-le en lieu sûr. |
| `staff.recover.lost` | إلا ضاع الكود، تواصل مع الدعم. | Si le code est perdu, contactez le support. |

### 3.4 Team, roles, devices, own PIN

| Key | العربية | Français |
|---|---|---|
| `staff.team.title` | الفريق | Équipe |
| `staff.team.count` | عدد الأعضاء: {n} | Membres : {n} |
| `staff.team.invite` | اعمل دعوة | Inviter |
| `staff.team.you` | أنت | Vous |
| `staff.team.active` | نشط | Actif |
| `staff.team.inactive` | موقوف | Suspendu |
| `staff.team.lastActive` | آخر ظهور {time} | Dernière activité {time} |
| `staff.team.devices` | عدد الأجهزة: {n} | Appareils : {n} |
| `staff.team.changeRole` | بدّل الدور | Changer le rôle |
| `staff.team.resetPin` | بدّل الرمز | Changer le code |
| `staff.team.deactivate` | وقّف الحساب | Suspendre le compte |
| `staff.team.activate` | رجّع الحساب | Réactiver le compte |
| `staff.team.deactivateConfirm` | توقّف {name}؟ يتقفل من كل الأجهزة. | Suspendre {name} ? Tous ses appareils seront déconnectés. |
| `staff.team.deviceTitle` | الأجهزة | Appareils |
| `staff.team.deviceSub` | كل جهاز داخل بحساب هو أمان. حيّد اللي ما تستعملوش. | Chaque appareil connecté est une clé. Révoquez ceux que vous n'utilisez plus. |
| `staff.team.deviceLabel` | {device} | {device} |
| `staff.team.deviceRename` | بدّل الاسم | Renommer |
| `staff.team.deviceLastSeen` | آخر استعمال {time} | Dernière utilisation {time} |
| `staff.team.deviceThis` | هذا الجهاز | Cet appareil |
| `staff.team.deviceRevoke` | حيّد الجهاز | Révoquer l'appareil |
| `staff.team.deviceRevokeConfirm` | تحيّد «{device}»؟ يخرج من الحساب. | Révoquer « {device} » ? L'appareil sera déconnecté. |
| `staff.team.deviceRevokeAll` | حيّد كل الأجهزة | Révoquer tous les appareils |
| `staff.team.deviceEmpty` | ما كانش أجهزة. | Aucun appareil. |
| `staff.team.recoveryCode` | كود الاسترجاع | Code de récupération |
| `staff.team.recoveryCodePrint` | اطبع الكود | Imprimer le code |
| `staff.team.recoveryCodeHint` | يخدم مرة وحدة، ويقفل كل الأجهزة. | Valable une fois, déconnecte tous les appareils. |
| `staff.team.tempPin` | رمز مؤقت | Code temporaire |
| `staff.team.tempPinHint` | الموظف يبدّلو أول ما يدخل. | Le collègue le change à sa première connexion. |
| `staff.team.roleOwnerCaps` | كل شي: الإعدادات، الفريق، الحساب، الرسائل. | Tout : réglages, équipe, compte, messages. |
| `staff.team.roleManagerCaps` | اليوم، الزوار، الرسائل، المسح، التصدير. بلا إعدادات ولا فريق. | Accueil, clients, messages, scan, export. Sans réglages ni équipe. |
| `staff.team.roleCounterCaps` | المسح، الزوار، النتائج، واتساب بيدو. | Scan, clients, résultats, WhatsApp manuel. |
| `staff.team.onlyOwner` | بدّل الرموز والفريق غير المالك. | Seul le propriétaire gère les codes et l'équipe. |
| `staff.team.saved` | تسجّل. | Enregistré. |
| `staff.team.error` | ما تسجّلش. عاود. | Non enregistré. Réessayez. |
| `staff.team.empty` | ما كانش فريق. اعمل دعوة. | Aucun membre. Créez une invitation. |
| `staff.pin.title` | بدّل رمزك | Changez votre code |
| `staff.pin.current` | الرمز الحالي | Code actuel |
| `staff.pin.new` | الرمز الجديد | Nouveau code |
| `staff.pin.confirm` | أعد الرمز الجديد | Confirmez le nouveau code |
| `staff.pin.cta` | بدّل | Changer |
| `staff.pin.hint` | 6 أرقام. ما كانش استرجاع من التطبيق. | 6 chiffres. Aucune récupération dans l'app. |
| `staff.pin.saved` | تبدّل الرمز. | Code modifié. |
| `staff.pin.error` | ما تبدّلش. عاود. | Le code n'a pas changé. Réessayez. |
| `staff.pin.wrongCurrent` | الرمز الحالي ماشي صحيح. | Le code actuel est incorrect. |

## 4. Onboarding (pre-flight + six steps)

| Key | العربية | Français |
|---|---|---|
| `onboarding.preflight.title` | هذا الهاتف للمحل | Ce téléphone est pour la boutique |
| `onboarding.preflight.body` | ثبّت تطبيق المحل، وسلّمو غير بـ«قفل للعميل». | Installez l'app boutique et passez-le uniquement avec « Verrouiller devant le client ». |
| `onboarding.preflight.install` | ثبّت تطبيق المحل | Installer l'app boutique |
| `onboarding.preflight.boundary` | ما تخلطوش مع تطبيق الزبون. | Ne le confondez pas avec l'app client. |
| `onboarding.preflight.later` | من بعد | Plus tard |
| `onboarding.title` | البداية | Premiers pas |
| `onboarding.sub` | 6 خطوات، والمحل يخدم. | Six étapes et la boutique tourne. |
| `onboarding.progress` | {done}/{total} | {done}/{total} |
| `onboarding.skip` | دوز | Passer |
| `onboarding.step1.title` | اطبع البوستر | Imprimez l'affiche |
| `onboarding.step1.why` | البوستر هو مدخل الزبون. | L'affiche est l'entrée du client. |
| `onboarding.step1.cta` | اطبع البوستر | Imprimer l'affiche |
| `onboarding.step2.title` | جرّب بطاقة | Essayez une carte |
| `onboarding.step2.why` | نعملو بطاقة تجربة، تشوفها كيف يشوفها الزبون. | Une carte test, comme un client la voit. |
| `onboarding.step2.cta` | افتح بطاقة تجربة | Ouvrir une carte test |
| `onboarding.step3.title` | امسحها وسجّل نتيجة | Scannez et enregistrez un résultat |
| `onboarding.step3.why` | نتأكدو بلي المسح والنتيجة يخدمون. | Vérifiez le scan et le résultat. |
| `onboarding.step3.cta` | امسح البطاقة | Scanner la carte |
| `onboarding.step4.title` | جرّب واتساب | Essayez WhatsApp |
| `onboarding.step4.why` | تفتح واتساب وتأكد بلي الرسالة خرجت. | Ouvrez WhatsApp et confirmez l'envoi. |
| `onboarding.step4.cta` | افتح واتساب | Ouvrir WhatsApp |
| `onboarding.step5.title` | زيد صاحبك | Invitez un collègue |
| `onboarding.step5.why` | الفريق يخدم بلا ما يتشارك الرمز. | L'équipe travaille sans partager le code. |
| `onboarding.step5.cta` | اعمل دعوة | Inviter |
| `onboarding.step6.title` | اقفل للعميل | Verrouillez devant le client |
| `onboarding.step6.why` | تشوف كيف تقفل الشاشة قدام الزبون. | Voyez comment verrouiller devant le client. |
| `onboarding.step6.cta` | اقفل للعميل | Verrouiller devant le client |
| `onboarding.ready` | جاهز للخدمة. | Prêt à servir. |
| `onboarding.readyHint` | 3/3 من الخطوات الأساسية. | 3/3 étapes essentielles. |
| `onboarding.done` | 6/6. المحل يخدم. | 6/6. La boutique tourne. |
| `onboarding.card.title` | كمّل الإعداد | Terminez la configuration |
| `onboarding.card.hint` | {done} من {total} | {done} sur {total} |
| `onboarding.card.cta` | كمّل | Continuer |
| `onboarding.card.dismiss` | حيّد من الصفحة | Masquer |
| `onboarding.testBadge` | تجربة | Test |
| `onboarding.testHint` | بطاقة تجربة. ما تظهرش في الأرقام. | Carte test. Exclue des chiffres. |
| `onboarding.offline` | بلا شبكة. عاود كي ترجع الشبكة. | Hors ligne. Réessayez au retour du réseau. |
| `onboarding.error` | ما قدرناش نكمّلو. عاود. | L'étape n'a pas abouti. Réessayez. |
| `onboarding.resume` | نكمّلو من وين وقفت. | Nous reprenons où vous étiez. |

Steps 1–3 are the "ready" minimum; step 5 is skippable and step 6 does not depend on it. The Home banner is one row, dismissible, and never blocks the loop.

## 5. Home (existing `today.*`, changes + additions)

**(change)** replaces the v2 value; **(reuse)** is already approved.

| Key | العربية | Français |
|---|---|---|
| `today.title` | اليوم | Accueil |
| `today.date` | {weekday} {day} {month} | {weekday} {day} {month} |
| `today.nextLabel` | التالي | À faire maintenant |
| `today.next.card` | {name}: {reason} | {name} : {reason} |
| `today.next.aria` | {name}: {reason}. {verb} | {name} : {reason}. {verb} |
| `today.reason.promise` **(change)** | عندو موعد اليوم {time} | Rendez-vous aujourd'hui à {time} |
| `today.reason.expiring` **(reuse)** | هدية تنتهي بعد {hours} | Cadeau expire dans {hours} h |
| `today.reason.notContacted` **(reuse)** | ما تواصلناش معاه | Pas encore contacté |
| `today.reason.buyer` **(change)** | شرا قبل، تابعو | A déjà acheté, à suivre |
| `today.verb.whatsapp` | تواصل معاه واتساب | Lui écrire sur WhatsApp |
| `today.verb.record` | سجّل نتيجة | Enregistrer le résultat |
| `today.action.snooze` | التالي | Suivant |
| `today.action.snoozeAria` | حيّدو من القائمة ساعتين | Masquer 2 h |
| `today.counter.expiring` | تنتهي قريباً | Expire bientôt |
| `today.counter.contact` | خاصك تتواصل | À contacter |
| `today.counter.promises` | وعود اليوم | Rendez-vous du jour |
| `today.counter.aria` | {label}: {n} | {label} : {n} |
| `today.health.lastRun` | آخر تذكيرات ناجحة {time} | Derniers rappels réussis {time} |
| `today.health.pending` | معلّقة: {n} | En attente : {n} |
| `today.health.cloudOn` | واتساب تلقائي مفعّل | WhatsApp automatique activé |
| `today.health.cloudOff` | واتساب تلقائي ماشي مفعّل | WhatsApp automatique désactivé |
| `today.health.link` | شوف الصحة | Voir l'état |
| `today.arrived` **(reuse)** | وصلو اليوم | Venus aujourd'hui |
| `today.latest` **(reuse)** | آخر النتائج | Derniers résultats |
| `today.empty` | ما كانش زوار اليوم. | Aucun client aujourd'hui. |
| `today.emptyScan` | امسح بطاقة | Scanner une carte |
| `today.emptyPoster` | شوف البوستر | Voir l'affiche |
| `today.emptyPeople` | شوف الزوار | Voir les clients |
| `today.allDone` | كلش متابع. | Tout est suivi. |
| `today.allDoneHint` | ما بقى حتى واحد ينتظر. | Plus personne à suivre. |
| `today.snoozed` | درنا التالي. رجع بعد ساعتين. | Suite affichée. Retour dans 2 h. |
| `today.rate` **(reuse)** | آخر 30 زائر مكملين: {returned} رجعو ({rate}%) | 30 derniers clients (48 h) : {returned} retours ({rate} %) |
| `today.collecting` **(reuse)** | نجمعو. باقي {remaining} زائر | En collecte. Encore {remaining} clients |
| `today.rateCompanion` **(reuse)** | منهم {giftUsed} خذاو الهدية. {returnedToday} رجعو اليوم. | Dont {giftUsed} cadeaux utilisés. {returnedToday} retours aujourd'hui. |
| `today.offline` **(reuse)** | بلا شبكة. آخر نسخة {time}. | Hors ligne. Dernière version {time}. |
| `today.print` **(reuse)** | اطبع البوستر | Imprimer l'affiche |

Build the next-action line from `today.next.card` + the verb in the button; the accessible name uses `today.next.aria`. Counters are links; the `{label}: {n}` separator is punctuation, not copy. `today.strip.*` and `today.emptyPrimary/emptySecondary/action.*` retire with this section.

## 6. People, filters, saved segments, bulk, person sheet, scan

### 6.1 People list (reuse `visitors.*`, add chips and states)

| Key | العربية | Français |
|---|---|---|
| `visitors.title` **(reuse)** | الزوار | Clients |
| `visitors.search` **(reuse)** | بحث | Rechercher |
| `visitors.searchPlaceholder` **(reuse)** | الاسم أو الهاتف | Nom ou téléphone |
| `visitors.clear` **(reuse)** | امسح | Effacer |
| `visitors.empty` **(reuse)** | ما لقيناش زوار. | Aucun client trouvé. |
| `visitors.count` **(reuse, `formatVisitors`)** | {n} زائر | {n} clients |
| `visitors.loadMore` **(reuse)** | زيد | Afficher plus |
| `visitors.export` **(reuse)** | حمّل الزوار CSV | Télécharger les clients (CSV) |
| `people.chip.all` | الكل | Tous |
| `people.chip.contact` | خاصك تتواصل | À contacter |
| `people.chip.expiring` | باقي أقل من 12 ساعة | Moins de 12 h |
| `people.chip.bought` | شراو | Ont acheté |
| `people.chip.returned` | رجعو | Revenus |
| `people.chip.consent` | وافقو واتساب | Accord WhatsApp |
| `people.chip.addFilter` | + فلتر | + Filtre |
| `people.filteredEmpty` | ما لقيناش بهذا الفلتر. | Rien avec ce filtre. |
| `people.filteredEmptyCta` | امسح الفلتر | Effacer le filtre |
| `people.rowsSelected` | عدد المحددين: {n} | Sélection : {n} |
| `people.selectHint` | اضغط مطوّل باش تختار. | Appui long pour sélectionner. |
| `people.testBadge` | تجربة | Test |
| `people.deleted` | محيّد | Supprimé |
| `people.loadError` | ما قدرناش نحمّلو. عاود. | Chargement impossible. Réessayez. |
| `people.loading` | جاري التحميل… | Chargement… |

Search folds Arabic and matches the last 9 phone digits; the count uses `formatVisitors`; deleted and test rows never appear unless the dev/test flag is on.

### 6.2 Filter sheet (sentence builders, no field/operator jargon)

| Key | العربية | Français |
|---|---|---|
| `filters.title` | فلتر | Filtre |
| `filters.apply` | طبّق | Appliquer |
| `filters.applyCount` | طبّق ({n}) | Appliquer ({n}) |
| `filters.clearAll` | امسح الكل | Tout effacer |
| `filters.remove` | حيّد الفلتر | Retirer le filtre |
| `filters.matchAll` | كل الشروط | Toutes les conditions |
| `filters.matchAny` | أي شرط | Au moins une condition |
| `filters.maxRules` | 10 شروط كحد أقصى | 10 conditions maximum |
| `filters.addRule` | زيد شرط | Ajouter une condition |
| `filters.field.gift` | الهدية | Le cadeau |
| `filters.gift.remaining` | باقي | Restant |
| `filters.gift.expiring` | يخلص قريب | Bientôt fini |
| `filters.gift.expired` | انتهت | Terminé |
| `filters.gift.used` | استعملت | Utilisé |
| `filters.gift.none` | بلا هدية | Sans cadeau |
| `filters.field.outcome` | النتيجة | Résultat |
| `filters.outcome.returned` | رجع | Revenu |
| `filters.outcome.bought` | شرا | A acheté |
| `filters.outcome.lost` | ما رجعش | Pas revenu |
| `filters.outcome.none` | بلا نتيجة | Sans résultat |
| `filters.field.consent` | الموافقة | Accord |
| `filters.consent.transactional` | تذكير واتساب | Rappel WhatsApp |
| `filters.consent.marketing` | رسائل الخبار | Nouveautés |
| `filters.consent.none` | بلا موافقة | Sans accord |
| `filters.field.lastContact` | آخر تواصل | Dernier contact |
| `filters.lastContact.never` | ما تواصلناش | Jamais contacté |
| `filters.lastContact.lessThan` | أقل من {hours} | Moins de {hours} |
| `filters.lastContact.moreThan` | أكثر من {days} | Plus de {days} |
| `filters.field.promise` | الوعد | Rendez-vous |
| `filters.promise.today` | اليوم | Aujourd'hui |
| `filters.promise.upcoming` | جاي | À venir |
| `filters.promise.none` | بلا وعد | Sans rendez-vous |
| `filters.field.stage` | الزبون | Client |
| `filters.stage.visitor` | زائر | Visiteur |
| `filters.stage.buyer` | شارى | Acheteur |
| `filters.field.installed` | ثبّت التطبيق | App installée |
| `filters.value.yes` | إيه | Oui |
| `filters.value.no` | لا | Non |
| `filters.field.locale` | اللغة | Langue |
| `filters.locale.arabic` | العربية | Arabe |
| `filters.locale.french` | الفرنسية | Français |
| `filters.field.tags` | الوسوم | Étiquettes |
| `filters.field.visitDate` | تاريخ الزيارة | Date de visite |
| `filters.visitDate.within` | في آخر {days} | Dans les {days} |
| `filters.visitDate.before` | قبل {date} | Avant {date} |
| `filters.field.source` | المصدر | Source |
| `filters.field.created` | تاريخ التسجيل | Date d'inscription |
| `filters.created.within` | في آخر {days} | Dans les {days} |
| `filters.created.before` | قبل {date} | Avant {date} |
| `filters.field.campaign` | الرسالة | Envoi |
| `filters.campaign.received` | وصلاتو | Reçue |
| `filters.campaign.notReceived` | ما وصلاتوش | Non reçue |
| `filters.value.remove` | حيّد | Retirer |
| `filters.value.any` | الكل | Tous |
| `filters.empty` | ما لقيناش. بدّل الفلتر. | Rien trouvé. Modifiez le filtre. |

One AND/OR toggle at the top group only in v1; no nested groups, no raw operators. Apply shows the exact count before it commits (the count comes from the server, not from the UI).

### 6.3 Saved segments

| Key | العربية | Français |
|---|---|---|
| `segments.title` | الشرائح | Segments |
| `segments.seeded.expiring12` | باقي أقل من 12 ساعة | Moins de 12 h restantes |
| `segments.seeded.notContacted24` | ما تواصلناش 24 ساعة | Pas contactés depuis 24 h |
| `segments.seeded.returnedNotBought` | رجعو وما شراوش | Revenus sans achat |
| `segments.seeded.consentedWhatsapp` | وافقو واتساب | Accord WhatsApp |
| `segments.seeded.bought` | اشتراو | Ont acheté |
| `segments.seeded.new` | جدد | Nouveaux |
| `segments.save` | احفظ الشريحة | Enregistrer le segment |
| `segments.saveName` | اسم الشريحة | Nom du segment |
| `segments.saved` | تحفظت. | Enregistré. |
| `segments.personal` | شرائحي | Mes segments |
| `segments.shared` | مشتركة | Partagés |
| `segments.share` | خلّيها مشتركة | Partager avec l'équipe |
| `segments.rename` | بدّل الاسم | Renommer |
| `segments.delete` | حيّد الشريحة | Supprimer le segment |
| `segments.deleteConfirm` | تحيّد «{name}»؟ | Supprimer « {name} » ? |
| `segments.seededLocked` | شريحة أساسية، ما تتحيّدش. | Segment de base, non supprimable. |
| `segments.max` | وصلت 20 شريحة. حيّد وحدة. | 20 segments maximum. Supprimez-en un. |
| `segments.empty` | ما عندكش شرائح محفوظة. | Aucun segment enregistré. |
| `segments.error` | ما تحفظتش. عاود. | Non enregistré. Réessayez. |
| `segments.shareOwnerOnly` | المشاركة غير للمالك. | Le partage est réservé au propriétaire. |

The six seeded segments are seeded rows: no one deletes them, everyone sees them, counts are live, and the same segment can feed bulk actions or a message audience.

### 6.4 Bulk bar, tags, person sheet

| Key | العربية | Français |
|---|---|---|
| `bulk.selected` | عدد المحددين: {n} | Sélection : {n} |
| `bulk.selectAll` | حدد الكل في هاد الفلتر | Tout sélectionner dans ce filtre |
| `bulk.selectAllWarn` | عدد الزوار: {n}. متأكد؟ | Clients : {n}. Confirmer ? |
| `bulk.message` | رسالة | Message |
| `bulk.tag` | وسم | Étiquette |
| `bulk.export` | تصدير | Exporter |
| `bulk.delete` | حيّد | Supprimer |
| `bulk.clearSelection` | حيّد التحديد | Effacer la sélection |
| `bulk.empty` | ما كانش محددين. | Aucune sélection. |
| `bulk.deleteTitle` | تحيّد الزوار المحددين؟ | Supprimer les clients sélectionnés ? |
| `bulk.deleteHint` | عندك 30 ثانية للتراجع. | 30 secondes pour annuler. |
| `bulk.deleteConfirm` | اكتب {n} باش تأكد | Saisissez {n} pour confirmer |
| `bulk.exportTitle` | تصدير الزوار المحددين | Exporter les clients sélectionnés |
| `bulk.exportHint` | ملف CSV. بلا معلومات سرية. | Fichier CSV. Sans données sensibles. |
| `bulk.tagTitle` | وسم الزوار المحددين | Étiqueter les clients sélectionnés |
| `bulk.tagPick` | اختار وسم | Choisir une étiquette |
| `bulk.tagAdd` | زيد الوسم | Ajouter l'étiquette |
| `bulk.tagRemove` | حيّد الوسم | Retirer l'étiquette |
| `bulk.undo` | تراجع | Annuler |
| `bulk.undoHint` | 30 ثانية. | 30 secondes. |
| `bulk.denied` | الحملات والتصدير ماشي للكاشير. | Campagnes et export réservés au responsable et au propriétaire. |
| `bulk.error` | ما تسجّلش. عاود. | Non enregistré. Réessayez. |
| `tags.title` | الوسوم | Étiquettes |
| `tags.add` | زيد وسم | Ajouter une étiquette |
| `tags.placeholder` | اسم الوسم | Nom de l'étiquette |
| `tags.empty` | ما كانش وسوم. | Aucune étiquette. |
| `tags.remove` | حيّد | Retirer |
| `tags.duplicate` | هذا الوسم موجود. | Cette étiquette existe déjà. |
| `tags.tooLong` | 40 حرف كحد أقصى. | 40 caractères maximum. |
| `tags.error` | ما تسجّلش. عاود. | Non enregistré. Réessayez. |
| `person.title` **(reuse)** | الملف | Fiche |
| `person.lastOutcome` **(reuse)** | آخر نتيجة | Dernier résultat |
| `person.noOutcome` | بلا نتيجة | Aucun résultat |
| `person.lastContact` **(reuse)** | آخر تواصل | Dernier contact |
| `person.neverContacted` **(reuse)** | ما تواصلناش. | Jamais contacté. |
| `person.passLink` **(reuse)** | افتح البطاقة | Ouvrir la carte |
| `person.whatsapp` | واتساب | WhatsApp |
| `person.recordOutcome` | سجّل نتيجة | Enregistrer le résultat |
| `person.addNote` | زيد ملاحظة | Ajouter une note |
| `person.editTags` | بدّل الوسوم | Modifier les étiquettes |
| `person.notePlaceholder` | ملاحظة قصيرة، بلا معلومات حساسة. | Note courte, sans données sensibles. |
| `person.noteSaved` | تسجّلت. | Enregistré. |
| `person.noteError` | ما تسجّلتش. عاود. | Non enregistré. Réessayez. |
| `person.delete` **(reuse)** | حيّد الزائر | Supprimer le client |
| `person.deleteConfirm` | تحيّد «{name}»؟ عندك 30 ثانية للتراجع. | Supprimer « {name} » ? 30 s pour annuler. |
| `person.deleted` | تحيّد. | Supprimé. |
| `person.history` | السجل | Historique |
| `person.historyEmpty` | ما كانش سجل. | Aucun historique. |
| `person.consentTransactional` | يرضى تذكير واتساب | Accepte le rappel WhatsApp |
| `person.consentMarketing` | يرضى رسائل الخبار | Accepte les nouveautés |
| `person.consentNone` | بلا موافقة | Sans accord |
| `person.consentSince` | من {date} | Depuis {date} |
| `person.testBadge` | تجربة | Test |
| `person.error` | ما لقيناش هاد الزائر. | Client introuvable. |
| `person.deletedElsewhere` | هاد الزائر تحيّد. | Ce client a été supprimé. |
| `sheet.giftRemaining` **(reuse)** | باقي {hours} | Encore {hours} |
| `sheet.giftExpired` **(reuse)** | انتهت | Terminée |
| `sheet.giftUsed` **(reuse)** | استعملت | Utilisée |
| `sheet.promise` **(reuse)** | الوعد | Le rendez-vous |
| `sheet.close` **(reuse)** | سدّ | Fermer |

Bulk `message` never sends: it creates a message audience and opens the Messages composer. Delete is a soft delete with a 30 s undo; the typed count is required. Counter sees no bulk bar at all.

### 6.5 Scan additions (existing `scan.*` reused)

| Key | العربية | Français |
|---|---|---|
| `scan.addVisitor` | زيد زائر | Ajouter un client |
| `scan.primerTitle` | للقراءة، نحتاجو الكاميرا | La caméra est nécessaire pour lire |
| `scan.primerBody` | ما نسجّلو حتى صورة. الكاميرا غير للقراءة. | Aucune photo n'est enregistrée. La caméra sert uniquement à lire. |
| `scan.primerAllow` | سمح | Autoriser |
| `scan.primerLater` | ماشي درك | Pas maintenant |
| `scan.denied` | ما قدرناش نفتحو الكاميرا | Caméra inaccessible |
| `scan.deniedHint` | سمح بيها من الإعدادات، ولا ابحث بالرقم. | Autorisez-la dans les réglages, ou cherchez par numéro. |
| `scan.duplicateAt` | هذي البطاقة تسجلت درك عند {staff} | Carte déjà scannée par {staff} |
| `scan.notFoundHint` | تقدر تزيدو زائر ولا تعاود. | Ajoutez-le ou réessayez. |
| `scan.retry` | عاود | Réessayer |
| `scan.outcomePrompt` | واش صار؟ | Que s'est-il passé ? |
| `scan.saved` | تسجّل. | Enregistré. |
| `scan.offline` | بلا شبكة. ما نسجّلوش. | Hors ligne. Rien n'a été enregistré. |

Existing `scan.aim/permission/openSettings/notFound/invalid/duplicate/error/search*` remain unchanged.

## 7. Messages: playbooks, composer, audience, templates, scheduling, review, statuses

### 7.1 Messages home and plan cards

| Key | العربية | Français |
|---|---|---|
| `messages.title` | الرسائل | Messages |
| `messages.home.status` | في المتابعة: {pending}، مبرمجة: {scheduled} | En relance : {pending}, programmées : {scheduled} |
| `messages.home.next` | الخطوة الجاية | Prochaine étape |
| `messages.home.pendingManual` | كمّل المتابعة | Continuer la relance |
| `messages.home.continueDraft` | كمّل التحضير | Continuer la préparation |
| `messages.home.viewScheduled` | شوف المجدول | Voir les programmées |
| `messages.home.start` | ابدا رسالة | Nouvel envoi |
| `messages.home.queue` | رسائل تنتظر: {n} | Messages en attente : {n} |
| `messages.home.killOn` | الرسائل موقوفة | Envois arrêtés |
| `messages.home.killOff` | الإرسال يخدم | Envoi actif |
| `messages.home.templates` | القوالب | Modèles |
| `messages.home.history` | السجل | Historique |
| `messages.home.empty` | ما كانش رسائل. | Aucun message. |
| `messages.home.emptyHint` | ابدا من خطة. | Commencez par un plan. |
| `messages.home.offline` | بلا شبكة. ما تبعثش درك. | Hors ligne. Envoi désactivé. |
| `messages.plan.reminder` **(D3)** | تذكير نهاية الهدية | Rappel fin de cadeau |
| `messages.plan.reminderHint` **(D3)** | التذكير موجود. واتساب في المتابعة. | Rappel en place. WhatsApp dans les relances. |
| `messages.plan.followup` **(D3)** | متابعة بعد الزيارة | Suivi après visite |
| `messages.plan.winback` **(D3)** | رجوع اللي ما رجعش | Visiteurs sans retour |
| `messages.plan.news` **(D3)** | خبر جديد | Nouveauté |
| `messages.plan.followupHint` | رسالة وحدة بعد ما يستعمل الهدية. | Un message après l'utilisation du cadeau. |
| `messages.plan.winbackHint` | محاولة وحدة بعد نهاية الهدية. | Une tentative après la fin du cadeau. |
| `messages.plan.newsHint` | غير للناس اللي وافقو على الخبار. | Seulement avec accord nouveautés. |
| `messages.plan.state.ready` | واجدة | Prêt |
| `messages.plan.state.needsSetup` | خاصها إعداد | À configurer |
| `messages.plan.state.paused` | موقوفة | En pause |
| `messages.plan.state.noConsent` | بلا رضا | Sans accord |
| `messages.plan.state.engine` | من المحرك | Géré par le moteur |
| `messages.plan.nextRun` | الجاي: {time} | Prochain : {time} |
| `messages.plan.lastResult` | آخر مرة: {result} | Dernier envoi : {result} |
| `messages.plan.open` | افتح | Ouvrir |
| `messages.plan.enable` | شغّل | Activer |
| `messages.plan.pause` | وقّف | Mettre en pause |
| `messages.plan.test` | جرّب | Tester |
| `messages.plan.why` | شوف علاش | Voir pourquoi |
| `messages.plan.readOnly` | هاذي من المحرك. ما تتبدّلش من هنا. | Géré par le moteur. Non modifiable ici. |

The reminder and promise plans stay engine-owned and read-only here; their strings are the existing push/WhatsApp templates in §8 of the v2 deck.

### 7.2 Playbook message defaults (editable in the composer)

| Key | العربية | Français |
|---|---|---|
| `playbook.followup.default` | سلام {name}، شكراً على زيارتك. دليل العناية معاك، وأي سؤال على المرتبة راسلنا. | Bonjour {name}, merci pour votre visite. Le guide d'entretien est à vous, écrivez-nous pour toute question sur le matelas. |
| `playbook.winback.default` | سلام {name}، فاتت مدة الهدية. إلا كنت مزال تفكر، تقدر تحجز هدية جديدة 48 ساعة كي تجي. | Bonjour {name}, la réservation du cadeau est terminée. Si vous hésitez encore, vous pouvez réserver un nouveau cadeau 48 h en boutique. |
| `playbook.news.default` | سلام {name}، عندنا جديد في {shop}. نستناك تشوفو في المحل. | Bonjour {name}, du nouveau chez {shop}. Nous vous attendons en boutique. |
| `playbook.default.hint` | تقدر تبدّل النص. «توقف» تتزاد وحدها. | Vous pouvez modifier le texte. « STOP » est ajouté automatiquement. |
| `playbook.default.variables` | الكلمات اللي تتبدّل: {name}، {shop}، {gift}، {time} | Variables : {name}, {shop}, {gift}, {time} |

The reminder playbook default stays the approved v2 WhatsApp bodies (`whatsapp.expiryToday` / `expiryTomorrow`); no second copy set. Each editable default is ≤320 and carries the STOP line once.

### 7.3 Composer: audience, message, channel, timing

| Key | العربية | Français |
|---|---|---|
| `messages.step.audience` | الجمهور | Audience |
| `messages.step.message` | الرسالة | Message |
| `messages.step.channel` | القناة | Canal |
| `messages.step.timing` | الوقت | Envoi |
| `messages.step.of` | {current} من {total} | {current} sur {total} |
| `messages.audience.title` | شكون يوصّلو؟ | Qui joindre ? |
| `messages.audience.selected` | عدد المحددين: {n} | Sélection : {n} |
| `messages.audience.sendable` **(D3, wording count-safe)** | عدد اللي يوصلو: {n} | Joignables : {n} |
| `messages.audience.excluded` **(D3, wording count-safe)** | عدد المحيّدين: {n} | Exclus : {n} |
| `messages.audience.languageSplit` | عربي {ar}، فرنسي {fr} | Arabe {ar}, français {fr} |
| `messages.audience.recomputing` | جاري الحساب | Calcul en cours |
| `messages.audience.change` | بدّل | Modifier |
| `messages.audience.exclusionTitle` | علاش محيّدين | Pourquoi exclus |
| `messages.audience.zero` | ما كانش حتى واحد يوصّل. وسّع الجمهور. | Personne à joindre. Élargissez l'audience. |
| `messages.audience.zeroCta` | بدّل الجمهور | Modifier l'audience |
| `messages.exclusion.deleted` | محيّدين | Supprimés |
| `messages.exclusion.test` | تجربة | Test |
| `messages.exclusion.noConsent` **(D3)** | بلا رضا الخبار | Sans accord nouveautés |
| `messages.exclusion.optedOut` **(D3)** | قالو توقف | Ont dit stop |
| `messages.exclusion.frequency` **(D3)** | تعيّط ليهم مؤخراً | Contactés récemment |
| `messages.exclusion.loop` **(D3)** | عندهم تذكير جاري | Rappel en cours |
| `messages.exclusion.invalidPhone` | رقم ماشي صحيح | Numéro invalide |
| `messages.exclusion.alreadyTargeted` | في رسالة أخرى | Dans un autre envoi |
| `messages.exclusion.noChannel` | ما عندهمش قناة | Aucun canal |
| `messages.exclusion.why` | عدد المحيّدين: {n}، {reason} | Exclus : {n}, {reason} |
| `messages.audience.exclusionHint` | ما تتشافش الأعداد مخبّية. كل واحد عندو سبب. | Les nombres ne sont jamais cachés. Chacun a sa raison. |
| `messages.message.title` | وش تقول؟ | Que dire ? |
| `messages.message.template` | القالب | Modèle |
| `messages.message.editManual` | حرّر الرسالة | Modifier le message |
| `messages.message.arabic` | بالعربية | En arabe |
| `messages.message.french` | بالفرنسية | En français |
| `messages.message.preview` | كيفاش يشوفها الزبون | Comme le client la voit |
| `messages.message.variables` | الكلمات اللي تتبدّل | Variables |
| `messages.message.insert.name` | اسم | Nom |
| `messages.message.insert.shop` | المحل | Boutique |
| `messages.message.insert.gift` | الهدية | Cadeau |
| `messages.message.insert.time` | الوقت | Heure |
| `messages.message.insert.link` | الرابط | Lien |
| `messages.message.unresolved` | باقي كلمة ما تعمّراتش. | Une variable n'est pas remplie. |
| `messages.message.tooLongWhatsapp` | طويلة على واتساب (320 حرف). | Trop longue pour WhatsApp (320). |
| `messages.message.tooLongPushTitle` | العنوان فوق 45 حرف. | Titre au-delà de 45 caractères. |
| `messages.message.tooLongPushBody` | النص فوق 120 حرف. | Texte au-delà de 120 caractères. |
| `messages.message.stopLine` | «توقف» تتزاد وحدها. | La ligne « STOP » est ajoutée automatiquement. |
| `messages.message.stopLineText` | إلا ما حبيتش، اكتب «توقف». | Pour arrêter, répondez « STOP ». |
| `messages.message.missingFrench` | ماشي مترجمة للفرنسية. | Pas de version française. |
| `messages.message.excludeFrench` | استني هذي اللغة | Exclure cette langue |
| `messages.message.templateLocked` | القالب المقبول ما يتبدّلش. التعديل يولّد نسخة جديدة. | Un modèle approuvé ne se modifie pas. Toute édition crée un brouillon. |
| `messages.channel.title` | كيفاش نوصلو؟ | Comment joindre ? |
| `messages.channel.push` | إشعار | Notification |
| `messages.channel.pushHint` | غير على الأجهزة اللي ثبّتو وسمحو. | Seulement les appareils installés et autorisés. |
| `messages.channel.pushCount` | أجهزة: {n} | Appareils : {n} |
| `messages.channel.manual` | يدوي حتى 20 | Manuel jusqu'à 20 |
| `messages.channel.manualHint` **(D3)** | يدوي، واحد واحد. تبعث ونتا تأكد. | Manuel, un par un. Vous envoyez et confirmez. |
| `messages.channel.manualCount` | يوصلو: {n} | Joignables : {n} |
| `messages.channel.cloud` | واتساب رسمي | WhatsApp officiel |
| `messages.channel.cloudHint` | قوالب مقبولة ورضا الخبار. | Modèles approuvés et accord nouveautés. |
| `messages.channel.cloudCount` | يوصلو: {n} | Joignables : {n} |
| `messages.channel.unavailable` | ماشي متاح | Indisponible |
| `messages.manual.tooMany` **(D3)** | فوق 20، لازم واتساب رسمي. | Au-delà de 20, WhatsApp officiel est requis. |
| `messages.gate.title` | شروط واتساب الرسمي | Conditions WhatsApp officiel |
| `messages.gate.provider` | واتساب الرسمي ماشي مربوط | WhatsApp officiel non connecté |
| `messages.gate.template` **(D3)** | القالب ماشي مقبول | Modèle non approuvé |
| `messages.gate.consent` | ناقص رضا الخبار | Accord nouveautés manquant |
| `messages.gate.spend` | السقف الشهري ماشي محدد | Plafond mensuel non défini |
| `messages.gate.kill` | الرسائل موقوفة | Envois arrêtés |
| `messages.gate.managerOnly` | خاص المالك | Réservé au propriétaire |
| `messages.gate.fix.provider` | شوف الإعدادات | Voir les réglages |
| `messages.gate.fix.template` | شوف القوالب | Voir les modèles |
| `messages.gate.fix.consent` | وسّع الجمهور ولا احصل رضا | Élargir ou obtenir l'accord |
| `messages.gate.fix.spend` | حدّد السقف | Définir le plafond |
| `messages.cloudOff` | الواتساب التلقائي ماشي مفعّل. | WhatsApp automatique désactivé. |
| `messages.cloudOffHint` | شوف الشرط في الإعدادات. | Voir les conditions dans les réglages. |
| `messages.timing.title` | وقتاش نبعثو؟ | Quand envoyer ? |
| `messages.timing.now` | ابعث درك | Envoyer maintenant |
| `messages.timing.schedule` | برمج | Programmer |
| `messages.timing.window` | من 09:00 حتى 19:00 | De 9 h à 19 h |
| `messages.timing.quiet` | ساعات الهدوء من 21:00 حتى 09:00 | Heures calmes de 21 h à 9 h |
| `messages.timing.snap` | برا الوقت، نعاودو نبرمجوه لـ 09:00. | Hors des heures d'envoi, l'envoi est décalé à 9 h. |
| `messages.timing.frequency` | رسالة خبار وحدة لكل زبون كل 14 يوم. | Un message nouveautés par client tous les 14 jours. |
| `messages.timing.eta` | التقدير {time} | Estimation {time} |
| `messages.timing.pick` | اختار الوقت | Choisir l'heure |
| `messages.timing.past` | الوقت فات. اختار وقت جاي. | Heure passée. Choisissez une heure à venir. |

The composer has four sections and one sticky primary; a draft autosaves. Placeholders are inserted as chips, so raw `{}` never reaches a message. Cloud bodies are picked from approved templates and are not edited inline.

### 7.4 Review, test-to-self, hold and result states

| Key | العربية | Français |
|---|---|---|
| `messages.review.title` | راجع قبل ما تبعث | Vérifiez avant d'envoyer |
| `messages.review.audience` | الجمهور: {n} | Audience : {n} |
| `messages.review.exclusions` | عدد المحيّدين: {n} | Exclus : {n} |
| `messages.review.diff` | عدد اللي بدّلو: {n} | Changements : {n} |
| `messages.review.newOptOuts` | عدد اللي قالو توقف: {n} | Ont dit stop : {n} |
| `messages.review.consentBasis` | رضا الخبار من {source} في {date} | Accord nouveautés via {source} le {date} |
| `messages.review.template` | القالب: {name} ({locale}) | Modèle : {name} ({locale}) |
| `messages.review.templateMissing` | ناقص قالب مقبول لـ {locale} | Modèle approuvé manquant pour {locale} |
| `messages.review.test` | تجربة على رقمك: {status} | Test sur votre numéro : {status} |
| `messages.review.testRequired` | لازم تجربة على رقمك قبل أول إرسال. | Testez sur votre numéro avant le premier envoi. |
| `messages.review.cost` **(D3)** | التقدير {amount} دج | Estimation {amount} DA |
| `messages.review.costUnknown` **(D3)** | السومة ماشي معروفة | Coût non connu |
| `messages.review.costHint` | تقدير من سعر الرسالة اللي دخلتو. | Estimation d'après votre prix par message. |
| `messages.review.schedule` | ينطلق {time} | Départ {time} |
| `messages.review.sender` | يبعث: {name} | Envoyé par : {name} |
| `messages.review.holdHint` | شدّ 2 ثواني باش تأكد. | Maintenez 2 s pour confirmer. |
| `messages.review.blocked` | ما تقدرش تبعث: {reason} | Envoi bloqué : {reason} |
| `messages.review.back` | رجوع للتعديل | Retour à l'édition |
| `messages.review.error` | ما قدرناش نحسبو. عاود. | Impossible de recalculer. Réessayez. |
| `messages.test.title` **(D3)** | جرّب على رقمك | Testez sur votre numéro |
| `messages.test.hint` | نبعثوها لرقم المحل. ما تتحسبش مع الزبائن. | Envoyée au numéro de la boutique. Non comptée dans les clients. |
| `messages.test.cta` | جرّب على {phone} | Tester au {phone} |
| `messages.test.required` | التجربة إلزامية قبل أول إرسال رسمي. | Test obligatoire avant le premier envoi officiel. |
| `messages.test.pending` | جاري الإرسال… | Envoi… |
| `messages.test.done` | وصلات التجربة. | Test envoyé. |
| `messages.test.failed` | التجربة ما نجحتش: {reason} | Test échoué : {reason} |
| `messages.test.again` | عاود التجربة | Refaire le test |
| `messages.hold.cta` **(D3)** | شدّ 2 ثواني | Maintenez 2 s |
| `messages.hold.label` **(D3)** | باش تبعث لـ {n} | Pour envoyer à {n} |
| `messages.hold.hint` | ما تبعثش حتى تحلّ. | Rien n'est envoyé avant la fin. |
| `messages.hold.released` | تحلّيت. ما تبعثش شي. | Relâché. Rien n'a été envoyé. |
| `messages.send.created` | تسجّلت. في الدور. | Enregistré. En file. |
| `messages.send.scheduled` | مبرمجة لـ {time}. | Programmé pour {time}. |
| `messages.send.error` | ما تسجّلتش. عاود. | Non enregistré. Réessayez. |
| `messages.send.confirmCount` | تأكد من الإرسال؟ ({n}) | Confirmer l'envoi ? ({n}) |
| `messages.live.title` | الحالة | État |
| `messages.state.draft` | مسودة | Brouillon |
| `messages.state.scheduled` | مجدولة | Programmé |
| `messages.state.sending` | جارية | En cours |
| `messages.state.paused` | موقوفة | En pause |
| `messages.state.completed` | مكمّلة | Terminé |
| `messages.state.cancelled` | ملغاة | Annulé |
| `messages.state.failed` | فشلت | Échoué |
| `messages.live.progress` | {done}/{total} | {done}/{total} |
| `messages.live.eta` | التقدير {time} | Estimation {time} |
| `messages.live.counters` | في الدور: {queued} · مقبول: {accepted} · توصّل: {delivered} · فشل: {failed} · متخطى: {skipped} | En file : {queued} · acceptés : {accepted} · livrés : {delivered} · échecs : {failed} · ignorés : {skipped} |
| `messages.status.queued` **(D3)** | في الدور | En file |
| `messages.status.accepted` **(D3)** | مقبول | Accepté |
| `messages.status.delivered` **(D3)** | توصّل | Livré |
| `messages.status.failed` **(D3)** | فشل | Échec |
| `messages.status.skipped` **(D3)** | متخطى | Ignoré |
| `messages.status.unconfirmed` **(D3)** | ما عندناش تأكيد | Sans confirmation |
| `messages.status.sending` | جارية | Envoi en cours |
| `messages.status.manualConfirmed` | بعثت | Envoyé par vous |
| `messages.status.pushSent` | تبعث | Remis au service |
| `messages.status.pushHint` | الإشعار يبان كي يفتح الجهاز. ما عندناش تأكيد. | La notification s'affiche à l'ouverture de l'appareil. Sans confirmation. |
| `messages.live.recipients` | المستلمين | Destinataires |
| `messages.live.empty` | ما كانش مستلمين. | Aucun destinataire. |
| `messages.live.error` | ما قدرناش نقراو الحالة. عاود. | Impossible de lire l'état. Réessayez. |
| `messages.live.offline` | بلا شبكة. آخر حالة محفوظة. | Hors ligne. Dernier état enregistré. |
| `messages.stalled` | ما وصلناش تحديث من 15 دقيقة. | Aucune mise à jour depuis 15 min. |
| `messages.stalledHint` | شوف الصحة ولا عاود من بعد. | Voir l'état ou réessayer plus tard. |
| `messages.action.pause` **(D3)** | وقّف | Pause |
| `messages.action.resume` **(D3)** | كمّل | Reprendre |
| `messages.action.cancel` **(D3)** | ألغي الباقي | Annuler le reste |
| `messages.cancel.hint` **(D3)** | اللي تبعث يبقى. الباقي يتوقّف. | Les envois restent. Le reste s'arrête. |
| `messages.cancel.confirm` | تلغي الباقي؟ | Annuler le reste ? |
| `messages.action.retryFailed` **(D3)** | عاود الفاشلين ({n}) | Réessayer les échecs ({n}) |
| `messages.action.retryHint` | ما نعاودوش اللي وصل. | Les envois confirmés ne sont jamais renvoyés. |
| `messages.action.pauseHint` | اللي في الطريق يكمل، والباقي يتوقّف. | Les envois en cours finissent, le reste s'arrête. |
| `messages.action.error` | ما تسجّلش. عاود. | Non enregistré. Réessayez. |
| `messages.result.title` | النتيجة | Résultat |
| `messages.result.total` | عدد المرسلين: {n} | Destinataires : {n} |
| `messages.result.accepted` | مقبول: {n} | Acceptés : {n} |
| `messages.result.delivered` | توصّل: {n} | Livrés : {n} |
| `messages.result.failed` | فشل: {n} | Échecs : {n} |
| `messages.result.skipped` | متخطى: {n} | Ignorés : {n} |
| `messages.result.optOuts` | عدد اللي توقفو: {n} | Désinscrits : {n} |
| `messages.result.optOutsHint` | في 7 أيام من الرسالة. | Dans les 7 jours suivant l'envoi. |
| `messages.result.cost` | التقدير {amount} دج | Estimation {amount} DA |
| `messages.result.attribution` **(D3, wording count-safe)** | من {n}، رجع {m}. ملاحظة. | Sur {n}, {m} retours. Observation. |
| `messages.result.attributionMore` | يظهر من 10 زبائن. | Affiché à partir de 10 clients. |
| `messages.result.deliveryNote` | «توصّل» غير من واتساب. «بعثت» يعني نتا أكدت. | « Livré » vient de WhatsApp. « Envoyé par vous » signifie votre confirmation. |
| `messages.result.empty` | ما زال ما بعثناش. | Pas encore d'envoi. |
| `messages.result.error` | ما قدرناش نعرضو النتيجة. | Impossible d'afficher le résultat. |

Push status is never called delivery: push shows «تبعث» / "Remis au service", and `messages.status.pushHint` states that display is unconfirmed. Only a webhook produces «توصّل».

### 7.5 Manual batch (≤20, one at a time)

| Key | العربية | Français |
|---|---|---|
| `messages.manual.title` | المتابعة اليدوية | Relance manuelle |
| `messages.manual.progress` | {current}/{total} | {current}/{total} |
| `messages.manual.open` | افتح واتساب | Ouvrir WhatsApp |
| `messages.manual.copy` | انسخ | Copier |
| `messages.manual.copied` | تنسخ. | Copié. |
| `messages.manual.confirmQuestion` | بعثت لـ {name}؟ | Envoyé à {name} ? |
| `messages.manual.confirmYes` | إيه | Oui |
| `messages.manual.confirmNo` | لا | Non |
| `messages.manual.confirmHint` | التأكيد غير على اللي بعثتو بيدك. | La confirmation ne concerne que votre envoi manuel. |
| `messages.manual.skip` | حيّد | Retirer |
| `messages.manual.skipReason` | علاش حيّدتو؟ | Pourquoi le retirer ? |
| `messages.manual.pause` | وقّف المتابعة | Mettre en pause |
| `messages.manual.resume` | كمّل من هنا | Reprendre ici |
| `messages.manual.blocked` | واتساب ما تحلّش. انسخ الرسالة. | WhatsApp ne s'ouvre pas. Copiez le message. |
| `messages.manual.done` | كملت. | Terminé. |
| `messages.manual.restart` | رجع من الأول | Reprendre au début |
| `messages.manual.position` | وصلت لـ {current} من {total} | Vous êtes à {current} sur {total} |
| `messages.manual.error` | ما تسجّلش. عاود. | Non enregistré. Réessayez. |
| `messages.manual.roleDenied` | المتابعة اليدوية للفريق كامل. | La relance manuelle est ouverte à toute l'équipe. |
| `messages.manual.offline` | بلا شبكة. المتابعة تتوقّف. | Hors ligne. Relance en pause. |

The runner persists the position server-side, suspends auto-lock only while a handoff is pending, and offers copy when WhatsApp is unavailable. It never switches to Cloud silently.

### 7.6 Kill switch, templates and automations

| Key | العربية | Français |
|---|---|---|
| `messages.kill.title` **(D3)** | وقّف كل الرسائل | Tout arrêter |
| `messages.kill.on` **(D3)** | الرسائل موقوفة | Envois arrêtés |
| `messages.kill.confirm` **(D3)** | يتوقّف كلشي الجاي. | Tout ce qui suit s'arrête. |
| `messages.kill.hold` | شدّ 2 ثواني باش توقّف | Maintenez 2 s pour arrêter |
| `messages.kill.resume` | شغّل الرسائل | Réactiver les envois |
| `messages.kill.resumeHold` | شدّ 2 ثواني باش تشغّل | Maintenez 2 s pour réactiver |
| `messages.kill.hint` | اللي في الطريق يكمل. | Les envois en cours ne sont pas interrompus. |
| `templates.title` | القوالب | Modèles |
| `templates.sub` | القوالب اللي موافقة عليها واتساب. | Les modèles approuvés par WhatsApp. |
| `templates.empty` | ما كانش قوالب. | Aucun modèle. |
| `templates.add` | زيد قالب | Nouveau modèle |
| `templates.pair` | عربي وفرنسي | Arabe et français |
| `templates.missingLocale` | ناقصة {locale} | Manquant : {locale} |
| `templates.channel` | القناة | Canal |
| `templates.category.utility` | خدمة | Service |
| `templates.category.marketing` | خبار | Nouveautés |
| `templates.categoryNote` | «خبار» تحتاج رضا الخبار. | « Nouveautés » exige l'accord nouveautés. |
| `templates.status.draft` | مسودة | Brouillon |
| `templates.status.pending` | في المراجعة | En cours d'examen |
| `templates.status.approved` | مقبول | Approuvé |
| `templates.status.rejected` | مرفوع | Refusé |
| `templates.statusNote` | المراجعة تجي من واتساب، تقدر تاخد أيام. | L'examen vient de WhatsApp et peut prendre des jours. |
| `templates.providerName` | الاسم عند واتساب | Nom chez WhatsApp |
| `templates.providerNameLocked` | ما يتبدّلش بعد الإرسال. | Non modifiable après envoi. |
| `templates.lastUsed` | آخر استعمال {time} | Dernière utilisation {time} |
| `templates.usedCount` | عدد الاستعمالات: {n} | Utilisations : {n} |
| `templates.body` | النص | Texte |
| `templates.variables` | الكلمات اللي تتبدّل | Variables |
| `templates.rejectionReason` | علاش مرفوع: {reason} | Motif du refus : {reason} |
| `templates.test` | جرّب على رقمك | Tester sur votre numéro |
| `templates.use` | استعمل في رسالة | Utiliser dans un message |
| `templates.edit` | حرّر | Modifier |
| `templates.editHint` | التعديل يولّد مسودة جديدة. | Toute modification crée un brouillon. |
| `templates.pendingNote` | ما نقدروش نبعثو حتى يتقبل. | Envoi impossible avant approbation. |
| `templates.detailTitle` | القالب | Modèle |
| `templates.detail.timeline` | {status} في {time} | {status} le {time} |
| `templates.detail.reviewNote` | المراجعة عند واتساب. حنا نعرضو غير الحالة. | L'examen est chez WhatsApp. Nous affichons seulement l'état. |
| `templates.detail.back` | رجوع | Retour |
| `templates.error` | ما تسجّلش. عاود. | Non enregistré. Réessayez. |
| `automation.title` | الخطة | Le plan |
| `automation.triggerLine` | تنطلق كي {trigger} | Se déclenche quand {trigger} |
| `automation.trigger.giftUsed` | يستعمل الهدية | le cadeau est utilisé |
| `automation.trigger.expired` | تنتهي الهدية | le cadeau expire |
| `automation.audience` | عدد اللي يستاهلو: {n} | Éligibles : {n} |
| `automation.consented` | عدد اللي وافقو: {n} | Avec accord : {n} |
| `automation.delay` | بعد {days} | Après {days} |
| `automation.channel` | القناة | Canal |
| `automation.lastResult` | آخر نتيجة: {result} | Dernier résultat : {result} |
| `automation.state.on` | شغالة | Active |
| `automation.state.off` | موقوفة | En pause |
| `automation.on` | شغّلها | Activer |
| `automation.off` | وقّفها | Mettre en pause |
| `automation.test` | جرّب على رقمك | Tester sur votre numéro |
| `automation.blocked` | ما تقدرش تخدم: {reason} | Bloqué : {reason} |
| `automation.readOnly` | من المحرك. ما تتبدّلش من هنا. | Géré par le moteur. Non modifiable ici. |
| `automation.error` | ما تبدّلتش. عاود. | Non modifié. Réessayez. |

No template action claims the app can submit or approve: the owner submits outside the app (provider business account) and the app records the state. Editing an approved body creates a new draft; the send gate names the missing pair.

### 7.7 Consent, STOP and the 24-hour window

| Key | العربية | Français |
|---|---|---|
| `consent.title` | الرضا | Accords |
| `consent.transactional` | تذكير واتساب | Rappel WhatsApp |
| `consent.transactionalHint` | تذكير واحد قبل نهاية الهدية. | Un rappel avant la fin du cadeau. |
| `consent.marketing` **(D3)** | رضا الخبار | Accord nouveautés |
| `consent.marketingHint` **(D3)** | رضا الهدية ما يكفيش. لازم رضا جديد. | L'accord cadeau ne suffit pas. Un nouvel accord est requis. |
| `consent.pushMarketing` | إشعارات الخبار | Notifications nouveautés |
| `consent.pushHint` | رضا الإشعارات ماشي رضا الخبار. | L'autorisation navigateur n'est pas un accord nouveautés. |
| `consent.source.claim` | من الاستمارة | Formulaire |
| `consent.source.card` | من البطاقة | Carte |
| `consent.source.staff` | من المحل | Boutique |
| `consent.source.webhook` | من واتساب | WhatsApp |
| `consent.given` | موافق من {date} | Accepté depuis {date} |
| `consent.missing` | ما عندناش رضا. | Accord absent. |
| `consent.optOut` | توقّف | Stop |
| `consent.optOutHint` | «توقف» ولا «STOP» توقّف رسائل الخبار. | « توقف » ou « STOP » arrêtent les messages nouveautés. |
| `consent.optOutDone` | تسجّل التوقف. | Désinscription enregistrée. |
| `consent.why` | علاش نسقسيو؟ | Pourquoi demander ? |
| `consent.whyBody` | الخبار ماشي تذكير. نبعثوها غير للناس اللي وافقو. | Les nouveautés ne sont pas des rappels. Envoyées seulement avec accord. |
| `consent.stopLine` | إلا ما حبيتش، اكتب «توقف». | Pour arrêter, répondez « STOP ». |
| `consent.stopLineAdded` | «توقف» تتزاد وحدها في آخر الرسالة. | « STOP » est ajouté automatiquement à la fin du message. |
| `consent.window24h` | الردود تجي على واتساب المحل. ما عندناش صندوق رسائل هنا. | Les réponses arrivent sur le WhatsApp de la boutique. Pas de boîte de réception ici. |
| `consent.noAutoReply` | ما نجاوبوش وحدنا. الفريق يجاوب. | Pas de réponse automatique. L'équipe répond. |
| `consent.saved` | تسجّل. | Enregistré. |
| `consent.error` | ما تسجّلش. عاود. | Non enregistré. Réessayez. |

STOP suppresses marketing, cancels pending marketing rows, and records the opt-out source and time. Transactional reminders stay separate and are only stopped if transactional consent itself is withdrawn.

## 8. Settings subpages (shop app)

| Key | العربية | Français |
|---|---|---|
| `settings.hub.sub` | كل الإعدادات هنا. | Tous les réglages ici. |
| `settings.hub.shop` | المحل | Boutique |
| `settings.hub.shopHint` | الاسم، العنوان، الهاتف. | Nom, adresse, téléphone. |
| `settings.hub.gift` | الهدية والاستمارة | Cadeau et formulaire |
| `settings.hub.giftHint` | النصوص اللي يشوفها الزبون. | Les textes vus par le client. |
| `settings.hub.messages` | الرسائل | Messages |
| `settings.hub.messagesHint` | القوالب، الوقت، السقف. | Modèles, horaires, plafond. |
| `settings.hub.security` | الأمان | Sécurité |
| `settings.hub.securityHint` | رمزك، الأجهزة، الاسترجاع. | Votre code, appareils, récupération. |
| `settings.hub.data` | البيانات | Données |
| `settings.hub.dataHint` | التصدير، الخصوصية، الحذف. | Export, confidentialité, suppression. |
| `settings.hub.about` | حول التطبيق | À propos |
| `settings.hub.aboutHint` | النسخة، الصحة، المساعدة. | Version, état, aide. |
| `settings.shop.hint` | الاسم والعنوان يظهران في البطاقة والبوستر. | Le nom et l'adresse apparaissent sur la carte et l'affiche. |
| `settings.shop.saved` | تحفظ. | Enregistré. |
| `settings.shop.error` | ما تحفظش. عاود. | Non enregistré. Réessayez. |
| `settings.gift.arabic` | بالعربية | En arabe |
| `settings.gift.french` | بالفرنسية | En français |
| `settings.gift.preview` | كيفاش يشوفها الزبون | Aperçu client |
| `settings.gift.publicNote` | هاد النص يظهر لكل الزبائن. | Ce texte est public. |
| `settings.gift.publicConfirm` | بدّلت نص عمومي. تأكد قبل الحفظ. | Vous modifiez un texte public. Confirmez avant d'enregistrer. |
| `settings.gift.publicConfirmAck` | نعم، بدّل | Oui, modifier |
| `settings.gift.revert` | رجّع اللي كان | Rétablir |
| `settings.gift.reverted` | رجع. | Rétabli. |
| `settings.gift.required` | لازم يكمّل. | Champ requis. |
| `settings.gift.error` | ما تحفظش. عاود. | Non enregistré. Réessayez. |
| `settings.messages.title` | الرسائل | Messages |
| `settings.messages.templates` | القوالب | Modèles |
| `settings.messages.templatesStatus` | مقبولين: {approved}، في المراجعة: {pending} | Approuvés : {approved}, en examen : {pending} |
| `settings.messages.templatesLink` | شوف القوالب | Voir les modèles |
| `settings.messages.window` | وقت الإرسال: من 09:00 حتى 19:00 | Fenêtre d'envoi : de 9 h à 19 h |
| `settings.messages.quiet` | ساعات الهدوء: من 21:00 حتى 09:00. ما نبعثوش فيها. | Heures calmes : de 21 h à 9 h. Aucun envoi. |
| `settings.messages.frequency` | رسالة خبار وحدة لكل زبون كل 14 يوم. | Un message nouveautés par client tous les 14 jours. |
| `settings.messages.frequencyFixed` | ثابتة في هاد الإصدار. | Fixe dans cette version. |
| `settings.messages.cloud` | واتساب تلقائي | WhatsApp automatique |
| `settings.messages.cloudOff` | ماشي مفعّل | Désactivé |
| `settings.messages.cloudOn` | مفعّل | Activé |
| `settings.messages.cloudHint` | يتفعّل غير بعد: الاتصال بواتساب، قالب مقبول، رضا الخبار، وسقف شهري. | Activé seulement après : connexion WhatsApp, modèle approuvé, accord nouveautés et plafond mensuel. |
| `settings.messages.provider` | الاتصال بواتساب | Connexion WhatsApp |
| `settings.messages.providerConnected` | مربوط | Connecté |
| `settings.messages.providerMissing` | ماشي مربوط | Non connecté |
| `settings.messages.providerHint` | الربط يتم من واتساب للأعمال. | La connexion se fait depuis WhatsApp Business. |
| `settings.messages.price` | سعر الرسالة (دج) | Prix par message (DA) |
| `settings.messages.priceHint` | من فاتورة واتساب. نخمّنو غير. | D'après la facture WhatsApp. Estimation seulement. |
| `settings.messages.priceUnknown` | ما زال ما دخلتوش. | Pas encore renseigné. |
| `settings.messages.cap` | السقف الشهري (دج) | Plafond mensuel (DA) |
| `settings.messages.capHint` | كي يوصل، نوقّفو بلا ما نكمّلو. | Atteint, les envois s'arrêtent. |
| `settings.messages.capRequired` | لازم سقف باش يتفعّل واتساب الرسمي. | Un plafond est requis pour WhatsApp officiel. |
| `settings.messages.dailyCap` | الحد اليومي (عدد الرسائل) | Plafond quotidien (messages) |
| `settings.messages.dailyCapHint` | الافتراضي 200. | 200 par défaut. |
| `settings.messages.kill` | وقّف كل الرسائل | Tout arrêter |
| `settings.messages.killOn` | الرسائل موقوفة | Envois arrêtés |
| `settings.messages.killHint` | ما يوقفش اللي في الطريق. | N'interrompt pas les envois en cours. |
| `settings.messages.managerOnly` | خاص المالك. | Réservé au propriétaire. |
| `settings.messages.saved` | تحفظ. | Enregistré. |
| `settings.messages.error` | ما تحفظش. عاود. | Non enregistré. Réessayez. |
| `settings.security.devices` | الأجهزة | Appareils |
| `settings.security.devicesHint` | كل جهاز داخل بحساب. حيّد اللي ما تستعملوش. | Chaque appareil connecté. Révoquez ceux inutilisés. |
| `settings.security.recovery` | الاسترجاع | Récupération |
| `settings.security.recoveryHint` | ما كانش كود استرجاع يتطبع. إلا ضاع الرمز، الدعم يعاود يفتحو. | Aucun code de récupération n'est imprimé. Code perdu : le support rouvre l'accès. |
| `settings.security.autoLock` | القفل التلقائي | Verrouillage automatique |
| `settings.security.autoLockValue` | بعد 5 دقائق في الخلفية، 15 دقيقة بلا حركة. | 5 min en arrière-plan, 15 min d'inactivité. |
| `settings.security.ownerPin` | رمزك | Votre code |
| `settings.security.ownerPinHint` | بدّلو من هنا بالرمز الحالي. | Modifiez-le ici avec le code actuel. |
| `settings.security.roleNote` | المالك هو الوحيد اللي يبدّل رموز الفريق. | Seul le propriétaire change les codes de l'équipe. |
| `settings.security.saved` | تحفظ. | Enregistré. |
| `settings.security.error` | ما تحفظش. عاود. | Non enregistré. Réessayez. |
| `settings.data.exportHint` | ملف CSV، بلا معلومات سرية. | Fichier CSV, sans données sensibles. |
| `settings.data.exportDone` | نزّل الملف. | Fichier téléchargé. |
| `settings.data.exportEmpty` | ما كانش زوار باش نصدّرو. | Aucun client à exporter. |
| `settings.data.exportError` | ما قدرناش نصدّرو. عاود. | Export impossible. Réessayez. |
| `settings.data.deleteHint` | الحذف من الزوار. عندك 30 ثانية تراجع. | La suppression se fait depuis Clients. 30 s pour annuler. |
| `settings.about.support` | المساعدة | Aide |
| `settings.about.supportHint` | كلمنا على واتساب المحل. | Écrivez-nous sur le WhatsApp de la boutique. |
| `settings.about.health` | صحة التطبيق | État de l'app |
| `settings.about.healthOk` | كلش يخدم. | Tout fonctionne. |
| `settings.about.healthWarn` | كاين شي ما يخدمش. | Un service est en difficulté. |
| `settings.about.lastBackup` | آخر نسخة محفوظة {date} | Dernière sauvegarde {date} |
| `settings.about.version` **(reuse)** | النسخة {version} | Version {version} |
| `settings.saved` **(reuse)** | تحفظ. | Enregistré. |
| `settings.unsaved` **(reuse)** | عندك تبديل ما تحفظش. | Modifications non enregistrées. |
| `settings.error` **(reuse)** | ما تحفظش. عاود. | Non enregistré. Réessayez. |
| `settings.offline` **(reuse)** | بلا شبكة. ما تقدرش تحفظ. | Hors ligne. Enregistrement impossible. |

One section = one form and one save. The gift/public-copy change asks for one confirmation and offers a 30 s «رجّع اللي كان». No developer residue (no raw URLs, no "www.google.com", no version `0.1.0`).

## 9. Claim and pass fixes (customer app)

D1 changes applied, with the "no free" rule: `claim.summaryPrice` is the price badge and says no payment today, not "free".

| Key | العربية | Français |
|---|---|---|
| `claim.stepOne` | خطوة وحدة، 20 ثانية | Une étape, 20 secondes |
| `claim.summaryTitle` | الهدية | Le cadeau |
| `claim.summaryPrice` | بلا دفع اليوم | Sans paiement aujourd'hui |
| `claim.summaryValidityLabel` | الصلاحية | Validité |
| `claim.summaryValidity` | 48 ساعة من وقت الحجز | 48 h à partir de la réservation |
| `claim.nameOptional` | الاسم (اختياري) | Nom (facultatif) |
| `claim.trustLine` | بلا دفع. الاسم ورقم الهاتف، والبطاقة في هاتفك. | Sans paiement. Votre nom, votre numéro, la carte sur votre téléphone. |
| `claim.trustPrivacy` | رقمك مخفي في البطاقة. | Votre numéro est masqué sur la carte. |
| `claim.errPhoneEmpty` | اكتب رقم هاتفك. | Entrez votre numéro. |
| `claim.retryIn` | عاود بعد {minutes} | Réessayez dans {minutes} min |
| `claim.recover` **(change)** | افتح بطاقتك | Retrouver ma carte |
| `claim.reissueNotice` | هدية جديدة، 48 ساعة من اليوم. | Un nouveau cadeau, 48 h à partir d'aujourd'hui. |
| `claim.giftUsedNote` | هديتك استعملت. راسل المتجر إلا كان عندك سؤال. | Cadeau déjà utilisé. Écrivez à la boutique pour toute question. |
| `pass.expiresLabel` | تنتهي {expiry} | Expire {expiry} |
| `pass.expiredCta` | احجز هدية جديدة | Réserver un nouveau cadeau |
| `success.installTitle` | خلّي البطاقة معاك | Gardez la carte |
| `success.installBody` | زيدها للشاشة الرئيسية، وتلقاها بلا شبكة. | Ajoutez-la à l'écran d'accueil, elle marche hors ligne. |
| `success.reminderTitle` | ذكّرني قبل ما تنتهي | Me rappeler avant la fin |
| `success.reminderBody` | إشعار واحد، قبل 12 ساعة. | Une notification, 12 h avant. |
| `common.unnamedVisitor` | زائر | Client |
| `common.cancel` **(reuse)** | إلغاء | Annuler |
| `common.copy` | انسخ | Copier |
| `common.copied` | تنسخ. | Copié. |
| `common.retry` | عاود | Réessayer |
| `common.continue` | كمّل | Continuer |
| `common.yes` | إيه | Oui |
| `common.no` | لا | Non |
| `common.today` | اليوم | Aujourd'hui |

**Removals/changes in the v2 customer deck:** remove `claim.errName` (name is optional; no name error state exists); rename `claim.micro` → `claim.trustLine`; keep `claim.errOffline` reachable; `claim.summaryPrice` value changes as above. No change to the 48-hours, conditions, privacy or recovery copy.

## 10. Shared errors, empty states, staff push, flags

### 10.1 Errors and empty states (shop)

| Key | العربية | Français |
|---|---|---|
| `error.action` | ما قدرناش نسجّلو. عاود. | L'action n'a pas abouti. Réessayez. |
| `error.sessionShop` | انتهت الجلسة. دخّل من جديد. | Session expirée. Reconnectez-vous. |
| `error.role` | ماشي عندك صلاحية. كلّم المالك. | Accès non autorisé. Contactez le propriétaire. |
| `error.stale` | الصفحة قديمة. عاود حمّلها. | Page obsolète. Rechargez. |
| `error.offline` **(reuse)** | بلا شبكة. عاود كي ترجع. | Hors ligne. Réessayez au retour du réseau. |
| `empty.noResults` | ما لقيناش. بدّل الفلتر. | Rien trouvé. Modifiez le filtre. |
| `empty.noSelection` | ما كانش محددين. | Aucune sélection. |
| `empty.zeroSendable` | ما كانش حتى واحد يوصّل. | Personne à joindre. |
| `empty.people` **(reuse)** | ما كانش زوار. | Aucun client. |
| `empty.messages` | ما كانش رسائل. | Aucun message. |
| `empty.templates` | ما كانش قوالب. | Aucun modèle. |
| `empty.team` | ما كانش فريق. | Aucun membre. |
| `empty.devices` | ما كانش أجهزة. | Aucun appareil. |
| `empty.notes` | ما كانش ملاحظات. | Aucune note. |
| `empty.history` | ما كانش سجل. | Aucun historique. |
| `empty.queue` **(reuse)** | ما كانش واحد يستنى. | Personne à relancer. |

### 10.2 Staff push (owner notifications only, no names)

| Key | العربية | Français |
|---|---|---|
| `push.staff.digest.title` | رسائل تنتظر: {n} | Messages en attente : {n} |
| `push.staff.digest.body` | كمّل المتابعة كي تحب. | Vos relances vous attendent. |
| `push.staff.done.title` | الرسالة كملت | Envoi terminé |
| `push.staff.done.body` | مقبول: {n}، فشل: {m}. | Acceptés : {n}, échecs : {m}. |
| `push.staff.blocked.title` | وقفنا رسالة | Envoi bloqué |
| `push.staff.blocked.body` | خاصها شي حاجة قبل ما تبعث. | Une condition manque avant l'envoi. |
| `push.staff.kill.title` | الرسائل موقوفة | Envois arrêtés |
| `push.staff.kill.body` | وقّفها المالك. | Le propriétaire a tout arrêté. |
| `push.staff.open` | افتح المحل | Ouvrir la boutique |

No customer name, phone or message body appears in a staff push; the click opens `/shop` and asks for the PIN. Quiet hours apply (digest at 09:00).

### 10.3 Feature flags and experiment strings

| Key | العربية | Français |
|---|---|---|
| `flags.cloudOff` | الواتساب التلقائي ماشي مفعّل. | WhatsApp automatique désactivé. |
| `flags.cloudOn` | الواتساب التلقائي مفعّل. | WhatsApp automatique activé. |
| `flags.cloudNotReady` | خاص يتفعّل من الإعدادات. | À activer dans les réglages. |
| `flags.campaignsOff` | الرسائل موقوفة. | Envois arrêtés. |
| `flags.automationsOff` | الخطط الآلية موقوفة. | Automatisations en pause. |
| `flags.insightsOff` | الأرقام ما زالت ما واجدة. | Chiffres pas encore prêts. |
| `flags.ownerOnly` | خاص المالك. | Réservé au propriétaire. |
| `flags.managerOnly` | خاص المالك ولا المسؤول. | Propriétaire ou responsable. |
| `flags.teamOnly` | خاص بالفريق. | Réservé à l'équipe. |
| `flags.testMode` | تجربة | Test |
| `flags.readOnly` | للقراءة فقط. | Lecture seule. |
| `flags.offlineReadOnly` | بلا شبكة. تقرا غير. | Hors ligne. Lecture seule. |
| `flags.managerSees` | المسؤول يشوف غير الحالة. | Le responsable voit seulement l'état. |

`flags.experiment.claimV21` ships no string: the experiment is layout/behaviour only, and no customer may see an experiment label. Feature-off strings are the only visible flag copy, and they never promise a future date.

## 11. Format helpers and plural notes

- `formatHours`, `formatRemainingHours`, `formatVisitors`, `formatExpiry` stay as shipped. Add `formatMinutes(locale, n)` (used by `claim.retryIn`, `shop.login.rate`, `staff.recover.rate`): AR 1 «دقيقة», 2 «دقيقتين», 3–10 «{n} دقائق», 11+ «{n} دقيقة»; FR «{n} min». Add `formatDays(locale, n)` for `{days}`: AR 1 «يوم», 2 «يومين», 3–10 «{n} أيام», 11+ «{n} يوم»; FR «{n} jour(s)» (singular at 0–1).
- **Counted nouns are label-first.** Arabic cannot take a bare numeral before an inflected noun («محددين»، «أعضاء»، «محاولات»). Every count string in this deck is written as «label: {n}» (e.g. «عدد المحددين: {n}»، «في الدور: {n}»، «محاولات باقية: {n}»); components must never concatenate a numeral and an inflected noun. `{hours}`، `{days}` and `{minutes}` placeholders already carry the correct plural phrase from the helpers above; every other `{n}` is a bare integer (Latin digits) displayed after a label.
- `formatHours` values are inserted into `{hours}` placeholders only; the pass label uses `formatRemainingHours`. FR templates that already print « h » insert the bare count.
- `formatVisitors` replaces the raw `{n} زائر` template in `visitors.count`; do not render that template directly.
- Dates: weekday/month from `formatExpiry`/`formatDate`, `Africa/Algiers`; phones local `05…` and always wrapped in `<bdi dir="ltr">` inside RTL prose.
- Every `{amount}` is a formatted DA number from `formatNumber` (Latin digits); «دج» in AR, « DA » in FR; `{rate}` is an integer percent.
- `{phone}` in `messages.test.cta` is the shop's local number; `{staff}`/`{name}` are display names only (never IDs).

## 12. Parity, lengths and test additions

**Parity**
- AR/FR deep-key parity, identical placeholder sets per key, every leaf a string; same rule as `tests/copy.test.ts` today, applied to `shop.ts` and `messages.ts` as well.
- New allowed placeholders: `{amount}`, `{ar}`, `{accepted}`, `{current}`, `{date}`, `{days}`, `{device}`, `{done}`, `{failed}`, `{fr}`, `{label}`, `{locale}`, `{m}`, `{n}`, `{name}`, `{phone}`, `{queued}`, `{rate}`, `{reason}`, `{result}`, `{role}`, `{scheduled}`, `{shop}`, `{skipped}`, `{source}`, `{staff}`, `{status}`, `{time}`, `{total}`, `{trigger}`, `{verb}`, `{version}`, plus the existing `{hours}`/`{minutes}` phrases. `{hours}`, `{days}` and `{minutes}` are plural phrases from the helpers, never raw integers. Update the test's allowlist in the same PR.
- Placeholder order may differ between AR and FR; the set may not.

**Lengths**
- CTAs (`*.cta`, `*.primary`, `*.next`) ≤28 code points; tab labels AR ≤9; push title ≤45 and body ≤120; WhatsApp/message bodies ≤320; no sentence over 20 words without a reason.
- Hold/review labels count the placeholder text: `messages.hold.label` («Pour envoyer à {n}») fits; do not add counts to the hold button beyond `{n}`.

**Banned/claims gates to extend**
- Keep §6 Arabic and French banned-term lists; the new terms that must never appear: «مجاني/مجانا/بلا مقابل» (gift), «gratuit/offert» (gift), «إرسال جماعي/one tap/بضغطة وحدة» for sending, «توصيل مضمون/ضمان الوصول/garanti/livraison garantie», «أوتوماتيك» without the Cloud-on state, «1»، «رقم 1»، «4.9»، «5000» proof, «حصري/مميز/premium/exclusif».
- Claim gate: marketing copy may not say a WhatsApp message "will arrive"; only `messages.status.*` vocabulary is allowed for delivery, and `توصّل` only appears beside the webhook definition in §7.4/7.7.
- No exclamation marks; no em dash in headlines, CTAs, push, WhatsApp or template bodies; no negation lists; no contrast reveals; no self-answered questions; no tidy closers.
- The only allowed "absence" lines are the existing privacy/quiet-hours facts and the STOP line; each appears once near its action.
- Count expectation: 886 keys per locale (customer additions 28; shop/staff/Home/onboarding/People/filters/settings/flags 525; messages/templates/automations/consent/playbook/staff-push 317; shared empty/error 16). The count covers reused v2 keys listed with **(reuse)**; update the `tests/copy.test.ts` total after the merge, and add the placeholder/claims assertions above.
- Add a test asserting no `flags.experiment.*` string exists (empty placeholder), and a test that `claim.summaryPrice` never contains the banned free terms.

**Retired/renamed mapping (after the split)**
- `queue.*` → `messages.*` (manual one-at-a-time lives in `messages.manual.*`).
- `login.*` → `shop.login.*`; `setup.*` → `staff.setup.*`; `lock.*` → `shop.lock.*` (values kept, reason keys extended).
- `today.strip.*` → `today.counter.*`; `today.emptyPrimary/emptySecondary` → `today.emptyScan/emptyPoster`; `today.action.*` → `today.verb.*`.
- `visitors.filter.all/returned/bought/lost` → `people.chip.*` + `filters.outcome.*`; `visitors.sheetTitle` → `person.title`; `sheet.*` stays for the shared sheet labels.
- `settings.reminder.*` → `settings.messages.*` (quiet/window/caps are read-only there).
- `privacy.ownerLink` is removed by D5 (customer app has no shop link).

## 13. Risk decisions (summary for review)

1. «بلا دفع اليوم» / "Sans paiement aujourd'hui" replaces the D1 draft «مجانا»/"Offert" for the claim price badge. It keeps the honest claim (no payment at claim, gift still conditional) and avoids a false free promise; the condition line stays adjacent.
2. Manual sending is named and capped honestly («يدوي، واحد واحد», 20 max) instead of any bulk framing. Owners may expect "one tap to all"; the copy names the real requirement and offers the official WhatsApp path, which is the only way to actually send more.
3. Delivery states are split into مقبول / توصّل / بعثت / ما عندناش تأكيد and explained once in the result screen. This prevents the product from ever claiming a delivered message it cannot see.
4. Marketing consent is a separate vocabulary («رضا الخبار» / "accord nouveautés") with an explicit hint that gift consent is not enough; STOP is auto-added and suppresses marketing only, not the transactional reminder.
5. «قفل للعميل» is rendered "Verrouiller devant le client" in French, not "pour le client", so the staff action cannot be read as a customer-owned lock; AR stays the approved Darja phrase.

