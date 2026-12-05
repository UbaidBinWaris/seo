import { CircleCheck, CircleDashed, CircleX } from "lucide-react";
import type { Metadata } from "next";
import type { JSX, ReactNode } from "react";
import { AppHeader } from "@/components/layout/AppHeader";
import { Callout } from "@/components/shared/Callout";
import { CopyButton } from "@/components/shared/CopyButton";
import { ExternalLink } from "@/components/shared/ExternalLink";
import { PageHeader } from "@/components/shared/PageHeader";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader } from "@/components/ui/card";
import { googleConnection } from "@/lib/integrations/google";
import { integrationState } from "@/lib/integrations/status";
import { usageThisMonth } from "@/lib/integrations/usage";
import { settle } from "@/lib/result";
import { formatNumber } from "@/lib/utils";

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
          <li>
            On the server, copy it to <Code>~/seo-studio/secrets/google-service-account.json</Code> instead, run{" "}
            <Code>chmod 600</Code> on it, and restart the app.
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

        <Guide title="3. Bing Webmaster Tools (free keyword search counts)">
          <li>
            Sign in at <ExternalLink href="https://www.bing.com/webmasters">bing.com/webmasters</ExternalLink> with a Microsoft
            account and add your site. The quickest way is <strong>Import from Google Search Console</strong>.
          </li>
          <li>
            Open <strong>Settings (gear icon) → API access → API Key</strong> and generate a key.
          </li>
          <li>
            Running on your computer: set <Code>BING_WEBMASTER_API_KEY</Code> in <Code>.env</Code> and restart.
          </li>
          <li>
            Running on the server: put it in your local <Code>.env</Code>, run{" "}
            <Code>deploy/push-secret.sh BING_WEBMASTER_API_KEY</Code>, then restart the app as the script tells you.
          </li>
          <li>
            While you&apos;re in Bing Webmaster Tools, also submit your sitemap. Bing&apos;s index feeds Copilot and ChatGPT
            search, so it matters for AI answers too.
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
  const usage = await settle(usageThisMonth(), "setup:usage");

  let googleStatus: Status = "missing";
  if (google.problem) googleStatus = "problem";
  else if (google.connected) googleStatus = "connected";
  const cronCommand = `curl -fsS -X POST -H "Authorization: Bearer $CRON_SECRET" "https://YOUR-TOOL-ADDRESS/api/cron?task=all"`;

  return (
    <>
      <AppHeader current="setup" />
      <main id="main" className="mx-auto max-w-4xl px-4 py-8 md:px-8">
        <PageHeader
          title="Setup"
          description="Each service unlocks part of the tool. On your computer, add keys to the .env file and restart. On the server, send each one with deploy/push-secret.sh and restart the app."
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
                  name="Google and DuckDuckGo suggestions"
                  status="connected"
                  unlocks="Keyword ideas: the searches people really type in your country, straight from the search box."
                  cost="Free. Nothing to set up."
                />
                <Integration
                  name="Bing Webmaster Tools"
                  status={state.bing ? "connected" : "missing"}
                  unlocks="Monthly search counts and trends for keyword ideas and competitor topics, plus related searches."
                  cost="Free with a Microsoft account. Counts are Bing's, roughly a tenth of Google's: good for comparing keywords."
                />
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
                  cost="Optional. Rankings are free; AI visibility checks use OpenAI, as when you run them by hand."
                />
              </ul>
            </CardContent>
          </Card>

          <Card>
            <CardHeader
              title="OpenAI usage this month"
              description="The only paid service the tool uses. Everything else is free. Recorded by this tool; platform.openai.com/usage has the final cost."
            />
            <CardContent>
              {usage.ok ? (
                // A flat inset tile, not a StatCard: a raised panel inside a raised card reads as two layers of chrome.
                <dl className="rounded-md border border-border bg-field/60 p-4">
                  <dt className="text-sm font-medium text-muted-foreground">OpenAI tokens</dt>
                  <dd className="mt-2 font-display text-3xl font-semibold tracking-tight">
                    {formatNumber(usage.value.openaiInputTokens + usage.value.openaiOutputTokens, { compact: true })}
                  </dd>
                  <dd className="mt-1 text-xs text-muted-foreground">
                    {formatNumber(usage.value.openaiCalls)} request{usage.value.openaiCalls === 1 ? "" : "s"}
                  </dd>
                </dl>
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
