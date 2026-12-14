# Copy deck v2 — MyLife VIP / Fakarni

- Status: canonical customer and owner copy for the v2 «نهار» redesign
- Date: 2026-12-11
- Sources: `.agents/product-marketing.md`, `docs/design/PRODUCT-INTENT.md`, `GLOSSARY.md`, `config/shop-defaults.ts`, the approved v2 plan
- Supersedes: `docs/design/v1/COPY.md` (the old campaign-name deck). The old file is kept as history.
- How to use: every string ships from `lib/i18n` (`common.ts`, `customer.ts`, `owner.ts`). No hard-coded Arabic or French in components. Run `tests/copy.test.ts` before merging. When the owner edits an offer field in Settings, the same rules apply to the placeholder text and help copy around it.

## 1. Product truth (do not write past this)

- The customer scans a QR at the counter, enters a **name and phone number**, and gets a digital pass with a QR and a gift reserved for **48 real hours**.
- The gift: **وسادة نوم + دليل عناية + استشارة/تجربة في المعرض** with the **first mattress or bed purchase**, **one per customer**, **subject to stock**, **not exchangeable for cash**. It is a bonus, not a discount.
- The reminder: **one push** (only if installed and allowed) and **one WhatsApp message** (only if the customer consented), before expiry, never in quiet hours (21:00–09:00).
- The customer does not need an account, a password, or an app. The pass opens in the browser; installation is optional.
- The owner is the shop team. The app is used at the counter, one hand, customers waiting.
- The metric is the **48-hour return rate**, gift redemptions, and reminder reach. The app does not measure revenue.

## 2. Voice

**Who is speaking:** the shop team at the counter. Not a brand, not a campaign, not a chatbot.

**Six rules:**
1. **One promise per screen, one primary action.** If there are two, the screen is wrong.
2. **Name the object and the time.** «وسادة», «حتى الخميس 14:30», «باقي 6 ساعات», not «عرض مميز» or «لفترة محدودة».
3. **State the condition next to the claim.** «مع أول مرتبة أو سرير، واحدة لكل زبون، حسب التوفر.»
4. **No defensive framing.** Do not lead with «بدون تخفيض» or «بلا بطاقة بنكية». Say what happens.
5. **Calm, not cold.** No exclamation marks, no begging, no fake urgency. The real 48 hours are the urgency.
6. **The counter test.** Read the line aloud as if the customer is in front of you. If you would not say it, rewrite it.

**Tone by context:**
- **Claim:** calm, specific, one CTA. The offer, the two fields, the consent, the button.
- **Pass:** reassuring. The customer wants to know it is real and until when.
- **Push:** factual, time-bound. No guilt.
- **WhatsApp:** human, two choices, asks for a reply. The shop team is writing.
- **Owner UI:** verbs, not form-speak. «تواصلت؟», «سجّل», «خذا الهدية».
- **Errors:** what happened + the next step. No blame.
- **Privacy:** plain, specific, one real absence.
- **Poster:** three lines, readable at two metres.

## 3. Darja rules

- Algiers usage, not MSA and not Tunisian/Moroccan.
- Latin numerals: **48 ساعة**, **14:30**, **05 55 12 34 56**.
- Use: «تحب», «تقدر», «نستناك», «درك» (sparingly), «واش», «بصح» (sparingly), «غير» (sparingly).
- Avoid: «بإمكانك», «يرجى», «قم بـ», «نحن نقدم», «عملاءنا الكرام», «متاع» (Tunisian), «برشا» (Tunisian), «دابا» (Moroccan), «بزاف» only if it is the natural local word (it usually is not needed).
- No letter-spacing, no uppercase, no forced rhyme, no proverb unless it is the owner's own words.
- Numbers and phone/time are always LTR-isolated.

## 4. French rules

- Written in French, not translated word for word. If the Arabic is Darja, the French is the natural French equivalent, not a calque.
- `vous`, short sentences, no exclamation marks.
- « 48 h », « 14 h 30 », « 05 55 12 34 56 ».
- Avoid literal Arabic formulations: « Sans carte bancaire » as a headline, « Nous vous invitons à », « N'hésitez pas à ».
- One idea per line. The same condition and the same time as the Arabic.

## 5. Claims register

| Claim | Status | Condition in copy |
|---|---|---|
| Gift reserved 48 hours | Confirmed | Real server expiry; no reset. |
| Name + phone only, no account | Confirmed | The claim form is the only input. |
| Gift with first mattress or bed | Confirmed | Must sit next to the offer. |
| One per customer, subject to stock | Confirmed | Must sit next to the offer. |
| Not exchangeable for cash | Confirmed | Terms only. |
| One push + one WhatsApp reminder | Confirmed | Channel and consent named. |
| Quiet hours 21:00–09:00 | Confirmed | Privacy/reminder sheet. |
| Showroom advice / trial | Confirmed | Offer bullet. |
| Deposit 30–50%, balance on delivery | Owner-confirmed only | Hide until `proofConfirmed`; never invent. |
| Free delivery for some wilayas | Owner-confirmed only | Hide until confirmed. |
| 4.9 rating, +5,000 customers | Not confirmed in-app | Never show; no app review feature. |
| Warranty, guarantee, sleep trial, delivery SLA | Not available | Never show. |
| Medical / pain-relief benefit | Not available | Never show. |
| Automatic WhatsApp | Off by default | Never claim until `whatsappCloudEnabled` is on. |
| Wallet, geolocation, SMS, native app | Not possible | Never show. |

## 6. Banned words and AI tells

**Arabic — never ship:** ليلة هنية، تجربة استثنائية، تجربة لا تُنسى، حصري، مميز، راقي، عصري، ذكي، ثوري، اكتشف، استمتع، عيش التجربة، الحل المثالي/الأمثل، بكل سهولة، في لمحة، فرصة لا تعوض، عرض لا يقاوم، لا يفوتك، آخر فرصة، بأفضل سعر، رقم 1، الأفضل في الجزائر، ضمان (unless a real policy), شفاء، علاج، يخلصك من الألم، مجاني (unless it is truly free), عملاءنا الكرام، بإمكانك، يرجى، قم بـ، نحن نقدم، نسعى دائماً، رضاكم يهمنا، متاع، برشا، دابا.

