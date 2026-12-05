"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Search } from "lucide-react";
import { usePathname, useRouter } from "next/navigation";
import type { JSX } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { researchKeywords } from "@/actions/keywords";
import { Button } from "@/components/ui/button";
import { Field, fieldAria, Input } from "@/components/ui/form-controls";
import { KeywordSeedSchema, type KeywordSeedValues } from "@/lib/validations";

export function KeywordResearchForm({ siteId, disabled = false }: Readonly<{ siteId: string; disabled?: boolean }>): JSX.Element {
  const router = useRouter();
  const pathname = usePathname();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<KeywordSeedValues>({ resolver: zodResolver(KeywordSeedSchema), defaultValues: { seed: "" } });

  async function onSubmit(values: KeywordSeedValues): Promise<void> {
    const result = await researchKeywords(siteId, values.seed);
    if (result.error !== null) {
      toast.error(result.error);
      return;
    }
    toast.success(`Found ${result.data.count} keyword ideas`);
    for (const note of result.data.notes) toast.warning(note);
    router.push(`${pathname}?research=${result.data.researchId}`);
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} noValidate>
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <Field id="seed" label="Topic or keyword" error={errors.seed?.message} className="flex-1">
          <Input placeholder="e.g. wedding cakes" disabled={disabled} {...fieldAria("seed", errors.seed?.message)} {...register("seed")} />
        </Field>
        <Button type="submit" disabled={disabled || isSubmitting} className={errors.seed ? "sm:mb-6" : undefined}>
          {isSubmitting ? <LoaderCircle aria-hidden className="animate-spin" /> : <Search aria-hidden />}
          Find keywords
        </Button>
      </div>
      <p className="mt-2 text-xs text-muted-foreground">
        Free: ideas come from Google and DuckDuckGo suggestions, search counts from Bing. Takes about 20 seconds. Results are saved.
      </p>
    </form>
  );
}
