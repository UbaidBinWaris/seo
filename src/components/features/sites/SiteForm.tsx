"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { createSite, updateSite } from "@/actions/sites";
import { Button } from "@/components/ui/button";
import { Field, fieldAria, Input, Select, Textarea } from "@/components/ui/form-controls";
import { LANGUAGES, MARKETS } from "@/lib/markets";
import { SiteFormSchema, type SiteFormValues } from "@/lib/validations";

const EMPTY: SiteFormValues = {
  name: "",
  domain: "",
  brandName: "",
  brandAliases: "",
  description: "",
  country: "US",
  languageCode: "en",
  gscProperty: "",
  ga4PropertyId: "",
};

export function SiteForm({
  siteId,
  defaultValues,
  gscProperties = [],
  serviceAccountEmail,
}: {
  /** Present when editing an existing site */
  siteId?: string;
  defaultValues?: SiteFormValues;
  gscProperties?: string[];
  serviceAccountEmail?: string | null;
}): JSX.Element {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting, isDirty },
  } = useForm<SiteFormValues>({ resolver: zodResolver(SiteFormSchema), defaultValues: defaultValues ?? EMPTY });

  async function onSubmit(values: SiteFormValues): Promise<void> {
    if (siteId) {
      const result = await updateSite(siteId, values);
      if (result.error !== null) {
        toast.error(result.error);
        return;
      }
      toast.success("Saved");
      router.refresh();
      return;
    }
    const result = await createSite(values);
    if (result.error !== null) {
      toast.error(result.error);
      return;
    }
    toast.success("Website added");
    router.push(`/sites/${result.data.siteId}`);
  }

  const accessHint = serviceAccountEmail ? (
    <>
      Give <span className="font-mono text-foreground">{serviceAccountEmail}</span> access first (see Setup).
    </>
  ) : (
    "Connect Google on the Setup page first."
  );

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-8" noValidate>
      <fieldset className="space-y-4">
        <legend className="text-base font-semibold">Website</legend>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Field id="domain" label="Website address" error={errors.domain?.message} hint="For example: example.com">
            <Input placeholder="example.com" autoComplete="url" {...fieldAria("domain", errors.domain?.message, true)} {...register("domain")} />
          </Field>
          <Field id="name" label="Name in this tool" error={errors.name?.message}>
            <Input placeholder="My shop" {...fieldAria("name", errors.name?.message)} {...register("name")} />
          </Field>
          <Field id="country" label="Main country you sell to" error={errors.country?.message}>
            <Select {...fieldAria("country", errors.country?.message)} {...register("country")}>
              {MARKETS.map((m) => (
                <option key={m.country} value={m.country}>
                  {m.label}
                </option>
              ))}
            </Select>
          </Field>
          <Field id="languageCode" label="Content language" error={errors.languageCode?.message}>
            <Select {...fieldAria("languageCode", errors.languageCode?.message)} {...register("languageCode")}>
              {LANGUAGES.map((l) => (
                <option key={l.code} value={l.code}>
                  {l.label}
                </option>
              ))}
            </Select>
          </Field>
        </div>
      </fieldset>

      <hr className="border-border" />

      <fieldset className="space-y-4">
        <legend className="text-base font-semibold">Brand</legend>
        <p className="!mt-1 text-sm text-muted-foreground">Used to spot when AI assistants mention you, and to brief the content writer.</p>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Field id="brandName" label="Brand or business name" error={errors.brandName?.message}>
            <Input placeholder="Acme Bakery" {...fieldAria("brandName", errors.brandName?.message)} {...register("brandName")} />
          </Field>
          <Field id="brandAliases" label="Other names people use (optional)" error={errors.brandAliases?.message} hint="Comma-separated, e.g. Acme, Acme Bakes">
            <Input {...fieldAria("brandAliases", errors.brandAliases?.message, true)} {...register("brandAliases")} />
          </Field>
        </div>
        <Field
          id="description"
          label="What does the business do? (optional, recommended)"
          error={errors.description?.message}
          hint="One or two sentences: what you offer, for whom, and where."
        >
          <Textarea rows={3} {...fieldAria("description", errors.description?.message, true)} {...register("description")} />
        </Field>
      </fieldset>

      <hr className="border-border" />

      <fieldset className="space-y-4">
        <legend className="text-base font-semibold">Google connections (optional)</legend>
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <Field id="gscProperty" label="Search Console property" error={errors.gscProperty?.message} hint={accessHint}>
            <Input
              list="gsc-properties"
              placeholder="sc-domain:example.com"
              {...fieldAria("gscProperty", errors.gscProperty?.message, true)}
              {...register("gscProperty")}
            />
            <datalist id="gsc-properties">
              {gscProperties.map((p) => (
                <option key={p} value={p} />
              ))}
            </datalist>
          </Field>
          <Field
            id="ga4PropertyId"
            label="Google Analytics 4 property ID"
            error={errors.ga4PropertyId?.message}
            hint="GA4 → Admin → Property details. Numbers only."
          >
            <Input inputMode="numeric" placeholder="123456789" {...fieldAria("ga4PropertyId", errors.ga4PropertyId?.message, true)} {...register("ga4PropertyId")} />
          </Field>
        </div>
      </fieldset>

      <div className="flex justify-end">
        <Button type="submit" disabled={isSubmitting || (Boolean(siteId) && !isDirty)}>
          {isSubmitting ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
          {siteId ? "Save changes" : "Add website"}
        </Button>
      </div>
    </form>
  );
}