**French — never ship:** Nuit Sereine, exclusif, premium, haut de gamme, solution idéale, découvrez, vivez l'expérience, ne ratez pas, offre exceptionnelle, dernière chance, meilleur prix, n°1, garanti (unless real), guérit, soigne, sans douleur, gratuit (unless true), sans engagement (unless true), nous vous invitons à, n'hésitez pas à.

**Structural tells — never ship:**
- Contrast reveal: «ماشي X، راهو Y» / « Ce n'est pas X, c'est Y. »
- Negation list: «بلا X، بلا Y، بلا Z» / « Sans X, sans Y, sans Z. »
- Self-answered question: «النتيجة؟ ...» / « Le résultat ? ... »
- Trailing pile-on: a claim followed by three extra clauses.
- Em dash in a headline, subhead, push title/body, or CTA.
- Exclamation mark anywhere.
- Three-item list on every screen (one list per screen is enough).
- Stock opener: «في عالم اليوم...», « Dans un monde... ».
- Tidy closer / wisdom line: «ارتاح», « Tout est dit. »

## 7. Customer copy

### 7.1 Claim — `/{locale}/claim`

| Key | العربية | Français |
|---|---|---|
| `claim.eyebrow` | ماي لايف ماتريس، الشراقة | MyLifeMattress, Chéraga |
| `claim.h1` | هديتك محجوزة 48 ساعة | Votre cadeau est réservé 48 h |
| `claim.sub` | وسادة نوم ودليل عناية مع أول مرتبة أو سرير. الاسم ورقم الهاتف، وتبقى محجوزة باسمك 48 ساعة. | Un oreiller de nuit et un guide d'entretien avec votre premier matelas ou lit. Votre nom et votre numéro suffisent. Le cadeau reste réservé 48 h. |
| `claim.name` | الاسم | Nom |
| `claim.phone` | رقم الهاتف | Téléphone |
| `claim.phonePlaceholder` | 05 55 12 34 56 | 05 55 12 34 56 |
| `claim.phoneHelp` | الرقم اللي نتواصلو معاك عليه. | Le numéro sur lequel nous vous contactons. |
| `claim.consent` | نبعثلك تذكير واحد على واتساب قبل ما تنتهي الهدية. تقدر توقفو وقت ما تحب. | Un rappel WhatsApp avant la fin de votre cadeau. Vous pouvez l'arrêter à tout moment. |
| `claim.cta` | احجز هديتي | Réserver mon cadeau |
| `claim.pending` | جاري الحجز… | Réservation… |
| `claim.micro` | الاسم ورقم الهاتف. البطاقة تبقى في هاتفك. | Votre nom et votre numéro. La carte reste sur votre téléphone. |
| `claim.whatYouGet` | وش تحصل | Ce que vous recevez |
| `claim.bullet1` | وسادة نوم مع أول مرتبة أو سرير. | Un oreiller de nuit avec votre premier matelas ou lit. |
| `claim.bullet2` | دليل عناية بالمرتبة. | Un guide d'entretien du matelas. |
| `claim.bullet3` | استشارة وتجربة في المعرض. | Conseil et essai en showroom. |
| `claim.conditions` | واحدة لكل زبون، حسب التوفر. الحجز 48 ساعة. ما تت بدلش بالنقود. | Une par client, selon disponibilité. Réservation 48 h. Non échangeable contre de l'argent. |
| `claim.termsLink` | شروط الهدية | Conditions du cadeau |
| `claim.privacyLink` | الخصوصية | Confidentialité |
| `claim.haveCard` | عندك بطاقة؟ | Vous avez déjà une carte ? |
| `claim.recover` | رجّعها | La retrouver |
| `claim.errName` | اكتب اسمك. | Entrez votre nom. |
| `claim.errPhone` | الرقم لازم يبدا بـ 05 ولا 06 ولا 07. | Le numéro doit commencer par 05, 06 ou 07. |
| `claim.errFailed` | ما قدرناش نحجز. عاود جرّب. | La réservation n'a pas abouti. Réessayez. |
| `claim.errRate` | جربتي بزاف. عاود بعد {minutes} دقيقة. | Trop de tentatives. Réessayez dans {minutes} min. |
| `claim.errOffline` | بلا شبكة. عاود كي ترجع. | Hors ligne. Réessayez au retour du réseau. |
| `claim.title` | بطاقتك | Votre carte |

### 7.2 Pass — `/{locale}/card/[token]`

