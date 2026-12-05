import "server-only";
import { env } from "@/lib/env";
import { googleConnection } from "@/lib/integrations/google";

export type IntegrationState = {
  openai: boolean;
  google: boolean;
  bing: boolean;
  pagespeedKey: boolean;
  cron: boolean;
};

export function integrationState(): IntegrationState {
  const config = env();
  return {
    openai: Boolean(config.OPENAI_API_KEY),
    google: googleConnection().connected,
    bing: Boolean(config.BING_WEBMASTER_API_KEY),
    pagespeedKey: Boolean(config.PAGESPEED_API_KEY),
    cron: Boolean(config.CRON_SECRET),
  };
}
