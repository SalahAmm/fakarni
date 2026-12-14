import { whatsappHref } from "@/lib/domain/whatsapp";
import type {
  ManualTaskInput,
  ManualTaskProvider,
  ManualTaskResult,
} from "@/lib/notifications/providers/types";

/**
 * Manual WhatsApp adapter.
 *
 * It never sends and never claims: it only materialises the owner task shape
 * (prefilled wa.me deep link + body). The campaign planner writes these tasks
 * as `message_deliveries` rows with status `queued` and `meta.manual = true`;
 * only an owner claim can move one forward.
 */
export function createManualTaskProvider(): ManualTaskProvider {
  return {
    id: "whatsapp_manual",
    async createTask(input: ManualTaskInput): Promise<ManualTaskResult> {
      return {
        queued: true,
        task: {
          ...input,
          href: whatsappHref(input.phoneE164, input.bodyText),
        },
      };
    },
  };
}