| Key | العربية | Français |
|---|---|---|
| `pass.navTitle` | بطاقتك | Votre carte |
| `pass.welcome` | تم. هديتك محجوزة. | C'est fait. Votre cadeau est réservé. |
| `pass.nameLabel` | الاسم | Nom |
| `pass.phoneLabel` | الهاتف | Téléphone |
| `pass.expiryAbsolute` | حتى {day} {time} | Jusqu'au {day} {time} |
| `pass.expiryToday` | حتى اليوم {time} | Jusqu'à {time} aujourd'hui |
| `pass.expiryTomorrow` | حتى غداً {time} | Jusqu'à {time} demain |
| `pass.remaining` | باقي {hours} ساعة | Encore {hours} h |
| `pass.remainingLessThanHour` | باقي أقل من ساعة | Moins d'une heure |
| `pass.expired` | انتهت مدة الحجز | Réservation terminée |
| `pass.used` | استعملت هديتك | Cadeau utilisé |
| `pass.qrCaption` | ورّي هاد الـQR في الكاشير. | Montrez ce QR à la caisse. |
| `pass.giftLabel` | هديتك | Votre cadeau |
| `pass.primary` | راسل المتجر | Écrire à la boutique |
| `pass.giftRow` | شوف الهدية | Voir le cadeau |
| `pass.reminderRow` | ذكّرني قبل ما تنتهي | Me rappeler avant la fin |
| `pass.reminderOn` | التذكير مفعّل | Rappel activé |
| `pass.installRow` | زيدها للشاشة الرئيسية | Ajouter à l'écran d'accueil |
| `pass.promiseRow` | قولنا وقتاش تجي | Dites-nous quand vous venez |
| `pass.promiseToday` | وعدك: اليوم {time} | Votre rendez-vous : aujourd'hui {time} |
| `pass.promiseTomorrow` | وعدك: غداً {time} | Votre rendez-vous : demain {time} |
| `pass.promiseChange` | بدّل | Modifier |
| `pass.promiseNone` | ما عندك وعد. | Aucun rendez-vous. |
| `pass.promiseOptionToday` | اليوم {time} | Aujourd'hui {time} |
| `pass.promiseOptionTomorrow` | غداً {time} | Demain {time} |
| `pass.promiseOptionFlexible` | وقت مفتوح | Horaire libre |
| `pass.promiseFlexible` | وعدك: وقت مفتوح | Votre rendez-vous : horaire libre |
| `pass.whatsappText` | سلام {shop}، عندي بطاقة من المتجر. نحب نسقسي على هديتي. | Bonjour {shop}, j'ai une carte de la boutique. Je voudrais un renseignement sur mon cadeau. |
| `pass.privacyRow` | الخصوصية | Confidentialité |
| `pass.offline` | بلا شبكة. آخر تحديث {time}. | Hors ligne. Dernière mise à jour {time}. |
| `pass.usedNote` | الـQR يبقى بطاقتك في المحل. | Le QR reste votre carte en boutique. |
| `pass.expiredNote` | البطاقة تبقى معاك. تقدر تحجز هدية جديدة كي تحب. | Votre carte reste. Vous pouvez réserver un nouveau cadeau quand vous voulez. |
| `pass.title` | بطاقتك | Votre carte |

**Pluralization for `pass.remaining` / push titles:**
- 1: «باقي ساعة» / « Encore 1 h »
- 2: «باقي ساعتين» / « Encore 2 h »
- 3–10: «باقي {n} ساعات» / « Encore {n} h »
- 11+: «باقي {n} ساعة» / « Encore {n} h »

### 7.3 Gift — `/{locale}/card/[token]/gift`

| Key | العربية | Français |
|---|---|---|
| `gift.navTitle` | هديتك | Votre cadeau |
| `gift.h1` | {giftName} | {giftName} |
| `gift.expiry` | محجوزة حتى {expiry} | Réservé jusqu'à {expiry} |
| `gift.included` | وش داخل | Ce qui est inclus |
| `gift.bullet1` | وسادة نوم مع أول مرتبة أو سرير. | Un oreiller de nuit avec votre premier matelas ou lit. |
| `gift.bullet2` | دليل عناية بالمرتبة. | Un guide d'entretien du matelas. |
| `gift.bullet3` | استشارة وتجربة في المعرض. | Conseil et essai en showroom. |
| `gift.howToUse` | كيفاش تستعملها | Comment l'utiliser |
| `gift.step1` | وقّف على الكاشير. | Passez à la caisse. |
| `gift.step2` | ورّي الـQR. | Montrez le QR. |
| `gift.step3` | الفريق يسجّل الهدية. | L'équipe enregistre le cadeau. |
| `gift.conditionsTitle` | الشروط | Conditions |
| `gift.conditions` | واحدة لكل زبون، مع أول مرتبة أو سرير، حسب التوفر. ما تت بدلش بالنقود. الحجز صالح 48 ساعة. | Une par client, avec le premier matelas ou lit, selon disponibilité. Non échangeable contre de l'argent. Réservation valable 48 h. |
| `gift.primary` | راسل المتجر | Écrire à la boutique |
| `gift.used` | استعملت هديتك. | Cadeau utilisé. |
| `gift.expired` | انتهت مدة الحجز. البطاقة تبقى معاك. | La réservation est terminée. Votre carte reste. |

### 7.4 Reminder sheet (overlay)

| Key | العربية | Français |
|---|---|---|
| `reminder.title` | ذكّرني قبل ما تنتهي | Me rappeler avant la fin |
| `reminder.body` | إشعار واحد قبل 12 ساعة من نهاية الهدية. بلا إعلانات. | Une notification 12 h avant la fin. Aucune publicité. |
| `reminder.cta` | فعّل التذكير | Activer le rappel |
| `reminder.enabled` | التذكير مفعّل | Rappel activé |
| `reminder.disable` | وقّفو | Désactiver |
| `reminder.ios` | على iPhone، زيد البطاقة للشاشة الرئيسية باش يخدم التذكير. | Sur iPhone, ajoutez la carte à l'écran d'accueil pour activer le rappel. |
| `reminder.iosCta` | كيفاش نزيدها | Comment l'ajouter |
| `reminder.denied` | الإشعارات ممنوعين. بدّلهم من إعدادات المتصفح، ولا راسلنا على واتساب. | Notifications bloquées. Autorisez-les dans le navigateur, ou écrivez-nous sur WhatsApp. |
| `reminder.unsupported` | هذا المتصفح ما يدعمش الإشعارات. راسلنا على واتساب. | Ce navigateur ne prend pas en charge les notifications. Écrivez-nous sur WhatsApp. |
| `reminder.whatsappCta` | راسلنا على واتساب | Écrivez-nous sur WhatsApp |
| `reminder.error` | ما قدرناش نفعّلو. عاود. | L'activation n'a pas abouti. Réessayez. |
| `reminder.later` | من بعد | Plus tard |

### 7.5 Install sheet (overlay)

| Key | العربية | Français |
|---|---|---|
| `install.title` | البطاقة في جيبك | Votre carte à portée de main |
| `install.body` | تلقاها بسرعة، وتخدم بلا شبكة. | Accès rapide, fonctionne hors ligne. |
| `install.android` | ثبّت | Installer |
| `install.ios1` | اضغط على المشاركة. | Appuyez sur Partager. |
| `install.ios2` | اختار «إضافة إلى الشاشة الرئيسية». | Choisissez « Sur l'écran d'accueil ». |
| `install.ios3` | افتحها من الأيقونة. | Ouvrez-la depuis l'icône. |
| `install.inApp` | افتح في Safari ولا Chrome. | Ouvrez dans Safari ou Chrome. |
| `install.copyLink` | انسخ الرابط | Copier le lien |
| `install.copied` | تنسخ. | Copié. |
| `install.later` | من بعد | Plus tard |
| `install.why` | علاش؟ | Pourquoi ? |
| `install.whyBody` | باش تلقى البطاقة بسرعة وتخدم بلا شبكة. | Pour retrouver votre carte rapidement et hors ligne. |

