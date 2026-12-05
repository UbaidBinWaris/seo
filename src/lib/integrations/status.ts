import "server-only";
import { env } from "@/lib/env";
import { googleConnection } from "@/lib/integrations/google";

export type IntegrationState = {
  openai: boolean;
  google: boolean;
  dataforseo: boolean;
  pagespeedKey: boolean;
  cron: boolean;
};

export function integrationState(): IntegrationState {
  const config = env();
  return {
    openai: Boolean(config.OPENAI_API_KEY),
    google: googleConnection().connected,
    dataforseo: Boolean(config.DATAFORSEO_LOGIN && config.DATAFORSEO_PASSWORD),
    pagespeedKey: Boolean(config.PAGESPEED_API_KEY),
    cron: Boolean(config.CRON_SECRET),
  };
}
