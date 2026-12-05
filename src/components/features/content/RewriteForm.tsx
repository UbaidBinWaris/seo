"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { createRewrite } from "@/actions/content";
import { Button } from "@/components/ui/button";
import { Field, fieldAria, Input, Textarea } from "@/components/ui/form-controls";
import { RewriteFormSchema, type RewriteFormValues } from "@/lib/validations";

export function RewriteForm({
  siteId,
  domain,
  keywords,
  defaultKeyword = "",
  disabled = false,
}: {
  siteId: string;
  domain: string;
  keywords: string[];
  defaultKeyword?: string;
  disabled?: boolean;
}): JSX.Element {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RewriteFormValues>({
    resolver: zodResolver(RewriteFormSchema),
    defaultValues: { url: "", pastedText: "", targetKeyword: defaultKeyword, secondaryKeywords: "", notes: "" },
  });

  async function onSubmit(values: RewriteFormValues): Promise<void> {
    const result = await createRewrite(siteId, values);
    if (result.error !== null) {
      toast.error(result.error);
      return;
    }
    toast.success("Draft ready");
    router.push(`/sites/${siteId}/content/${result.data.draftId}`);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4" noValidate aria-busy={isSubmitting}>
      <fieldset disabled={disabled || isSubmitting} className="space-y-4">
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Field id="url" label="Page to rewrite" error={errors.url?.message} hint={`A page on ${domain}. Leave empty if you paste the text below.`}>
            <Input type="url" placeholder={`https://${domain}/your-page`} {...fieldAria("url", errors.url?.message, true)} {...register("url")} />
          </Field>
          <Field id="targetKeyword" label="Main keyword" error={errors.targetKeyword?.message} hint="The search this page should rank for.">
            <Input list="saved-keywords" {...fieldAria("targetKeyword", errors.targetKeyword?.message, true)} {...register("targetKeyword")} />
            <datalist id="saved-keywords">
              {keywords.map((k) => (
                <option key={k} value={k} />
              ))}
            </datalist>
          </Field>
          <Field id="secondaryKeywords" label="Other keywords (optional)" error={errors.secondaryKeywords?.message} hint="Comma-separated.">
            <Input {...fieldAria("secondaryKeywords", errors.secondaryKeywords?.message, true)} {...register("secondaryKeywords")} />
          </Field>
          <Field id="notes" label="Notes for the writer (optional)" error={errors.notes?.message} hint="e.g. keep it friendly, mention free delivery">
            <Input {...fieldAria("notes", errors.notes?.message, true)} {...register("notes")} />
          </Field>
        </div>
        <details className="rounded-md border border-border">
          <summary className="disclosure flex min-h-11 cursor-pointer items-center px-4 text-sm font-medium hover:bg-muted/40 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring">
            Paste the text instead (for pages the tool can&apos;t open)
          </summary>
          <div className="border-t border-border p-4">
            <Field id="pastedText" label="Page text" error={errors.pastedText?.message}>
              <Textarea rows={8} {...fieldAria("pastedText", errors.pastedText?.message)} {...register("pastedText")} />
            </Field>
          </div>
        </details>
      </fieldset>
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-end">
        {isSubmitting ? (
          <p className="text-sm text-muted-foreground" aria-live="polite">
            Writing your draft. This usually takes 30-90 seconds…
          </p>
        ) : null}
        <Button type="submit" disabled={disabled || isSubmitting}>
          {isSubmitting ? <LoaderCircle aria-hidden className="animate-spin" /> : <Sparkles aria-hidden />}
          Write draft
        </Button>
      </div>
    </form>
  );
}