### 7.6 Recover — `/{locale}/recover`

| Key | العربية | Français |
|---|---|---|
| `recover.title` | رجّع بطاقتك | Retrouver ma carte |
| `recover.sub` | اكتب الرقم اللي سجلت بيه. بلا كود SMS. | Entrez le numéro utilisé. Pas de code SMS. |
| `recover.phone` | رقم الهاتف | Téléphone |
| `recover.cta` | افتح بطاقتي | Ouvrir ma carte |
| `recover.pending` | نقلبو… | Recherche… |
| `recover.notFound` | ما لقيناش بطاقة بهذا الرقم. تقدر تحجز وحدة جديدة. | Aucune carte avec ce numéro. Vous pouvez en créer une. |
| `recover.rate` | جربتي بزاف. عاود بعد {minutes} دقيقة. | Trop de tentatives. Réessayez dans {minutes} min. |
| `recover.newCard` | احجز بطاقة جديدة | Créer une carte |
| `recover.note` | الدخول برقم الهاتف فقط، بلا كود SMS. | L'accès se fait avec votre numéro, sans code SMS. |
| `recover.errPhone` | الرقم لازم يبدا بـ 05 ولا 06 ولا 07. | Le numéro doit commencer par 05, 06 ou 07. |

### 7.7 Privacy — `/{locale}/privacy`

| Key | العربية | Français |
|---|---|---|
| `privacy.title` | الخصوصية | Confidentialité |
| `privacy.intro` | نحفظو اسمك، رقم هاتفك، حالة الهدية، والمواعيد اللي سجلتها. | Nous gardons votre nom, votre numéro, l'état du cadeau et les rendez-vous que vous avez pris. |
| `privacy.notTracking` | ما نتبعوش موقعك. | Nous ne suivons pas votre position. |
| `privacy.whyTitle` | علاش | Pourquoi |
| `privacy.why` | باش نلقاو بطاقتك، ونذكروك قبل ما تنتهي الهدية. | Pour retrouver votre carte et vous rappeler avant la fin du cadeau. |
| `privacy.whoTitle` | شكون يشوفها | Qui la voit |
| `privacy.who` | الفريق في المحل. | L'équipe de la boutique. |
| `privacy.rightsTitle` | حقوقك | Vos droits |
| `privacy.rights` | تقدر تطلب نسخة من معلوماتك، ولا تحيّد البطاقة من هذا الهاتف، ولا تطلب حذف معلوماتك. | Vous pouvez demander une copie de vos informations, retirer la carte de ce téléphone, ou demander leur suppression. |
| `privacy.clearTitle` | حيّد البطاقة من هذا الهاتف | Retirer la carte de ce téléphone |
| `privacy.clearBody` | الهدية تبقى محجوزة. ترجعها برقم هاتفك. | Le cadeau reste réservé. Retrouvez-le avec votre numéro. |
| `privacy.clearCta` | حيّد البطاقة | Retirer la carte |
| `privacy.deleteCta` | اطلب حذف معلوماتك | Demander la suppression |
| `privacy.deleteMessage` | سلام، نحب نحذف معلوماتي من بطاقة VIP. | Bonjour, je souhaite supprimer mes informations de la carte VIP. |
| `privacy.ownerLink` | دخول الفريق | Accès équipe |
| `privacy.back` | رجوع | Retour |

### 7.8 Error and offline surface (one component)

| Key | العربية | Français |
|---|---|---|
| `error.cardGone` | هذي البطاقة ما عندهاش وجود. | Cette carte n'existe plus. |
| `error.cardGoneBody` | تقدر تحجز بطاقة جديدة، ولا تراسل المتجر. | Vous pouvez créer une nouvelle carte ou écrire à la boutique. |
| `error.notFound` | الصفحة ما كانتش. | Page introuvable. |
| `error.offline` | بلا شبكة. عاود كي ترجع. | Hors ligne. Réessayez au retour du réseau. |
| `error.generic` | ما قدرناش. عاود جرّب. | Ça n'a pas marché. Réessayez. |
| `error.session` | انتهت الجلسة. دخّل وعاود. | Session expirée. Reconnectez-vous. |
| `error.retry` | عاود | Réessayer |
| `error.home` | البطاقة | Ma carte |
| `error.shop` | المتجر | Boutique |

## 8. Notifications

### 8.1 Push — T−12h

| Key | العربية | Français |
|---|---|---|
| `push.expiry.title` | باقي {hours} على هديتك | Votre cadeau expire dans {hours} h |
| `push.expiry.body` | {name}، هديتك محجوزة حتى {expiry}. {shop}. | {name}, votre cadeau est réservé jusqu'à {expiry}. {shop}. |
| `push.promise.title` | وعدك بعد {minutes} دقيقة | Votre rendez-vous dans {minutes} min |
| `push.promise.body` | {name}، وعدك اليوم {time}. {shop}. | {name}, votre rendez-vous aujourd'hui à {time}. {shop}. |

- `{hours}` uses the pluralization rule above.
- `{expiry}` is the absolute expiry: «اليوم 14:30», «غداً 14:30», or «الخميس 14:30».
- Push title ≤45 characters; body ≤120 characters.
- No emoji, no exclamation, no brand slogan.

### 8.2 WhatsApp — T−6h (manual by default, Cloud when enabled)

**Expiry today:**

> سلام {name}، {shop} هنا. هديتك محجوزة حتى {time}، وباقي {hours}. تحب تجي اليوم قبل {time}؟ إذا ما حبيتش، اكتب «توقف».

> Bonjour {name}, {shop}. Votre cadeau est réservé jusqu'à {time}, encore {hours}. Vous venez aujourd'hui avant {time} ? Pour arrêter, répondez « STOP ».

