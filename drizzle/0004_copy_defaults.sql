-- Update the seeded offer copy to the approved v2 deck for shops that still
-- carry the v1 campaign defaults. Owner-customised rows are left untouched.
UPDATE "settings"
SET
  "gift_name_ar" = 'وسادة نوم',
  "gift_name_fr" = 'Oreiller de nuit',
  "offer_title_ar" = 'هدية الوسادة',
  "offer_title_fr" = 'L''oreiller offert',
  "offer_subtitle_ar" = 'وسادة نوم ودليل عناية مع أول مرتبة أو سرير. الهدية محجوزة باسمك 48 ساعة.',
  "offer_subtitle_fr" = 'Un oreiller de nuit et un guide d''entretien avec votre premier matelas ou lit. Le cadeau reste réservé 48 h.',
  "offer_terms_ar" = 'الهدية مع أول مرتبة أو سرير، واحدة لكل زبون، حسب التوفر. ما تت بدلش بالنقود. الحجز صالح 48 ساعة.',
  "offer_terms_fr" = 'Cadeau avec le premier matelas ou lit, une fois par client, selon disponibilité. Non échangeable contre de l''argent. Réservation valable 48 h.',
  "offer_bullets" = '[{"ar":"وسادة نوم مع أول مرتبة أو سرير.","fr":"Un oreiller de nuit avec votre premier matelas ou lit."},{"ar":"دليل عناية بالمرتبة.","fr":"Un guide d''entretien du matelas."},{"ar":"استشارة وتجربة في المعرض.","fr":"Conseil et essai en showroom."}]'::jsonb
WHERE
  "gift_name_ar" IN ('وسادة مريحة', 'وسادة')
  AND (
    "offer_title_ar" = 'ليلة هنية VIP'
    OR "offer_subtitle_ar" LIKE '%بدون تخفيض%'
  );
