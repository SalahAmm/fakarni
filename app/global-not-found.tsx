import { ErrorSurface } from "@/components/system/error-surface";
import { getCopy } from "@/lib/i18n/v2";

export default function GlobalNotFound() {
  const copy = getCopy("ar");
  return (
    <ErrorSurface
      title={copy.error.notFound}
      primaryHref="/ar/claim"
      primaryLabel={copy.error.home}
      secondaryHref="/ar/recover"
      secondaryLabel={copy.recover.title}
    />
  );
}