**Expiry tomorrow:**

> سلام {name}، {shop} هنا. هديتك محجوزة حتى {time}، وباقي {hours}. تحب تجي اليوم ولا غدوة؟ إذا ما حبيتش، اكتب «توقف».

> Bonjour {name}, {shop}. Votre cadeau est réservé jusqu'à {time}, encore {hours}. Vous venez aujourd'hui ou demain ? Pour arrêter, répondez « STOP ».

**Promise reminder:**

> سلام {name}، وعدك اليوم {time}. نستناك في {shop}.

> Bonjour {name}, votre rendez-vous aujourd'hui à {time}. Nous vous attendons chez {shop}.

**Owner follow-up (from the queue, not the automated reminder):**

> سلام {name}، {shop} هنا. هديتك محجوزة حتى {time}. تحب نعاونك تختار؟

> Bonjour {name}, {shop}. Votre cadeau est réservé jusqu'à {time}. Puis-je vous aider à choisir ?

- The manual message is sent by the owner. Copy must never say «أوتوماتيك» or «توصلك رسالة» while the Cloud flag is off.
- The Cloud template uses the same body with `{name}`, `{shop}`, `{time}`, `{hours}` parameters.
- WhatsApp length ≤320 characters; keep the stop line only in the first reminder.
- No link preview bait, no discount, no pressure.

## 9. Owner copy

### 9.1 Today — `/{locale}/admin`

| Key | العربية | Français |
|---|---|---|
| `today.title` | اليوم | Aujourd'hui |
| `today.date` | {weekday} {day} {month} | {weekday} {day} {month} |
| `today.visitorsToday` | زوار اليوم: {n} | Visiteurs aujourd'hui : {n} |
| `today.nextLabel` | التالي | À faire maintenant |
| `today.reason.expiring` | هدية تنتهي بعد {hours} | Cadeau expire dans {hours} |
| `today.reason.promise` | وعد اليوم {time} | Rendez-vous aujourd'hui à {time} |
| `today.reason.notContacted` | ما تواصلناش معاه | Pas encore contacté |
| `today.reason.buyer` | شرا قبل | A déjà acheté |
| `today.action.whatsapp` | واتساب | WhatsApp |
| `today.action.record` | سجّل | Enregistrer |
| `today.strip.expiring` | تنتهي قريباً | Expire bientôt |
| `today.strip.notContacted` | ما تواصلناش | Pas encore contactés |
| `today.strip.promises` | وعود اليوم | Rendez-vous du jour |
| `today.arrived` | وصلو اليوم | Venus aujourd'hui |
| `today.latest` | آخر النتائج | Derniers résultats |
| `today.empty` | ما كانش زوار اليوم. | Aucun visiteur aujourd'hui. |
| `today.emptyPrimary` | زيد زائر | Ajouter un visiteur |
| `today.emptySecondary` | البوستر | Affiche |
| `today.allDone` | كلش متابع. | Tout est suivi. |
| `today.offline` | بلا شبكة. آخر نسخة {time}. | Hors ligne. Dernière version {time}. |
| `today.print` | اطبع البوستر | Imprimer l'affiche |
| `today.rate` | آخر 30 زائر مكملين: {returned} رجعو ({rate}%) | 30 derniers visiteurs (48 h) : {returned} retours ({rate} %) |
| `today.collecting` | نجمعو. باقي {remaining} زائر | En collecte. Encore {remaining} visiteurs |
| `today.rateCompanion` | منهم {giftUsed} خذاو الهدية. {returnedToday} رجعو اليوم. | Dont {giftUsed} cadeaux utilisés. {returnedToday} retours aujourd'hui. |

### 9.2 Queue — `/{locale}/admin/queue`

| Key | العربية | Français |
|---|---|---|
| `queue.title` | المتابعة | Relances |
| `queue.count` | {n} يستناو | {n} à relancer |
| `queue.hint` | واحد واحد. | Un par un. |
| `queue.segment.expiring` | تنتهي قريباً | Expire bientôt |
| `queue.segment.notContacted` | ما تواصلناش | Pas encore contactés |
| `queue.segment.promises` | وعود | Rendez-vous |
| `queue.segment.reminders` | تذكيرات | Rappels |
| `queue.why` | علاش هو هنا | Pourquoi il est là |
| `queue.lastContact` | آخر تواصل | Dernier contact |
| `queue.noContact` | ما تواصلناش. | Pas encore contacté. |
| `queue.gift` | الهدية | Le cadeau |
| `queue.promise` | الوعد | Le rendez-vous |
| `queue.note` | ملاحظة | Note |
| `queue.whatsapp` | واتساب | WhatsApp |
| `queue.next` | التالي | Suivant |
| `queue.noConsent` | بلا إذن واتساب. | Pas de consentement WhatsApp. |
| `queue.confirmQuestion` | تواصلت مع {name}؟ | Message envoyé à {name} ? |
| `queue.confirmYes` | إيه | Oui |
| `queue.confirmNo` | لا | Non |
| `queue.empty` | ما كانش واحد يستنى. | Personne à relancer. |
| `queue.done` | كلش متابع. | Tout est suivi. |
| `queue.variant.reminder` | تذكير | Rappel |
| `queue.variant.promise` | وعد | Rendez-vous |
| `queue.variant.followUp` | متابعة | Suivi |
| `queue.openWhatsapp` | افتح واتساب | Ouvrir WhatsApp |
| `queue.remindersManual` | انسخ الرسالة وابعتها من واتساب. | Copiez le message et envoyez-le depuis WhatsApp. |
| `queue.remindersUnavailable` | التذكير ماشي مفعّل. ابعثها بيدك من واتساب. | Le rappel n'est pas activé. Envoyez-le vous-même depuis WhatsApp. |
| `queue.copy` | انسخ | Copier |
| `queue.copied` | تنسخ. | Copié. |
| `queue.sent` | تسجّل. | Enregistré. |
| `queue.error` | ما تسجلش. عاود. | Non enregistré. Réessayez. |

### 9.3 Scan — `/{locale}/admin/scan`

