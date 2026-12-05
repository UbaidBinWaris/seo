import { CircleCheck, CircleDashed, CircleX } from "lucide-react";
import type { Metadata } from "next";
import type { JSX, ReactNode } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import { Callout } from "@/components/shared/Callout";
import { CopyButton } from "@/components/shared/CopyButton";
import { ExternalLink } from "@/components/shared/ExternalLink";
import { PageHeader } from "@/components/shared/PageHeader";
import { StatCard } from "@/components/shared/StatCard";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { dataForSeoBalance } from "@/lib/integrations/dataforseo";
import { googleConnection } from "@/lib/integrations/google";
import { integrationState } from "@/lib/integrations/status";
import { usageThisMonth } from "@/lib/integrations/usage";
import { settle } from "@/lib/result";
import { formatNumber, formatUsd } from "@/lib/utils";

export const metadata: Metadata = { title: "Setup" };

type Status = "connected" | "missing" | "problem";

function StatusIcon({ status }: Readonly<{ status: Status }>): JSX.Element {
  if (status === "connected") return <CircleCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-success" />;
  if (status === "problem") return <CircleX aria-hidden className="mt-0.5 size-5 shrink-0 text-danger" />;
  return <CircleDashed aria-hidden className="mt-0.5 size-5 shrink-0 text-muted-foreground" />;
}

const STATUS_BADGE: Record<Status, { label: string; variant: "success" | "muted" | "danger" }> = {
  connected: { label: "Connected", variant: "success" },
  missing: { label: "Not set up", variant: "muted" },
  problem: { label: "Problem", variant: "danger" },
};

function Integration({
  name,
  status,
  unlocks,
  cost,
  children,
}: Readonly<{ name: string; status: Status; unlocks: string; cost: string; children?: ReactNode }>): JSX.Element {
  const badge = STATUS_BADGE[status];
  return (
    <li className="flex items-start gap-4 py-4">
      <StatusIcon status={status} />
      <div className="min-w-0 flex-1 space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <h3 className="text-base font-medium">{name}</h3>
          <Badge variant={badge.variant}>{badge.label}</Badge>
        </div>
        <p className="text-sm">{unlocks}</p>
        <p className="text-xs text-muted-foreground">{cost}</p>
        {children}
      </div>
    </li>
  );
}

function Guide({ title, children }: Readonly<{ title: string; children: ReactNode }>): JSX.Element {
  return (
    <details className="group rounded-md border border-border">
      <summary className="disclosure flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
        {title}
      </summary>
      <div className="border-t border-border px-4 py-4">
        <ol className="max-w-prose list-decimal space-y-2 pl-5 text-sm">{children}</ol>
      </div>
    </details>
  );
}

function Code({ children }: Readonly<{ children: ReactNode }>): JSX.Element {
  return <code className="rounded bg-muted px-1 py-0.5 text-xs">{children}</code>;
}

function SetupGuides({ cronCommand }: Readonly<{ cronCommand: string }>): JSX.Element {
  return (
    <Card>
      <CardHeader title="Step-by-step guides" />
      <CardContent className="space-y-3">
        <Guide title="1. OpenAI API key">
          <li>
            Open <ExternalLink href="https://platform.openai.com/api-keys">platform.openai.com/api-keys</ExternalLink> and
            create a new secret key.
          </li>
          <li>
            In <Code>.env</Code>, set <Code>OPENAI_API_KEY=&quot;sk-…&quot;</Code>.
          </li>
          <li>Add a few dollars of credit under Billing if your account has none.</li>
          <li>Restart the app.</li>
        </Guide>

        <Guide title="2. Google Search Console and Google Analytics (free)">
          <li>
            Go to <ExternalLink href="https://console.cloud.google.com/">console.cloud.google.com</ExternalLink> and create a
            project (any name).
          </li>
          <li>
            Under <strong>APIs &amp; Services → Library</strong>, enable <strong>Google Search Console API</strong> and{" "}
            <strong>Google Analytics Data API</strong>.
          </li>
          <li>
            Under <strong>IAM &amp; Admin → Service Accounts</strong>, create a service account. It needs no roles.
          </li>
          <li>
            Open it, go to <strong>Keys → Add key → Create new key → JSON</strong>. Save the file as{" "}
            <Code>secrets/google-service-account.json</Code> in the project folder. Keep it private: never commit or share it.
          </li>
          <li>Restart the app. The service-account email appears above.</li>
          <li>
            In <ExternalLink href="https://search.google.com/search-console">Search Console</ExternalLink>, open your site →{" "}
            <strong>Settings → Users and permissions → Add user</strong>. Paste the service-account email, permission
            &quot;Restricted&quot;.
          </li>
          <li>
            In <ExternalLink href="https://analytics.google.com/">Google Analytics</ExternalLink>, go to{" "}
            <strong>Admin → Property access management → +</strong>. Add the same email with the <strong>Viewer</strong> role.
          </li>
          <li>
            Copy the numeric <strong>Property ID</strong> from <strong>Admin → Property details</strong> and paste it into your
            website&apos;s Settings in this tool. Pick the Search Console property there too.
          </li>
        </Guide>

        <Guide title="3. DataForSEO (keywords, rankings, competitors)">
          <li>
            Sign up at <ExternalLink href="https://app.dataforseo.com/register">dataforseo.com</ExternalLink> and add funds.
          </li>
          <li>
            Open <strong>API Access</strong> in the dashboard. Copy the API login and the API password (it&apos;s different
            from your account password).
          </li>
          <li>
            In <Code>.env</Code>, set <Code>DATAFORSEO_LOGIN</Code> and <Code>DATAFORSEO_PASSWORD</Code>, then restart.
          </li>
        </Guide>

        <Guide title="4. PageSpeed Insights key (optional)">
          <li>In the same Google Cloud project, enable the PageSpeed Insights API.</li>
          <li>
            Under <strong>APIs &amp; Services → Credentials</strong>, create an API key and restrict it to the PageSpeed
            Insights API.
          </li>
          <li>
            Set <Code>PAGESPEED_API_KEY</Code> in <Code>.env</Code> and restart.
          </li>
        </Guide>

        <Guide title="5. Scheduled checks (optional)">
          <li>
            Set <Code>CRON_SECRET</Code> in <Code>.env</Code> to a long random value (<Code>openssl rand -hex 24</Code>) and
            restart.
          </li>
          <li>
            From any scheduler (crontab, GitHub Actions, your host&apos;s cron feature), call this once a week. Replace the
            address with where the tool runs:
            <div className="mt-2 flex items-start gap-2">
              <pre className="min-w-0 flex-1 overflow-x-auto rounded-md bg-muted p-3 text-xs">
                <code>{cronCommand}</code>
              </pre>
              <CopyButton text={cronCommand} label="Copy" />
            </div>
          </li>
          <li>
            Use <Code>task=rank-check</Code> or <Code>task=ai-visibility</Code> to run only one of them.
          </li>
        </Guide>
      </CardContent>
    </Card>
  );
}

