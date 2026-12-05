"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Plus, Sparkles } from "lucide-react";
import { useRouter } from "next/navigation";
import { useTransition, type JSX } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { addAiPrompts, suggestAiPrompts } from "@/actions/ai-visibility";
import { Button } from "@/components/ui/button";
import { Field, fieldAria, Textarea } from "@/components/ui/form-controls";
import { AiPromptsFormSchema, type AiPromptsFormValues } from "@/lib/validations";

export function AiPromptsForm({ siteId, canSuggest }: { siteId: string; canSuggest: boolean }): JSX.Element {
  const router = useRouter();
  const [suggesting, startSuggesting] = useTransition();
  const {
    register,
    handleSubmit,
    reset,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<AiPromptsFormValues>({ resolver: zodResolver(AiPromptsFormSchema), defaultValues: { prompts: "" } });

  function suggest(): void {
    startSuggesting(async () => {
      const result = await suggestAiPrompts(siteId);
      if (result.error !== null) {
        toast.error(result.error);
        return;
      }
      setValue("prompts", result.data.prompts.join("\n"), { shouldDirty: true, shouldValidate: true });
      toast.success("Review the suggestions, edit them, then add them");
    });
  }

  async function onSubmit(values: AiPromptsFormValues): Promise<void> {
    const result = await addAiPrompts(siteId, values.prompts);
    if (result.error !== null) {
      toast.error(result.error);
      return;
    }
    toast.success(`Added ${result.data.added} question${result.data.added === 1 ? "" : "s"}`);
    reset();
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-3" noValidate>
      <Field
        id="prompts"
        label="Customer questions"
        error={errors.prompts?.message}
        hint="One per line, the way a customer would ask ChatGPT. Leave out your brand name: the test is whether the AI recommends you on its own."
      >
        <Textarea
          rows={5}
          placeholder={"What's the best bakery for custom wedding cakes in Austin?\nHow much does a 3-tier wedding cake cost?"}
          {...fieldAria("prompts", errors.prompts?.message, true)}
          {...register("prompts")}
        />
      </Field>
      {/* Stacked: this form sits in a narrow side column at every breakpoint. */}
      <div className="flex flex-col gap-2">
        <Button type="submit" disabled={isSubmitting || suggesting}>
          {isSubmitting ? <LoaderCircle aria-hidden className="animate-spin" /> : <Plus aria-hidden />}
          Add questions
        </Button>
        <Button type="button" variant="outline" onClick={suggest} disabled={!canSuggest || suggesting || isSubmitting}>
          {suggesting ? <LoaderCircle aria-hidden className="animate-spin" /> : <Sparkles aria-hidden />}
          Suggest questions
        </Button>
      </div>
    </form>
  );
}