| Key | العربية | Français |
|---|---|---|
| `scan.title` | المسح | Scanner |
| `scan.close` | سدّ | Fermer |
| `scan.torch` | الضوء | Lampe |
| `scan.manual` | بحث بالرقم | Chercher par numéro |
| `scan.aim` | وجّه الكاميرا لـ QR البطاقة. | Visez le QR de la carte. |
| `scan.permission` | لازم تسمح بالكاميرا باش تمسح البطاقات. | Autorisez la caméra pour scanner les cartes. |
| `scan.openSettings` | افتح الإعدادات | Ouvrir les réglages |
| `scan.notFound` | ما لقيناش هذي البطاقة. جرّب بالرقم. | Carte introuvable. Essayez par numéro. |
| `scan.invalid` | هذا ماشي QR بطاقة. | Ce n'est pas un QR de carte. |
| `scan.duplicate` | هذي البطاقة تسجلت درك. | Carte déjà scannée. |
| `scan.error` | ما قدرناش نقراو البطاقة. عاود. | Impossible de lire la carte. Réessayez. |
| `scan.searchTitle` | بحث بالرقم | Chercher par numéro |
| `scan.searchPlaceholder` | 05 55 12 34 56 | 05 55 12 34 56 |
| `scan.searchEmpty` | ما لقيناش زائر بهذا الرقم. | Aucun visiteur avec ce numéro. |
| `sheet.gift` | الهدية | Le cadeau |
| `sheet.giftRemaining` | باقي {hours} | Encore {hours} |
| `sheet.giftExpired` | انتهت | Terminée |
| `sheet.giftUsed` | استعملت | Utilisée |
| `sheet.promise` | الوعد | Le rendez-vous |
| `sheet.lastOutcome` | آخر نتيجة | Dernier résultat |
| `sheet.note` | ملاحظة | Note |
| `sheet.openCard` | افتح البطاقة | Ouvrir la carte |
| `sheet.notHim` | ماشي هو؟ | Ce n'est pas lui ? |
| `sheet.delete` | حيّد الزائر | Supprimer le visiteur |
| `sheet.deleteConfirm` | تحيّد الزائر؟ ما تقدرش ترجعو. | Supprimer ce visiteur ? Action définitive. |
| `sheet.close` | سدّ | Fermer |
| `outcome.gift` | خذا الهدية | Cadeau remis |
| `outcome.returned` | رجع | Revenu |
| `outcome.bought` | شرا | A acheté |
| `outcome.lost` | ما رجعش | Pas revenu |
| `outcome.confirmGift` | تسجّل الهدية؟ | Enregistrer le cadeau ? |
| `outcome.confirmLost` | تسجّل «ما رجعش»؟ | Enregistrer « pas revenu » ? |
| `outcome.saved` | تسجّل. | Enregistré. |
| `outcome.undo` | تراجع | Annuler |
| `outcome.error` | ما تسجلش. عاود. | Non enregistré. Réessayez. |

### 9.4 Visitors — `/{locale}/admin/visitors`

| Key | العربية | Français |
|---|---|---|
| `visitors.title` | الزوار | Visiteurs |
| `visitors.search` | بحث | Rechercher |
| `visitors.searchPlaceholder` | الاسم أو الهاتف | Nom ou téléphone |
| `visitors.clear` | امسح | Effacer |
| `visitors.filter.all` | الكل | Tous |
| `visitors.filter.returned` | رجعو | Revenus |
| `visitors.filter.bought` | شراو | Ont acheté |
| `visitors.filter.lost` | ما رجعوش | Pas revenus |
| `visitors.count` | {n} زائر | {n} visiteurs |
| `visitors.empty` | ما لقيناش زوار. | Aucun visiteur trouvé. |
| `visitors.reset` | امسح البحث | Effacer la recherche |
| `visitors.loadMore` | زيد | Afficher plus |
| `visitors.sheetTitle` | الملف | Fiche |
| `visitors.export` | حمّل الزوار CSV | Télécharger les visiteurs (CSV) |

**Visitor count:** 1 زائر, 2 زائرين, 3–10 زوار, 11+ زائر. French: 1 visiteur, 2 visiteurs, etc. Use `formatVisitors(locale, n)`.

### 9.5 Settings — `/{locale}/admin/settings`

| Key | العربية | Français |
|---|---|---|
| `settings.title` | الإعدادات | Réglages |
| `settings.sections.appearance` | المظهر | Apparence |
| `settings.theme.label` | المظهر | Apparence |
| `settings.theme.system` | النظام | Système |
| `settings.theme.light` | فاتح | Clair |
| `settings.theme.dark` | داكن | Sombre |
| `settings.shop` | المتجر | Boutique |
| `settings.gift` | الهدية والتذكير | Cadeau et rappels |
| `settings.security` | الأمان | Sécurité |
| `settings.data` | البيانات | Données |
| `settings.poster` | البوستر | Affiche |
| `settings.about` | حول التطبيق | À propos |
| `settings.save` | حفظ | Enregistrer |
| `settings.saved` | تحفظ. | Enregistré. |
| `settings.unsaved` | عندك تبديل ما تحفظش. | Modifications non enregistrées. |
| `settings.error` | ما تحفظش. عاود. | Non enregistré. Réessayez. |
| `settings.offline` | بلا شبكة. ما تقدرش تحفظ. | Hors ligne. Enregistrement impossible. |
| `settings.shop.name` | اسم المتجر | Nom de la boutique |
| `settings.shop.address` | العنوان | Adresse |
| `settings.shop.phone` | الهاتف | Téléphone |
| `settings.shop.whatsapp` | واتساب | WhatsApp |
| `settings.shop.map` | رابط الخريطة | Lien de la carte |
| `settings.gift.name` | اسم الهدية | Nom du cadeau |
| `settings.gift.offerTitle` | عنوان العرض | Titre de l'offre |
| `settings.gift.subtitle` | الوصف | Description |
| `settings.gift.terms` | الشروط | Conditions |
| `settings.gift.duration` | مدة الهدية | Durée du cadeau |
| `settings.gift.durationValue` | 48 ساعة | 48 h |
| `settings.gift.durationFixed` | ثابتة في هذا الإصدار. | Fixe dans cette version. |
| `settings.reminder.push` | إشعار | Notification |
| `settings.reminder.whatsapp` | واتساب | WhatsApp |
| `settings.reminder.lead` | قبل 12 ساعة | 12 h avant |
| `settings.reminder.quiet` | ساعات الهدوء 21:00–09:00 | Heures calmes 21 h–9 h |
| `settings.security.pin` | الرمز | Code |
| `settings.security.change` | بدّل الرمز | Changer le code |
| `settings.security.current` | الرمز الحالي | Code actuel |
| `settings.security.new` | الرمز الجديد | Nouveau code |
| `settings.security.confirm` | أعد الرمز الجديد | Confirmez le nouveau code |
| `settings.security.hint` | 6 أرقام. الاسترجاع عبر الدعم. | 6 chiffres. Récupération via le support. |
| `settings.security.lock` | اقفل درك | Verrouiller maintenant |
| `settings.data.export` | حمّل الزوار CSV | Télécharger les visiteurs (CSV) |
| `settings.data.delete` | حذف زائر | Supprimer un visiteur |
| `settings.data.privacy` | الخصوصية | Confidentialité |
| `settings.poster.format` | المقاس | Format |
| `settings.poster.print` | اطبع | Imprimer |
| `settings.poster.hint` | اختار A4، الحجم 100%، صفحة وحدة. | Choisissez A4, taille 100 %, une page. |
| `settings.poster.test` | جرّب تمسح قبل ما تلصق. | Testez le scan avant de coller. |
| `settings.about.version` | النسخة {version} | Version {version} |
| `settings.about.privacy` | الخصوصية | Confidentialité |
| `settings.about.terms` | الشروط | Conditions |