export default async function SetupPage(): Promise<JSX.Element> {
  const state = integrationState();
  const google = googleConnection();
  const [usage, balance] = await Promise.all([
    settle(usageThisMonth(), "setup:usage"),
    state.dataforseo ? settle(dataForSeoBalance(), "setup:balance") : null,
  ]);

  let googleStatus: Status = "missing";
  if (google.problem) googleStatus = "problem";
  else if (google.connected) googleStatus = "connected";
  let dataForSeoStatus: Status = state.dataforseo ? "connected" : "missing";
  if (balance && !balance.ok) dataForSeoStatus = "problem";
  const cronCommand = `curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" "https://YOUR-TOOL-ADDRESS/api/cron?task=all"`;

  return (
    <>
      <AppHeader />
      <main id="main" className="mx-auto max-w-4xl px-4 py-8 md:px-8">
        <PageHeader
          title="Setup"
          description="Each service unlocks part of the tool. Add the keys to the .env file in the project folder, then restart the app (stop it and run npm run dev or npm start again)."
        />

        <div className="space-y-6">
          <Card>
            <CardHeader title="Connections" />
            <CardContent>
              <ul className="divide-y divide-border">
                <Integration
                  name="OpenAI"
                  status={state.openai ? "connected" : "missing"}
                  unlocks="Page rewrites, keyword topic grouping, question suggestions, and AI visibility checks."
                  cost="Pay per use on your OpenAI account. A rewrite costs a few cents."
                />
                <Integration
                  name="Google Search Console + Analytics"
                  status={googleStatus}
                  unlocks="Your real Google clicks, searches, rankings, website visits, and visits from AI assistants."
                  cost="Free."
                >
                  {google.problem ? <p className="text-sm text-danger">{google.problem}</p> : null}
                  {google.email ? (
                    <div className="flex flex-wrap items-center gap-2 pt-1 text-sm">
                      <span className="text-muted-foreground">Service account:</span>
                      <Code>{google.email}</Code>
                      <CopyButton text={google.email} label="Copy email" />
                    </div>
                  ) : null}
                </Integration>
                <Integration
                  name="DataForSEO"
                  status={dataForSeoStatus}
                  unlocks="Keyword ideas with search volumes, ranking checks with AI Overview detection, and competitor research."
                  cost="Pay as you go, $50 minimum top-up that doesn't expire. Most searches cost a few cents."
                >
                  {balance?.ok && balance.value !== null ? <p className="text-sm">Balance: {formatUsd(balance.value)}</p> : null}
                  {balance && !balance.ok ? <p className="text-sm text-danger">{balance.error}</p> : null}
                </Integration>
                <Integration
                  name="PageSpeed Insights key"
                  status={state.pagespeedKey ? "connected" : "missing"}
                  unlocks="Speed tests in the site audit. Works without a key, but Google may limit how often."
                  cost="Free. Optional."
                />
                <Integration
                  name="Scheduled checks"
                  status={state.cron ? "connected" : "missing"}
                  unlocks="Checks rankings and AI visibility automatically, for example every Monday."
                  cost="Optional. Uses the same paid services as running the checks by hand."
                />
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader title="Spending this month" description="Recorded by this tool. Your provider dashboards have the final numbers." />
            <CardContent>
              {usage.ok ? (
                <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                  <StatCard
                    label="DataForSEO"
                    value={formatUsd(usage.value.dataforseoUsd)}
                    hint={`${formatNumber(usage.value.dataforseoCalls)} requests`}
                  />
                  <StatCard
                    label="OpenAI tokens"
                    value={formatNumber(usage.value.openaiInputTokens + usage.value.openaiOutputTokens, { compact: true })}
                    hint={`${formatNumber(usage.value.openaiCalls)} requests · see platform.openai.com/usage for cost`}
                  />
                </div>
              ) : (
                <Callout tone="danger">{usage.error}</Callout>
              )}
            </CardContent>
          </Card>

          <SetupGuides cronCommand={cronCommand} />
        </div>
      </main>
    </>
  );
}
