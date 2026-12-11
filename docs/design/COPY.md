# Copy deck — MyLife VIP (focused build)

- Status: approved UI copy for the focused two-feature build
- Date: 2026-12-11 (Africa/Algiers)
- Companion files: `docs/design/FLOWS.md`, `docs/design/BLUEPRINTS.md`, `docs/design/PRODUCT-INTENT.md`. Offer language and claims: `docs/COPY.md` (this file does not change the approved offer).
- Arabic is **Darja-friendly, MSA-readable**, short, spoken aloud at a counter. French is **formal but not stiff**, with `vous`. Both columns carry the same information; neither is a translation of marketing copy.
- Keys are stable; screens reference copy groups (e.g. `C1.*`) as defined in the blueprints.

## 0. Copy rules

1. **Arabic first, French second.** Every string exists in both. Arabic is the default and the reference; the French string is written after the Arabic is settled.
2. **One action per screen.** The primary action is a verb; the screen says one thing.
3. **Short.** Customer strings: one sentence, ≤ 12 words where possible. Owner strings: one line that fits a 390 px row. No paragraph on a phone unless it is the privacy page.
4. **Plain speech.** Darja words where they are natural («باقي»، «باش»، «ما لقيناش»، «درك»، «خلي»); no MSA formality («يرجى التكرم»), no corporate French («nous vous prions de bien vouloir»).
5. **No invented claims.** No discount, promo, warranty, guarantee, medical claim, fake stock, fake reviews, fake ratings, fake customer counts, fake deadlines, no resetting countdown, no "free" without its condition next to it, no value/price anchor unless it is a real catalog price (there are no prices in this build).
6. **No fake premium or AI language:** no «حصري»، «فخم»، «ذكي»، «بالذكاء الاصطناعي»، «مخصص لك بالكامل»، «exclusif», «premium», «intelligent», «IA», «algorithme», «personnalisé». The app is a card, a countdown, and a list.
7. **No native Wallet or location claim:** never «Wallet»، «أبل باي»، «قريب منك»، «جاي يلقاك»، «à proximité», «géolocalisation», «alerte de passage», wallet badges, map-pin-with-alert icons.
8. **Numbers:** Latin digits (`05 55 12 34 56`, `48`, `34%`, `14:05`) in both locales; phone numbers isolated LTR inside Arabic; French uses a non-breaking space before `h` and `%` (`48 h`, `34 %`).
9. **Time:** `Africa/Algiers`. Countdown in whole hours («باقي 31 ساعة» / «Encore 31 h»), «أقل من ساعة» / «Moins d'une heure» under 60 minutes, «فاتت» / «expiré» after. Never seconds.
10. **Placeholders:** `{name}`, `{shop}`, `{gift}`, `{hours}`, `{days}`, `{date}`, `{time}`, `{version}`, `{rate}`, `{returnedToday}`, `{giftUsedToday}`, `{n}`. No placeholder is shown raw. French keeps the same placeholders.
11. **Errors are adjacent** to the field, in the same language, and never blame the user. No error reveals whether a phone number exists (except the claim's own recovery path, which is explicit).
12. **Buttons are labelled with the outcome, not "OK":** «احجز بطاقتي»، «رجع للمحل»، «ما رجعش» — not «تأكيد»، «موافق» / «Confirmer».
13. **No emoji, no exclamation stacks, no ALL CAPS in Arabic.** A single `!` is allowed only in «كل الزوار متابعين. ارتاح!».
14. **Owner copy uses «الزبون»** (customer) and «الزوار» (visitors) as in the glossary; the customer surface uses «أنت/بطاقتك» or a neutral plural.
15. **The word "gift" is literal:** the approved bonus (comfort pillow with the first mattress/bed purchase, subject to stock; care guide; showroom trial). Never call it free without the condition, never attach a price.

## 1. Shared and global

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `shared.appName` | MyLife VIP | MyLife VIP | Brand mark, customer surface |
| `shared.platform` | مدعوم من فكرني | Propulsé par Fakarni | Shop tab footer, owner About |
| `shared.close` | إغلاق | Fermer | Sheet/close |
| `shared.cancel` | إلغاء | Annuler | |
| `shared.back` | رجوع | Retour | |
| `shared.retry` | عاود | Réessayer | Error actions |
| `shared.loading` | جاري... | Chargement… | Inline/button |
| `shared.save` | حفظ | Enregistrer | Settings |
| `shared.saved` | تحفظ. | Enregistré. | Inline confirmation, no toast |
| `shared.saveError` | ما قدرناش نحفظو. عاود. | Impossible d'enregistrer. Réessayez. | |
| `shared.undo` | تراجع | Annuler | Inline 5 s undo row |
| `shared.genericError` | وقع خطأ. عاود المحاولة. | Une erreur est survenue. Réessayez. | Fallback only |
| `shared.networkError` | ما لقيناش الشبكة. تحقق من الاتصال وعاود. | Pas de connexion. Vérifiez le réseau et réessayez. | |
| `shared.offlineBanner` | بلا اتصال · آخر تحديث {time} | Hors ligne · dernière mise à jour {time} | Persistent banner |
| `shared.sessionExpired` | انتهت الجلسة. أدخل PIN باش تكمل. | Session expirée. Entrez le PIN pour continuer. | Owner |
| `shared.lock` | قفل | Verrouiller | Owner app-bar icon |
| `shared.hours` | باقي {hours} ساعة | Encore {hours} h | Countdown |
| `shared.hoursUnderOne` | باقي أقل من ساعة | Moins d'une heure | |
| `shared.expired` | منتهية | Expiré | Gift/state |
| `shared.todayAt` | اليوم {time} | Aujourd'hui à {time} | |
| `shared.optional` | اختياري | Facultatif | |
| `shared.languageFr` | Français | Français | Toggle label (in French both ways) |
| `shared.languageAr` | العربية | العربية | Toggle label |
| `shared.terms` | شروط الهدية | Conditions du cadeau | |
| `shared.privacy` | الخصوصية | Confidentialité | |
| `shared.tabCard` | بطاقتي | Ma carte | Customer tab 1 |
| `shared.tabGift` | هداياك | Mes cadeaux | Customer tab 2 |
| `shared.tabShop` | المحل | La boutique | Customer tab 3 |
| `shared.tabToday` | اليوم | Aujourd'hui | Owner tab 1 |
| `shared.tabScan` | مسح | Scanner | Owner scan key |
| `shared.tabSettings` | الإعدادات | Réglages | Owner tab 3 |

## 2. Customer — C1 Claim

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `C1.offerName` | ليلة هنية VIP | Nuit Sereine VIP | Approved offer name |
| `C1.offerLine` | {gift} · محجوزة 48 ساعة، حسب التوفر | {gift} · réservé 48 h, selon disponibilité | Gift strip, no price |
| `C1.title` | خذ بطاقتك VIP | Prenez votre carte VIP | H1 |
| `C1.subtitle` | اسم ورقم هاتف فقط. الهدية تتسجل باسمك 48 ساعة. | Nom et téléphone seulement. Le cadeau est réservé 48 h à votre nom. | |
| `C1.nameLabel` | الاسم | Nom | |
| `C1.namePlaceholder` | مثال: أمين | Ex. : Amine | |
| `C1.phoneLabel` | رقم الهاتف | Téléphone | |
| `C1.phonePlaceholder` | 05 55 12 34 56 | 05 55 12 34 56 | LTR |
| `C1.phoneHelp` | رقم جزائري يبدأ بـ 05 أو 06 أو 07. | Numéro algérien : 05, 06 ou 07. | |
| `C1.consent` | نوافق نتواصلو معاك على واتساب بخصوص هديتك والبطاقة. تقدر توقف في أي وقت. | J'accepte d'être contacté(e) sur WhatsApp au sujet de mon cadeau et de ma carte. Je peux arrêter à tout moment. | Unchecked by default |
| `C1.submit` | احجز بطاقتي | Prendre ma carte | Primary 56 px |
| `C1.submitting` | جاري الحجز... | Création… | |
| `C1.haveCard` | عندك بطاقة؟ استرجعها | Déjà une carte ? Récupérez-la | → C5 |
| `C1.termsLine` | الهدية مع أول شراء، واحدة لكل زائر، حسب التوفر، وما تتبدلش بالنقود. الصلاحية 48 ساعة. | Cadeau avec le premier achat, un par visiteur, selon disponibilité, non échangeable contre de l'argent. Validité 48 h. | Below the recovery link, 12 px |
| `C1.foundNote` | لقينا بطاقتك. ها هي. | Carte trouvée. La voici. | Inline line on the pass; no toast |
| `C1.errorNameRequired` | اكتب اسمك. | Entrez votre nom. | |
| `C1.errorNameLong` | الاسم طويل بزاف. اكتب اسم أقصر. | Nom trop long. Entrez un nom plus court. | Max 60 |
| `C1.errorPhoneInvalid` | أدخل رقم جزائري صحيح يبدأ بـ 05 أو 06 أو 07. | Entrez un numéro algérien valide en 05, 06 ou 07. | |
| `C1.errorConsent` | لازم توافق باش نتواصلو معاك. | Votre accord est nécessaire pour vous contacter. | |
| `C1.errorRateLimited` | محاولات كثيرة. عاود بعد شوية. | Trop de tentatives. Réessayez dans un instant. | |
| `C1.errorClaimFailed` | ما قدرناش نسجلو البطاقة. عاود المحاولة. | Impossible de créer la carte. Réessayez. | |
| `C1.offline` | بلا اتصال. التسجيل يحتاج الشبكة. | Hors ligne. L'inscription nécessite une connexion. | CTA disabled |
| `C1.setupTitle` | المتجر قيد التجهيز | Boutique en préparation | No form |
| `C1.setupBody` | ما زال ما رجعش. عاود من بعد. | Pas encore prête. Revenez plus tard. | |

## 3. Customer — C2 Card

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `C2.memberSince` | عضو من {date} | Membre depuis {date} | Month + year |
| `C2.giftReserved` | هديتك محجوزة | Votre cadeau est réservé | State label |
| `C2.giftUsed` | استعملت هديتك | Cadeau utilisé | |
| `C2.giftUsedBody` | استعملت هديتك. شكراً {name}! | Cadeau utilisé. Merci {name} ! | |
| `C2.giftExpired` | فاتت 48 ساعة | Les 48 h sont passées | |
| `C2.giftExpiredBody` | الهدية ما بقاتش. إذا عندك سؤال، راسلنا. | Le cadeau n'est plus valable. Une question ? Écrivez-nous. | |
| `C2.noGift` | ما عندكش هدية نشطة. | Aucun cadeau actif. | Edge |
| `C2.expiresAt` | تنتهي {date} | Expire {date} | Date + time |
| `C2.qrHint` | ورّي هاد الـQR للفريق في المحل. | Montrez ce QR à l'équipe en boutique. | |
| `C2.whatsapp` | راسل المتجر على واتساب | Écrire à la boutique sur WhatsApp | Primary |
| `C2.installRow` | ثبّت البطاقة على هاتفك | Installer la carte sur votre téléphone | → S1 |
| `C2.installDone` | مثبتة | Installée | Row state |
| `C2.reminderRow` | ذكّرني قبل ما تنتهي | Me rappeler avant la fin | → S2 |
| `C2.reminderOn` | التذكير مفعّل | Rappel activé | Row state |
| `C2.reminderUnsupported` | الإشعارات ما تخدمش على هذا المتصفح | Notifications non prises en charge | Row state |
| `C2.readOnlyBanner` | هذي البطاقة من رابط. ثبّتها على هذا الجهاز باش تلقاها. | Cette carte vient d'un lien. Installez-la sur cet appareil pour la retrouver. | Token link |
| `C2.installOnDevice` | ثبّت هذي البطاقة على هذا الجهاز | Installer cette carte sur cet appareil | 56 px |
| `C2.offlineNote` | البطاقة محفوظة على هذا الجهاز. QR يخدم بلا شبكة. | Carte enregistrée sur cet appareil. Le QR fonctionne hors ligne. | |
| `C2.staleNote` | الحالة من آخر تحديث. إذا استعملت الهدية في المحل، تتبدل كي ترجع الشبكة. | État du dernier chargement. Mis à jour dès le retour du réseau. | Offline card |
| `C2.maskedPhone` | 05 •• •• •• 56 | 05 •• •• •• 56 | Format only; digits from real phone |
| `C2.clear` | امسح البطاقة من هذا الجهاز | Effacer la carte de cet appareil | Destructive text, last |
| `C2.clearTitle` | تمسح البطاقة من هذا الجهاز؟ | Effacer la carte de cet appareil ? | Confirm sheet |
| `C2.clearBody` | البطاقة تتنحى من هذا الهاتف فقط. الهدية ما تتغيرش. تقدر ترجعها برقم هاتفك. | La carte est retirée de ce téléphone uniquement. Le cadeau n'est pas modifié. Vous pourrez la récupérer avec votre numéro. | |
| `C2.clearConfirm` | امسح | Effacer | Destructive |

## 4. Customer — C3 Gift (tab 2)

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `C3.title` | هداياك | Mes cadeaux | Tab/back bar |
| `C3.offerName` | ليلة هنية VIP | Nuit Sereine VIP | |
| `C3.bulletPillow` | وسادة مريحة هدية مع أول مرتبة أو سرير — حسب التوفر. | Oreiller confort offert avec le premier matelas ou lit — selon disponibilité. | Approved line |
| `C3.bulletCare` | دليل العناية بالمرتبة. | Guide d'entretien de la literie. | Approved line |
| `C3.bulletTrial` | جرّبها في المعرض. | À essayer en boutique. | Approved line |
| `C3.remaining` | باقي {hours} ساعة على الهدية | Encore {hours} h pour le cadeau | Deadline colour under 24 h |
| `C3.expired` | فاتت الهدية | Le cadeau est passé | Stamp state |
| `C3.used` | استعملت هديتك | Cadeau utilisé | Stamp state |
| `C3.terms` | هدية واحدة لكل زائر، مع أول مرتبة أو سرير، حسب التوفر، وما تتبدلش بالنقود. الصلاحية 48 ساعة. | Un cadeau par visiteur, avec le premier matelas ou lit, selon disponibilité, non échangeable contre de l'argent. Validité 48 h. | Visible at 12 px, never hidden |
| `C3.noGift` | ما عندكش هدية نشطة. | Aucun cadeau actif. | Edge |
| `C3.whatsapp` | راسل المتجر على واتساب | Écrire à la boutique sur WhatsApp | Primary 56 |
| `C3.privacy` | الخصوصية | Confidentialité | → C6 |

## 5. Customer — C4 Shop (tab 3)

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `C4.title` | المحل | La boutique | Tab/back bar |
| `C4.latinName` | MyLifeMattress | MyLifeMattress | 12 px meta under the Arabic name |
| `C4.whatsapp` | راسلنا على واتساب | Écrivez-nous sur WhatsApp | Primary 56 |
| `C4.whatsappPrefill` | سلام، عندي سؤال على هدية VIP. | Bonjour, une question sur le cadeau VIP. | Deep link |
| `C4.call` | اتصل بنا | Appelez-nous | 56 |
| `C4.map` | افتح الخريطة | Ouvrir la carte | Only if URL set |
| `C4.note` | ورّي بطاقتك في المحل باش يستعملو هديتك. | Montrez votre carte en boutique pour utiliser votre cadeau. | 12 px |
| `C4.privacy` | الخصوصية | Confidentialité | Single text link, not a footer |
| `C4.version` | النسخة {version} | Version {version} | 12 px |

## 6. Customer — C5 Recovery

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `C5.title` | استرجع بطاقتك | Récupérez votre carte | |
| `C5.subtitle` | اكتب رقم الهاتف اللي سجلت بيه. بلا كود SMS. | Entrez le numéro utilisé lors de l'inscription. Sans code SMS. | |
| `C5.phoneLabel` | رقم الهاتف | Téléphone | |
| `C5.submit` | دخل لبطاقتي | Accéder à ma carte | |
| `C5.submitting` | جاري التحقق... | Vérification… | |
| `C5.noCard` | ما لقيناش بطاقة بهذا الرقم. | Aucune carte avec ce numéro. | Generic |
| `C5.newCard` | احجز بطاقة جديدة | Créer une nouvelle carte | → C1 |
| `C5.note` | الاسترجاع برقم الهاتف فقط. ما نستعملوش كود SMS. | Récupération par numéro de téléphone uniquement. Pas de code SMS. | 12 px, accepted trade-off |
| `C5.rateLimited` | محاولات كثيرة. عاود بعد دقائق. | Trop de tentatives. Réessayez dans quelques minutes. | |
| `C5.invalidPhone` | أدخل رقم هاتف صحيح. | Entrez un numéro valide. | |
| `C5.success` | لقينا بطاقتك. | Carte trouvée. | Inline line; pass opens, no toast |

## 7. Customer — C6 Privacy

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `C6.title` | الخصوصية | Confidentialité | |
| `C6.intro` | نجمعو غير اللي نحتاجوه لبطاقتك. | Nous collectons uniquement ce qui sert à votre carte. | |
| `C6.storeTitle` | واش نخزنو؟ | Ce que nous stockons | |
| `C6.storeNamePhone` | الاسم ورقم الهاتف: للبطاقة والاسترجاع. | Nom et téléphone : pour la carte et la récupération. | |
| `C6.storeGift` | حالة الهدية وتواريخها: باش يعرف الفريق واش استعملتها. | État et dates du cadeau : pour que l'équipe sache où vous en êtes. | |
| `C6.storeOutcomes` | نتائج الزيارة: رجع، شرا، استعمل الهدية — يسجلها الفريق. | Résultats de visite : revenu, achat, cadeau utilisé — notés par l'équipe. | |
| `C6.storeReminder` | اشتراك التذكير: غير إذا فعّلتو. | Abonnement au rappel : seulement si vous l'activez. | |
| `C6.storeConsent` | موافقتك على التواصل وتاريخها. | Votre accord de contact et sa date. | |
| `C6.whyTitle` | علاش؟ | Pourquoi ? | |
| `C6.why` | نحفظو هديتك 48 ساعة، نعاونوك في المحل، ونتواصلو معاك على واتساب بخصوص البطاقة. | Pour réserver votre cadeau 48 h, vous aider en boutique et vous contacter sur WhatsApp au sujet de la carte. | |
| `C6.notTitle` | واش ما نخزنوش؟ | Ce que nous ne stockons pas | |
| `C6.notLocation` | موقعك. | Votre position. | |
| `C6.notContacts` | جهات الاتصال في هاتفك. | Vos contacts téléphoniques. | |
| `C6.notPayment` | بطاقة بنكية ولا دفع. | Données bancaires ou de paiement. | |
| `C6.notPhotos` | صور ولا وثائق. | Photos ou documents. | |
| `C6.notTracking` | ما كانش إعلانات ولا تتبع خارجي. | Aucune publicité ni suivi externe. | |
| `C6.rightsTitle` | حقوقك | Vos droits | |
| `C6.rights` | تحب تشوف ولا تحذف معلوماتك؟ راسل المتجر على واتساب، ونحذفوها. تقدر تمسح البطاقة من هاتفك في أي وقت. | Pour consulter ou supprimer vos informations, écrivez à la boutique sur WhatsApp. Vous pouvez effacer la carte de votre téléphone à tout moment. | |
| `C6.whatsapp` | راسل المتجر بخصوص بياناتي | Écrire à la boutique au sujet de mes données | 56 px prefill |
| `C6.whatsappPrefill` | سلام، بغيت نحيد معلوماتي من بطاقة VIP. الاسم: {name}، الهاتف: {phone}. | Bonjour, je souhaite supprimer mes informations de la carte VIP. Nom : {name}, téléphone : {phone}. | |

## 8. Customer — C7 Invalid card

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `C7.title` | هذي البطاقة ما بقاتش | Cette carte n'existe plus | |
| `C7.body` | يمكن تحيدت من طرف المتجر، ولا الرابط ماشي صحيح. تقدر تحجز بطاقة جديدة. | Elle a peut-être été supprimée par la boutique, ou le lien est incorrect. Vous pouvez créer une nouvelle carte. | |
| `C7.whatsapp` | راسل المتجر على واتساب | Écrire à la boutique sur WhatsApp | |
| `C7.newCard` | احجز بطاقة جديدة | Créer une nouvelle carte | → C1 |

## 9. Customer sheets — S1 install, S2 reminder

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `S1.title` | ثبّت البطاقة على هاتفك | Installez la carte sur votre téléphone | |
| `S1.body` | تلقاها بسرعة، وتخدم حتى بلا شبكة. التثبيت اختياري. | Accès rapide, fonctionne même hors ligne. Installation facultative. | |
| `S1.install` | ثبّت التطبيق | Installer l'application | Android prompt |
| `S1.later` | مبعد | Plus tard | |
| `S1.iosTitle` | على iPhone | Sur iPhone | |
| `S1.iosBody` | التثبيت من Safari: | Depuis Safari : | |
| `S1.iosStep1` | اضغط زر المشاركة | Appuyez sur Partager | |
| `S1.iosStep2` | اختار «إضافة إلى الشاشة الرئيسية» | Choisissez « Sur l'écran d'accueil » | |
| `S1.iosStep3` | افتح البطاقة من الشاشة الرئيسية | Ouvrez la carte depuis l'écran d'accueil | |
| `S1.understood` | فهمت | Compris | |
| `S1.unsupported` | ما لقيناش زر التثبيت. افتح قائمة المتصفح واختار «إضافة إلى الشاشة الرئيسية». | Bouton d'installation indisponible. Ouvrez le menu du navigateur et choisissez « Ajouter à l'écran d'accueil ». | |
| `S2.title` | ذكّرني قبل ما تنتهي الهدية | Rappelez-moi avant la fin du cadeau | |
| `S2.body` | إشعار واحد في آخر 12 ساعة. ما نرسلوش إعلانات، وما نرسلوش بين 21:00 و09:00. | Une seule notification dans les 12 dernières heures. Aucune publicité, rien entre 21 h et 9 h. | |
| `S2.enable` | فعّل التذكير | Activer le rappel | |
| `S2.requesting` | جاري التفعيل… | Activation… | |
| `S2.enabled` | التذكير مفعّل. نرسلوك إشعار واحد قبل الانتهاء. | Rappel activé. Une notification avant la fin. | |
| `S2.disable` | وقّف التذكير | Désactiver le rappel | |
| `S2.disabled` | توقف التذكير. | Rappel désactivé. | |
| `S2.deniedTitle` | الإشعارات ممنوعة | Notifications bloquées | |
| `S2.deniedBody` | سمح بالإشعارات من إعدادات المتصفح لهذا الموقع، ولا استعمل واتساب. | Autorisez les notifications dans les réglages du navigateur pour ce site, ou utilisez WhatsApp. | |
| `S2.iosTitle` | على iPhone، لازم تثبت البطاقة أول | Sur iPhone, installez d'abord la carte | |
| `S2.iosBody` | الإشعارات في iPhone تخدم غير بعد «إضافة إلى الشاشة الرئيسية» (iOS 16.4 ولا جديد). | Les notifications iOS ne fonctionnent qu'après « Sur l'écran d'accueil » (iOS 16.4+). | |
| `S2.install` | ثبّت البطاقة | Installer la carte | |
| `S2.unsupported` | هذا المتصفح ما يدعمش الإشعارات. راسل المتجر على واتساب كي تحب. | Ce navigateur ne prend pas en charge les notifications. Écrivez à la boutique sur WhatsApp. | |
| `S2.error` | ما قدرناش نفعّلو التذكير. عاود. | Impossible d'activer le rappel. Réessayez. | |

## 10. Owner — O1 Login

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `O1.title` | دخول الفريق | Connexion équipe | |
| `O1.subtitle` | أدخل رمز PIN. | Entrez le code PIN. | |
| `O1.pinLabel` | رمز PIN | Code PIN | Screen-reader label |
| `O1.remember` | تذكّر هذا الجهاز 30 يوم | Mémoriser cet appareil 30 jours | Checkbox 44 |
| `O1.rememberHelp` | خليها غير على هاتفك. | À activer uniquement sur votre téléphone. | 12 px |
| `O1.submit` | دخول | Se connecter | Keypad check |
| `O1.wrongPin` | رمز PIN غير صحيح. | Code PIN incorrect. | |
| `O1.lockout` | محاولات كثيرة. عاود بعد 10 دقائق. | Trop de tentatives. Réessayez dans 10 minutes. | |
| `O1.networkError` | ما لقيناش الشبكة. تحقق من الاتصال وعاود. | Pas de connexion. Vérifiez le réseau et réessayez. | |
| `O1.lockedNote` | قفلنا التطبيق. أدخل PIN باش ترجع. | Application verrouillée. Entrez le PIN pour revenir. | |
| `O1.expiredNote` | انتهت الجلسة. أدخل PIN. | Session expirée. Entrez le PIN. | |
| `O1.noReset` | نسيت الرمز؟ ما كانش استرجاع من التطبيق. راسل مسؤول التطبيق. | PIN oublié ? Pas de récupération dans l'application. Contactez l'administrateur. | 12 px |
| `O1.deleteDigit` | امسح رقم | Effacer un chiffre | Screen-reader keypad label |

## 11. Owner — O2 Today

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `O2.title` | اليوم | Aujourd'hui | App bar/tab |
| `O2.refresh` | تحديث | Actualiser | 44 px icon aria |
| `O2.newVisitor` | زائر جديد | Nouveau visiteur | 56 px, → O2b |
| `O2.all` | الكل | Tout | Clears the active counter filter |
| `O2.captured` | جدد | Nouveaux | Counter 1 |
| `O2.expiring` | ينتهي قريباً | Expirent bientôt | Counter 2, next 24 h |
| `O2.notReturned` | بلا متابعة | À suivre | Counter 3, default list |
| `O2.rateLabel` | نسبة الرجوع في 48 ساعة | Taux de retour 48 h | |
| `O2.rateValue` | {rate}% | {rate} % | 24/600 tabular |
| `O2.rateSub` | {n} من آخر 30 زائر مكملين | {n} sur les 30 derniers visiteurs complets | |
| `O2.rateCollecting` | نجمعو — باقي {n} زائر | En collecte — encore {n} visiteurs | Under 10 completed cards |
| `O2.rateInfoTitle` | كيفاش نحسبوها؟ | Comment est-ce calculé ? | Info sheet |
| `O2.rateInfoCompleted` | نحسبو آخر 30 زائر مكملين — اللي عدّاو 48 ساعة على تسجيلهم. | Nous prenons les 30 derniers visiteurs complets — inscrits depuis au moins 48 heures. | |
| `O2.rateInfoReturn` | منهم، شحال رجعو ولا شراو ولا استعملو الهدية بين 60 دقيقة و48 ساعة من تسجيلهم. | Parmi eux, combien sont revenus, ont acheté ou utilisé le cadeau entre 60 minutes et 48 heures après l'inscription. | |
| `O2.rateInfoPeople` | نحسبو الزوار، ماشي الهدايا. ما كانش أهداف ولا مقارنات. | Nous comptons les visiteurs, pas les cadeaux. Pas d'objectif ni de comparaison. | |
| `O2.todaySummary` | اليوم: {returnedToday} رجعو/شراو · {giftUsedToday} استعملوا الهدية | Aujourd'hui : {returnedToday} retours/achats · {giftUsedToday} cadeaux utilisés | Footer line |
| `O2.rowExpiring` | باقي {hours} ساعة | Encore {hours} h | Deadline colour |
| `O2.rowNew` | جديد · سجّل قبل {hours} ساعة | Nouveau · inscrit il y a {hours} h | |
| `O2.rowNotReturned` | ما رجعش من {days} أيام | Pas revenu depuis {days} j | |
| `O2.rowContacted` | آخر تواصل {time} | Dernier contact {time} | |
| `O2.whatsapp` | واتساب | WhatsApp | 56 px pill |
| `O2.record` | سجّل النتيجة | Noter le résultat | 56 px icon aria |
| `O2.loadMore` | زيد شوف | Voir plus | After 100 rows |
| `O2.filterEmpty` | ما كانش في هذي الفئة. | Aucun résultat dans cette catégorie. | |
| `O2.emptyTitle` | ما كانش زوار اليوم. | Aucun visiteur aujourd'hui. | |
| `O2.emptyBody` | حط البوستر قدام الباب. | Placez l'affiche près de l'entrée. | |
| `O2.emptyPoster` | ورّي البوستر | Voir l'affiche | → O9 |
| `O2.emptyScan` | افتح الماسح | Ouvrir le scanner | → O4 |
| `O2.doneTitle` | كل الزوار متابعين. ارتاح! | Tous les visiteurs sont suivis. Reposez-vous ! | |
| `O2.doneBody` | قائمة اليوم خاوية. | La liste du jour est vide. | |
| `O2.loading` | جاري التحميل... | Chargement… | Skeleton |
| `O2.offline` | بلا شبكة · آخر تحديث {time}. ما تقدرش تسجل نتيجة. | Hors ligne · dernière mise à jour {time}. Impossible d'enregistrer un résultat. | Banner |
| `O2.errorLoad` | ما قدرناش نجيبو القائمة. عاود. | Impossible de charger la liste. Réessayez. | |
| `O2.recorded` | تسجل: {name} — {outcome} | Noté : {name} — {outcome} | Inline undo row |
| `O2.undoError` | ما قدرناش نتراجعو. النتيجة باقية. | Impossible d'annuler. Le résultat est conservé. | |

## 11b. Owner — O2b New visitor (staff-assisted claim)

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `O2b.title` | زائر جديد | Nouveau visiteur | Pushed screen |
| `O2b.subtitle` | الاسم ورقم الهاتف فقط. البطاقة والهدية يتسجلو فوراً. | Nom et téléphone. La carte et le cadeau sont créés immédiatement. | |
| `O2b.submit` | احجز هديتي | Prendre la carte | 56 px |
| `O2b.submitting` | جاري الحجز... | Création… | |
| `O2b.existing` | عندو بطاقة. فتحناها. | Carte existante ouverte. | Existing phone → O5, no duplicate |
| `O2b.errorInvalid` | راجع الاسم ورقم الهاتف. | Vérifiez le nom et le téléphone. | |

## 12. Owner — O3 Outcome sheet and O5 Customer sheet

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `O3.giftActive` | الهدية محجوزة · باقي {hours} ساعة | Cadeau réservé · encore {hours} h | |
| `O3.giftUsed` | الهدية مستعملة — {time} | Cadeau utilisé — {time} | |
| `O3.giftExpired` | فاتت 48 ساعة | 48 h écoulées | |
| `O3.actionGift` | استعمل الهدية | Cadeau utilisé | Primary when active |
| `O3.actionReturned` | رجع للمحل | Revenu en boutique | |
| `O3.actionBought` | شرا | A acheté | |
| `O3.actionLost` | ما رجعش | Pas revenu | |
| `O3.giftDisabled` | الهدية منتهية. سجّل «رجع» ولا «شرا». | Cadeau expiré. Notez « Revenu » ou « A acheté ». | Under disabled button |
| `O3.helper` | النتيجة تتسجل بالتاريخ والوقت. تقدر تراجع 5 ثواني. | Le résultat est daté. Annulable pendant 5 secondes. | |
| `O3.lastOutcome` | آخر نتيجة: {outcome} — {time} | Dernier résultat : {outcome} — {time} | |
| `O3.submitting` | جاري التسجيل... | Enregistrement… | |
| `O3.error` | ما قدرناش نسجلو النتيجة. عاود. | Impossible d'enregistrer le résultat. Réessayez. | |
| `O3.offline` | بلا شبكة. رجّع الاتصال باش تسجل النتيجة. | Hors ligne. Rétablissez la connexion pour noter le résultat. | Disabled grid |
| `O5.visitor` | زائر | Visiteur | Status chip |
| `O5.returned` | رجع | Revenu | |
| `O5.bought` | شرا | A acheté | |
| `O5.giftUsed` | استعمل الهدية | Cadeau utilisé | |
| `O5.lost` | ما رجعش | Pas revenu | |
| `O5.noGift` | بلا هدية نشطة | Aucun cadeau actif | |
| `O5.lastContact` | آخر تواصل: {time} | Dernier contact : {time} | |
| `O5.noContact` | ما زال ما تواصلناش. | Pas encore contacté. | |
| `O5.whatsapp` | راسل على واتساب | Écrire sur WhatsApp | 56 outlined |
| `O5.close` | إغلاق | Fermer | |

## 13. Owner — O4 Scan

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `O4.tab` | مسح | Scanner | Tab |
| `O4.title` | امسح QR البطاقة | Scannez le QR de la carte | Overlay |
| `O4.hint` | وجّه الكاميرا لـ QR في بطاقة الزبون. | Pointez la caméra vers le QR de la carte du client. | |
| `O4.torch` | الضو | Torche | 44 icon |
| `O4.close` | إغلاق | Fermer | 44 icon |
| `O4.permissionTitle` | نحتاجو الكاميرا | Caméra nécessaire | |
| `O4.permissionBody` | باش نمسحو QR البطاقة. ما نصوروش ولا نخزنو شي. | Pour scanner le QR de la carte. Aucune photo n'est prise ni stockée. | |
| `O4.allow` | سمح بالكاميرا | Autoriser la caméra | |
| `O4.deniedTitle` | ما قدرناش نفتحو الكاميرا | Impossible d'ouvrir la caméra | |
| `O4.deniedBody` | سمح بالكاميرا من إعدادات المتصفح، ولا استعمل بحث الهاتف. | Autorisez la caméra dans le navigateur, ou utilisez la recherche par téléphone. | |
| `O4.unsupported` | هذا المتصفح ما يدعمش مسح QR. استعمل بحث الهاتف. | Ce navigateur ne scanne pas les QR. Utilisez la recherche par téléphone. | |
| `O4.phoneSearch` | بحث برقم الهاتف | Rechercher par téléphone | 56 fallback |
| `O4.phoneTitle` | بحث برقم الهاتف | Rechercher par téléphone | Search state |
| `O4.phonePlaceholder` | 05 55 12 34 56 ولا آخر 4 أرقام | 05 55 12 34 56 ou les 4 derniers chiffres | |
| `O4.phoneHint` | آخر 4 أرقام يكفيو. | Les 4 derniers chiffres suffisent. | |
| `O4.search` | بحث | Rechercher | |
| `O4.searching` | جاري البحث... | Recherche… | |
| `O4.invalidQr` | هذا ماشي QR بطاقة. | Ce QR n'est pas une carte. | |
| `O4.unknownCard` | ما لقيناش هذي البطاقة. يمكن تحيدت. | Carte introuvable. Elle a peut-être été supprimée. | |
| `O4.notFound` | ما لقيناش بطاقة. خلي الزبون يمسح QR البوستر. | Aucune carte trouvée. Demandez au client de scanner le QR de l'affiche. | |
| `O4.invalidPhone` | رقم الهاتف ماشي صحيح. | Numéro invalide. | |
| `O4.networkError` | ما لقيناش الشبكة. عاود. | Pas de connexion. Réessayez. | |
| `O4.offline` | بلا شبكة. البحث يحتاج اتصال. | Hors ligne. La recherche nécessite une connexion. | |
| `O4.backToCamera` | رجوع للكاميرا | Retour à la caméra | |
| `O4.recorded` | تسجلت. جاهز للزبون التالي. | Noté. Prêt pour le client suivant. | Inline line; no toast |

## 14. Owner — O6 Settings (and subpages)

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `O6.title` | الإعدادات | Réglages | Tab |
| `O6.sectionShop` | المحل | Boutique | |
| `O6.sectionGift` | الهدية | Cadeau | |
| `O6.sectionMessages` | رسائل واتساب | Messages WhatsApp | |
| `O6.sectionPoster` | البوستر | Affiche | |
| `O6.sectionSecurity` | الأمان | Sécurité | |
| `O6.sectionData` | البيانات | Données | |
| `O6.sectionAbout` | حول | À propos | |
| `O6.liveNote` | التعديلات تظهر للزبون فوراً. | Les modifications apparaissent immédiatement aux clients. | 12 px |
| `O6.shopNameAr` | اسم المتجر بالعربية | Nom de la boutique (arabe) | |
| `O6.shopNameFr` | اسم المتجر بالفرنسية | Nom de la boutique (français) | |
| `O6.whatsapp` | رقم واتساب | Numéro WhatsApp | |
| `O6.addressAr` | العنوان بالعربية | Adresse (arabe) | |
| `O6.addressFr` | العنوان بالفرنسية | Adresse (français) | |
| `O6.mapUrl` | رابط الخريطة | Lien carte | Optional |
| `O6.giftNameAr` | اسم الهدية بالعربية | Nom du cadeau (arabe) | |
| `O6.giftNameFr` | اسم الهدية بالفرنسية | Nom du cadeau (français) | |
| `O6.giftDescAr` | وصف قصير بالعربية | Description courte (arabe) | |
| `O6.giftDescFr` | وصف قصير بالفرنسية | Description courte (français) | |
| `O6.giftDescHint` | سطر واحد. بلا أسعار ولا وعود. | Une ligne. Sans prix ni promesses. | |
| `O6.fixed48` | 48 ساعة — ثابتة | 48 h — fixe | |
| `O6.fixed48Body` | الصلاحية ما تتبدلش. الوعد الحقيقي هو 48 ساعة، وما نعاودوش نحسبو. البطاقات اللي صدرت تبقى بنصها القديم. | La durée ne change pas. La promesse est réelle : 48 h, sans remise à zéro. Les cartes déjà émises gardent leur texte. | |
| `O6.templateReminder` | رسالة التذكير | Message de rappel | |
| `O6.templateCheckin` | رسالة المتابعة | Message de suivi | |
| `O6.placeholders` | {name} الاسم · {shop} المحل · {gift} الهدية · {hours} الساعات | {name} nom · {shop} boutique · {gift} cadeau · {hours} heures | Chips |
| `O6.preview` | معاينة | Aperçu | |
| `O6.resetTemplate` | رجّع الافتراضي | Rétablir par défaut | Confirm |
| `O6.resetTemplateTitle` | ترجع الرسالة للنسخة الأصلية؟ | Rétablir le message d'origine ? | |
| `O6.messageHint` | الرسالة تفتح في واتساب. نبعثوهاش وحدنا. | Le message s'ouvre dans WhatsApp. Nous ne l'envoyons pas automatiquement. | |
| `O6.posterTitle` | بوستر واحد | Une affiche | |
| `O6.posterPrint` | اطبع البوستر | Imprimer l'affiche | 56 px |
| `O6.posterHint` | اطبع من المتصفح. استعمل نفس رابط المتجر. QR ما يتبدلش بعد الطباعة. | Imprimez depuis le navigateur. Utilisez l'URL exacte. Le QR ne change plus après impression. | 12 px |
| `O6.currentPin` | رمز PIN الحالي | PIN actuel | |
| `O6.newPin` | رمز PIN الجديد | Nouveau PIN | |
| `O6.confirmPin` | تأكيد رمز PIN | Confirmer le PIN | |
| `O6.changePin` | بدّل PIN | Changer le PIN | |
| `O6.pinChanged` | تبدل PIN. الجلسات والأجهزة القديمة تسدّت. | PIN modifié. Les sessions et appareils précédents sont déconnectés. | |
| `O6.pinFormat` | رمز PIN لازم يكون 4 إلى 6 أرقام. | Le PIN doit contenir 4 à 6 chiffres. | |
| `O6.pinMismatch` | رمز PIN والتأكيد ما يتطابقوش. | Le PIN et sa confirmation ne correspondent pas. | |
| `O6.rememberOn` | هذا الجهاز مذكور 30 يوم | Cet appareil est mémorisé 30 jours | |
| `O6.rememberOff` | هذا الجهاز ما يتذكرش | Cet appareil n'est pas mémorisé | |
| `O6.lockNow` | اقفل الآن | Verrouiller maintenant | |
| `O6.forgetDevice` | انسَ هذا الجهاز | Oublier cet appareil | |
| `O6.forgetTitle` | تنسى هذا الجهاز؟ | Oublier cet appareil ? | |
| `O6.forgetBody` | لازم PIN في المرة الجاية. | Le PIN sera demandé la prochaine fois. | |
| `O6.devicesTitle` | الأجهزة المذكورة | Appareils mémorisés | |
| `O6.revoke` | انزع | Révoquer | |
| `O6.revokeAll` | اخرج من كل الأجهزة | Déconnecter tous les appareils | |
| `O6.revokeAllTitle` | تخرج من كل الأجهزة؟ | Déconnecter tous les appareils ? | |
| `O6.revokeAllBody` | لازم PIN في كل واحد. | Le PIN sera demandé partout. | |
| `O6.deviceLastUsed` | آخر استعمال {time} | Dernière utilisation {time} | |
| `O6.export` | صدّر الزبائن (CSV) | Exporter les clients (CSV) | |
| `O6.exportWarning` | الملف فيه أرقام الزبائن. حافظ عليه. | Le fichier contient des numéros. Gardez-le en sécurité. | |
| `O6.exportDone` | تصدر الملف. | Fichier exporté. | |
| `O6.exportError` | ما قدرناش نصدرو. عاود. | Export impossible. Réessayez. | |
| `O6.deleteCustomer` | احذف زبون | Supprimer un client | |
| `O6.deleteSearch` | رقم الهاتف | Numéro de téléphone | |
| `O6.deleteTitle` | تحذف {name}؟ | Supprimer {name} ? | |
| `O6.deleteBody` | تتمحى البطاقة والهدية والنتائج. ما يمكن الرجوع. العدادات ونسبة الرجوع يتبدلو. | La carte, le cadeau et les résultats seront supprimés. Action irréversible. Les compteurs et le taux de retour changeront. | |
| `O6.deleteConfirm` | احذف نهائياً | Supprimer définitivement | |
| `O6.deleteDone` | تحذف الزبون. | Client supprimé. | |
| `O6.dataNote` | البيانات تبقى عند المتجر. تقدر تصدرها ولا تحذفها في أي وقت. | Les données restent chez la boutique. Vous pouvez les exporter ou les supprimer à tout moment. | |
| `O6.aboutVersion` | النسخة {version} | Version {version} | |
| `O6.poweredBy` | مدعوم من فكرني | Propulsé par Fakarni | |
| `O6.installOwner` | ثبّت تطبيق الفريق | Installer l'app équipe | 56 row → install steps |
| `O6.ownerLanguage` | لغة التطبيق | Langue de l'application | |
| `O6.noPinReset` | PIN ما يتسترجعش من التطبيق. | Le PIN n'est pas récupérable dans l'application. | |

## 15. Owner — O7/O8 Setup (two steps)

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `O7.title` | إعداد المتجر | Configuration de la boutique | |
| `O7.subtitle` | خطوتين، وتبدأ. | Deux étapes, et c'est parti. | |
| `O7.step1` | المحل والأمان | Boutique et sécurité | Progress "1 من 2" |
| `O7.pinHint` | 6 أرقام. ما كانش استرجاع — احفظو في مكان آمن. | 6 chiffres. Pas de récupération — conservez-le en sécurité. | |
| `O7.next` | التالي | Suivant | |
| `O7.cancel` | إلغاء | Annuler | |
| `O8.step2` | الهدية | Cadeau | Progress "2 من 2" |
| `O8.terms` | هدية واحدة لكل زائر، مع أول مرتبة أو سرير، حسب التوفر، وما تتبدلش بالنقود. | Un cadeau par visiteur, avec le premier matelas ou lit, selon disponibilité, non échangeable contre de l'argent. | Fixed text |
| `O8.finish` | ابدأ | Commencer | |
| `O8.finishing` | جاري الإعداد... | Configuration… | |
| `O8.error` | وقع خطأ في الإعداد. عاود. | Erreur de configuration. Réessayez. | |
| `O8.doneHint` | راك جاهز. اطبع البوستر وحطو قدام الباب. | C'est prêt. Imprimez l'affiche et placez-la près de l'entrée. | Inline hint on Today; no toast |
| `O8.showPoster` | ورّي البوستر | Voir l'affiche | Text link |
| `O7.keyInvalidTitle` | رابط الإعداد غير صحيح | Lien de configuration invalide | No form |
| `O7.keyInvalidBody` | هذا الرابط محمي أو انتهى. اطلب الرابط الكامل من مسؤول التطبيق. | Ce lien est protégé ou expiré. Demandez le lien complet à l'administrateur. | |

## 16. Owner — O9 Poster

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `O9.title` | البوستر | Affiche | |
| `O9.print` | اطبع | Imprimer | |
| `O9.headline` | امسح. خذ هديتك 48 ساعة. | Scannez. Recevez votre cadeau 48 h. | Arabic is the print headline |
| `O9.frLine` | Scannez. Recevez votre cadeau 48 h. | — | Small French line on the Arabic poster |
| `O9.step1` | امسح الـQR | Scannez le QR | |
| `O9.step2` | اكتب اسمك ورقمك | Nom et téléphone | |
| `O9.step3` | ورّي البطاقة للفريق | Montrez la carte à l'équipe | |
| `O9.giftLine` | هدية الزيارة: {gift} | Cadeau de visite : {gift} | |
| `O9.conditions` | مع أول مرتبة أو سرير، واحدة لكل زائر، حسب التوفر، ما تتبدلش بالنقود. 48 ساعة. | Avec le premier matelas ou lit, un par visiteur, selon disponibilité, non échangeable. 48 h. | Small print |
| `O9.hint` | اطبع من المتصفح. استعمل نفس رابط المتجر. QR ما يتبدلش بعد الطباعة. | Imprimez depuis le navigateur. Utilisez l'URL exacte. Le QR ne change plus après impression. | |
| `O9.how` | كيفاش نحطو؟ | Où la placer ? | |
| `O9.howBody` | نسخة عند الباب ونسخة عند الكونتوار، في مستوى العين، وبلا شي يغطي الـQR. | Une près de l'entrée, une au comptoir, à hauteur des yeux, sans rien devant le QR. | |
| `O9.loading` | جاري تجهيز البوستر... | Préparation de l'affiche… | |
| `O9.qrError` | ما قدرناش نولدو QR. عاود. | Impossible de générer le QR. Réessayez. | |

## 17. WhatsApp templates and prefill messages

Placeholders: `{name}` customer first name, `{shop}` shop name, `{gift}` gift name, `{hours}` remaining whole hours. Templates are owner-editable in Settings → Messages; prefills are fixed.

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `WA.reminder` | سلام {name}، {shop} هنا. هديتك {gift} باقي لها {hours} ساعة. تحب نعاونك تختار؟ | Bonjour {name}, {shop} ici. Votre cadeau {gift} est réservé encore {hours} h. Puis-je vous aider à choisir ? | Active gift |
| `WA.checkin` | سلام {name}، {shop} هنا. شفت حاجة في المعرض؟ إذا عندك سؤال على المقاس ولا السعر، أنا هنا. | Bonjour {name}, {shop} ici. Quelque chose vous a plu en boutique ? Une question sur la taille ou le prix ? Je suis là. | Gift expired / not returned |
| `WA.customerQuestion` | سلام، عندي سؤال على هدية VIP. | Bonjour, une question sur le cadeau VIP. | C3 prefill |
| `WA.dataRequest` | سلام، بغيت نحيد معلوماتي من بطاقة VIP. الاسم: {name}، الهاتف: {phone}. | Bonjour, je souhaite supprimer mes informations de la carte VIP. Nom : {name}, téléphone : {phone}. | C6 prefill |

No template may contain a discount, a price, a warranty, a medical claim, a fake deadline, a location reference, or a campaign promise. The owner may edit wording but not those constraints (Settings shows a one-line reminder).

## 18. Push notification (one, optional)

| Key | العربية (Darja) | Français | Notes |
| --- | --- | --- | --- |
| `PUSH.expiryTitle` | هديتك باقي لها {hours} ساعة | Votre cadeau expire dans {hours} h | |
| `PUSH.expiryBody` | {name}، هديتك {gift} محجوزة حتى {time}. {shop}. | {name}, votre cadeau {gift} est réservé jusqu'à {time}. {shop}. | |
| `PUSH.permissionDenied` | ما عندناش إذن الإشعارات. | Notifications non autorisées. | Status only, no push |

No marketing push, no daily push, no "come back" automation.

## 19. Error and edge copy (cross-screen)

| Key | العربية (Darja) | Français | Used on |
| --- | --- | --- | --- |
| `ERR.invalidPhone` | أدخل رقم هاتف جزائري صحيح يبدأ بـ 05 أو 06 أو 07. | Entrez un numéro algérien valide en 05, 06 ou 07. | C1, C5 |
| `ERR.rateLimited` | محاولات كثيرة. عاود بعد شوية. | Trop de tentatives. Réessayez dans un instant. | C1, C5 |
| `ERR.cardNotFound` | ما لقيناش بطاقة بهذا الرقم. | Aucune carte avec ce numéro. | C5, O4 |
| `ERR.giftExpired` | فاتت 48 ساعة. الهدية ما بقاتش. | Les 48 h sont passées. Le cadeau n'est plus valable. | C2, O3 |
| `ERR.giftUsed` | الهدية مستعملة. | Cadeau déjà utilisé. | O3/O5 disabled reason |
| `ERR.noCard` | ما عندكش بطاقة على هذا الجهاز. | Aucune carte sur cet appareil. | C2 / claim recovery |
| `ERR.offlineWrite` | بلا شبكة. رجّع الاتصال باش نسجلو. | Hors ligne. Rétablissez la connexion pour enregistrer. | owner writes |
| `ERR.offlineRead` | بلا شبكة. نعرضو آخر تحديث. | Hors ligne. Affichage du dernier chargement. | lists |
| `ERR.sessionExpired` | انتهت الجلسة. أدخل PIN. | Session expirée. Entrez le PIN. | owner |
| `ERR.lockedOut` | محاولات كثيرة. عاود بعد 10 دقائق. | Trop de tentatives. Réessayez dans 10 minutes. | O1 |
| `ERR.wrongPin` | رمز PIN غير صحيح. | Code PIN incorrect. | O1 |
| `ERR.saveFailed` | ما قدرناش نحفظو. عاود. | Impossible d'enregistrer. Réessayez. | settings |
| `ERR.exportFailed` | ما قدرناش نصدرو. عاود. | Export impossible. Réessayez. | data |
| `ERR.deleteFailed` | ما قدرناش نحذفو. عاود. | Suppression impossible. Réessayez. | data |
| `ERR.cameraDenied` | ما قدرناش نفتحو الكاميرا. استعمل بحث الهاتف. | Caméra indisponible. Utilisez la recherche par téléphone. | O4 |
| `ERR.invalidQr` | هذا ماشي QR بطاقة. | Ce QR n'est pas une carte. | O4 |
| `ERR.notFound` | ما لقيناش. | Introuvable. | generic fallback |
| `ERR.tooManyRequests` | محاولات كثيرة. | Trop de requêtes. | API fallback |

## 20. Forbidden language (must never ship)

| Never (AR) | Never (FR) | Why |
| --- | --- | --- |
| خصم، تخفيض، برومو، عرض خاص | remise, promo, réduction | The offer is a bonus, not a discount (ADR 0005) |
| مجاني (بلا شرط) | gratuit (sans condition) | The gift has a purchase + stock condition |
| ضمان، ضمان 10 سنوات، ضمان مدى الحياة | garantie, garantie à vie | No warranty feature or policy supplied |
| يشفي، يعالج، يخلصك من ألم الظهر | guérit, soigne, élimine la douleur | No medical claims |
| تقييم 4.9، +5000 عميل (في هذه النسخة) | note 4.9, +5000 clients (dans cette version) | Proof claims are not shown in the focused build |
| قريب منك، جاي يلقاك، نتبعو موقعك | à proximité, géolocalisation, alerte de passage | No geofencing (PRODUCT-INTENT) |
| Wallet، أبل باي، جوجل باي | Wallet, Apple Pay, Google Pay | No wallet pass |
| ذكي، بالذكاء الاصطناعي، مخصص لك | intelligent, IA, personnalisé | No fake premium/AI language |
| حصري، محدود جداً، آخر فرصة | exclusif, dernière chance | No fake scarcity; the only deadline is the real 48 h |
| أكيد تربح، مضمون | vous gagnerez, garanti | No outcome promises |
| إعلانات لمدة...، حملة تسويقية | campagnes publicitaires | No mass campaigns in v1 |

## 21. Copy consistency notes

- The Arabic offer name stays «ليلة هنية VIP» and the gift name defaults to «وسادة مريحة» (owner-editable). The French offer name stays «Nuit Sereine VIP».
- Arabic uses «بطاقة VIP» for the card and «الهدية» for the 48-hour gift; the glossary's "visitor voucher" is never shown to a customer.
- Owner copy uses «النتيجة» for outcome, «نسبة الرجوع» for return rate, «اليوم» for Today, and the three counter labels «جدد / ينتهي قريباً / بلا متابعة». These match `GLOSSARY.md` plus the focused-build additions; if the glossary is updated, update this deck in the same change.
- The customer tabs are «بطاقتي / هداياك / المحل» (`shared.tabCard` …); the owner tabs are «اليوم / مسح / الإعدادات». The claim ticket and all pushed screens have no tab labels.
- The return-rate label always carries its two facts in the sub-line: the last 30 completed cards and the 48-hour window. A percentage is never shown with fewer than 10 completed cards.
- No toast copy exists: outcomes use «تسجل: …» + «تراجع» in an inline row for 5 s; settings use the inline «تحفظ.». Do not add "تم بنجاح" variants.
- The staff-assisted claim uses the same consent sentence (`C1.consent`) and the same error strings as `C1`; consent is never pre-checked on the owner's phone.
- The customer never sees «زائر» / «visiteur» (a back-office word) except in the Today copy; the card says «عضو» / «membre» if anything.
- No date is written by hand in copy; the UI formats dates in `Africa/Algiers` (`ar-DZ`, `fr-DZ`) with Latin digits. `{date}` in strings is a formatted value, not a literal.
- French `h` for hours: `48 h`, `31 h`, with a non-breaking space. Arabic: «48 ساعة».
- QR, WhatsApp, PIN, CSV, and iOS are Latin tokens in both languages, never transliterated.
- If a string changes, both columns and the blueprint reference change together; a missing French string is a bug, not a fallback.