### 9.6 Login and lock

| Key | العربية | Français |
|---|---|---|
| `lock.title` | قفل المتجر | Boutique verrouillée |
| `lock.sub` | دخّل الرمز باش تفتح. | Entrez le code pour ouvrir. |
| `lock.reason.background` | تقفل بعد 5 دقائق في الخلفية. | Verrouillé après 5 min en arrière-plan. |
| `lock.reason.idle` | تقفل بعد 15 دقيقة بلا حركة. | Verrouillé après 15 min d'inactivité. |
| `lock.reason.cold` | دخّل الرمز باش تفتح. | Entrez le code pour ouvrir. |
| `lock.reason.manual` | قفلتها بيدك. | Verrouillé manuellement. |
| `lock.reason.changed` | بدّلتي الرمز. دخّل من جديد. | Code modifié. Reconnectez-vous. |
| `lock.code` | الرمز | Code |
| `lock.cta` | دخول | Ouvrir |
| `lock.wrong` | الرمز ماشي صحيح. باقي {n} محاولات. | Code incorrect. {n} essais restants. |
| `lock.rate` | جربتي بزاف. عاود بعد {minutes} دقيقة. | Trop d'essais. Réessayez dans {minutes} min. |
| `lock.forgot` | نسيت الرمز؟ | Code oublié ? |
| `lock.noRecovery` | ما كانش استرجاع من التطبيق. تواصل مع صاحب المتجر. | Aucune récupération dans l'app. Contactez le propriétaire. |
| `lock.offline` | التحقق يحتاج شبكة. | La vérification nécessite une connexion. |
| `login.title` | دخول الفريق | Accès équipe |
| `login.sub` | الرمز اللي دخلتو في الإعداد. | Le code défini lors de la configuration. |
| `login.cta` | دخول | Ouvrir |
| `login.rate` | جربتي بزاف. عاود بعد {minutes} دقيقة. | Trop d'essais. Réessayez dans {minutes} min. |

### 9.7 Setup — `/{locale}/setup`

| Key | العربية | Français |
|---|---|---|
| `setup.title` | إعداد المتجر | Configurer la boutique |
| `setup.sub` | خطوتين وتبدا. | Deux étapes et c'est prêt. |
| `setup.step1` | المتجر | Boutique |
| `setup.step2` | الهدية | Cadeau |
| `setup.stepLabel` | {current} من {total} | {current} sur {total} |
| `setup.next` | التالي | Suivant |
| `setup.back` | رجوع | Retour |
| `setup.start` | ابدا | Commencer |
| `setup.pin` | رمز المتجر (6 أرقام) | Code de la boutique (6 chiffres) |
| `setup.pinConfirm` | أعد الرمز | Confirmez le code |
| `setup.pinWarning` | 6 أرقام. ما كانش استرجاع. | 6 chiffres. Aucune récupération. |
| `setup.pinAck` | فهمت، حفظتو | Compris, je l'ai noté |
| `setup.errPin` | الرمز لازم يكون 6 أرقام. | Le code doit contenir 6 chiffres. |
| `setup.errPinMatch` | الرمزان ماشي كيف كيف. | Les deux codes ne correspondent pas. |
| `setup.errAck` | لازم تأكد بلي حفظت الرمز. | Confirmez que vous avez noté le code. |
| `setup.errFailed` | ما قدرناش نكملو. عاود. | La configuration n'a pas abouti. Réessayez. |
| `setup.finish` | المتجر واجد. | La boutique est prête. |
| `setup.finishHint` | اطبع البوستر وحطو قدام الباب. | Imprimez l'affiche et placez-la à l'entrée. |

### 9.8 Poster

| Key | العربية | Français |
|---|---|---|
| `poster.h1` | هديتك محجوزة 48 ساعة | Votre cadeau est réservé 48 h |
| `poster.sub` | امسح الـQR، سجّل اسمك ورقم هاتفك. | Scannez le QR, entrez votre nom et votre numéro. |
| `poster.gift` | وسادة نوم ودليل عناية مع أول مرتبة أو سرير. | Un oreiller de nuit et un guide d'entretien avec votre premier matelas ou lit. |
| `poster.terms` | واحدة لكل زبون، حسب التوفر. | Une par client, selon disponibilité. |
| `poster.scan` | امسح بالكاميرا | Scannez avec l'appareil photo |
| `poster.printHint` | اختار A4، الحجم 100%، صفحة وحدة. | Choisissez A4, taille 100 %, une page. |
| `poster.testHint` | جرّب تمسح قبل ما تلصق. | Testez le scan avant de coller. |

### 9.9 New visitor — `/{locale}/admin/new`

| Key | العربية | Français |
|---|---|---|
| `new.title` | زائر جديد | Nouveau visiteur |
| `new.phone` | رقم الهاتف | Téléphone |
| `new.name` | الاسم | Nom |
| `new.consent` | الزبون موافق على تذكير واتساب واحد قبل نهاية الهدية. يقدر يوقفو. | Le client accepte un rappel WhatsApp avant la fin du cadeau. Il peut l'arrêter. |
| `new.submit` | سجّل الزائر | Enregistrer le visiteur |
| `new.pending` | جاري التسجيل… | Enregistrement… |
| `new.hint` | الاسم ورقم الهاتف. واحدة لكل زائر. | Nom et téléphone. Une carte par visiteur. |
| `new.existing` | راك مسجّل عندنا. | Ce visiteur a déjà une carte. |
| `new.existingHint` | ما تتولدش بطاقة جديدة. افتح البطاقة ولا سجّل اهتمام. | Aucune nouvelle carte. Ouvrez la carte existante ou notez l'intérêt. |
| `new.openCard` | افتح البطاقة | Ouvrir la carte |
| `new.interest` | سجّل اهتمام | Noter l'intérêt |
| `new.error` | ما تسجلش. عاود. | Non enregistré. Réessayez. |

## 10. System copy

| Key | العربية | Français |
|---|---|---|
| `common.cancel` | إلغاء | Annuler |
| `toast.saved` | تسجّل. | Enregistré. |
| `toast.undone` | تراجع. | Annulé. |
| `toast.error` | ما تسجلش. | Non enregistré. |
| `toast.offline` | بلا شبكة. عاود كي ترجع. | Hors ligne. Réessayez au retour du réseau. |
| `empty.search` | ما لقيناش. | Rien trouvé. |
| `empty.filter` | ما كانش في هذا الفلتر. | Rien dans ce filtre. |
| `empty.reset` | امسح الفلتر | Effacer le filtre |
| `aria.loading` | جاري التحميل… | Chargement… |
| `aria.close` | سدّ | Fermer |
| `aria.back` | رجوع | Retour |
| `aria.lock` | اقفل | Verrouiller |
| `aria.settings` | الإعدادات | Réglages |
| `aria.next` | التالي | Suivant |
| `aria.previous` | السابق | Précédent |
| `aria.scan` | مسح البطاقة | Scanner la carte |
| `aria.whatsapp` | واتساب | WhatsApp |

## 11. Implementation notes

- `lib/i18n/common.ts`: shared labels (`save`, `cancel`, `retry`, `close`, `back`, `loading`, `error`, numbers/pluralization).
- `lib/i18n/customer.ts`: claim, pass, gift, reminder, install, recover, privacy, errors, push/WhatsApp bodies.
- `lib/i18n/owner.ts`: today, queue, scan, visitors, settings, lock/login, setup, poster, outcomes.
- `config/shop-defaults.ts`: offer title «هدية الوسادة» / « L'oreiller offert », gift name «وسادة نوم» / « Oreiller de nuit », subtitle, terms, bullets, templates.
- `lib/domain/templates.ts`: push and WhatsApp templates; `renderTemplate` variables `{name}`, `{shop}`, `{time}`, `{expiry}`, `{hours}`, `{minutes}`, `{gift}`.
- Pluralization helper: `formatHours(locale, n)` for AR/FR; `formatRemainingHours` for the pass label; `formatVisitors` for counts; `formatMinutes` for retry/promise minutes; `formatExpiry` for the absolute `{expiry}` fragment.
- Expiry helper: `formatExpiry(locale, date, now)` → «اليوم 14:30» / «غداً 14:30» / «الخميس 14:30»; FR equivalents.
- The Cloud WhatsApp template uses the same body; keep placeholders aligned.

## 12. QA rubric (run before merge)

1. **Three-question gate** on every line: picturable, falsifiable, not competitor-swappable.
2. **Counter test:** read it aloud as if the customer is in front of you. If you would not say it, rewrite.
3. **Owner test:** can the owner act after reading it once, with a customer waiting?
4. **No AI tells:** no contrast reveals, negation lists, self-answered questions, trailing pile-ons, stock openers, tidy closers, exclamation marks, em dashes in short copy.
5. **One CTA per screen.** The primary button is the only filled button.
6. **Conditions adjacent** to the claim; no condition only in the footer.
7. **Claims register:** no unconfirmed proof, no warranty, no medical, no discount framing, no automatic WhatsApp while off.
8. **Numbers:** 48 hours, 12 hours, 6 hours, 21:00–09:00, 09:00–19:00. No invented numbers.
9. **AR/FR parity:** same information, same time, same condition; French is written, not translated.
10. **Lengths:** push title ≤45, body ≤120; WhatsApp ≤320; CTA ≤28; tab ≤12; no sentence over 20 words without a reason.
11. **Numerals and bidi:** Latin numerals; phone/time isolated LTR; no mixed AR/FR in one sentence.
12. **No hard-coded strings** outside `lib/i18n` (grep gate).
13. **`tests/copy.test.ts` passes:** parity, banned terms, claims, lengths, one `!`, no `—` in short keys.
14. **Read the French aloud** with a French speaker if possible; fix calques.

## 13. Changelog

- v2.1 (2026-12-11) — Added `today.rate/collecting/rateCompanion`, the `new.*` staff-claim set, `common.cancel`, and `formatMinutes` after the i18n pass. No shipped string changed.
- v2 (2026-12-11) — Rebuilt from the focused 48-hour loop. Removed campaign names, discount defenses, points/referral/birthday/catalog copy, and unconfirmed proof. Added the Darja/French voice, claims register, screen deck, push/WhatsApp templates, owner copy, and QA rubric.
- v1 (2026-12-11) — Historical campaign-name deck; archived at `docs/design/v1/COPY.md`.
