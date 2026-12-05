"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle, Plus } from "lucide-react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { z } from "zod";
import { Button } from "@/components/ui/button";
import { fieldAria, Input, Label } from "@/components/ui/form-controls";
import type { ActionResult } from "@/lib/result";

const ValueSchema = z.object({ value: z.string().trim().min(2, "Too short").max(200, "Too long") });
type Values = z.infer<typeof ValueSchema>;

/** One text input + "Add" button, wired to a server action that receives the value. */
export function InlineAddForm({
  id,
  label,
  placeholder,
  buttonLabel,
  successMessage,
  action,
}: {
  id: string;
  label: string;
  placeholder: string;
  buttonLabel: string;
  successMessage: string;
  action: (value: string) => Promise<ActionResult<unknown>>;
}): JSX.Element {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<Values>({ resolver: zodResolver(ValueSchema), defaultValues: { value: "" } });

  async function onSubmit(values: Values): Promise<void> {
    const result = await action(values.value);
    if (result.error !== null) {
      toast.error(result.error);
      return;
    }
    toast.success(successMessage);
    reset();
    router.refresh();
  }

  const error = errors.value?.message;
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-1.5" noValidate>
      <Label htmlFor={id}>{label}</Label>
      <div className="flex gap-2">
        <Input placeholder={placeholder} {...fieldAria(id, error)} {...register("value")} />
        <Button type="submit" variant="outline" disabled={isSubmitting}>
          {isSubmitting ? <LoaderCircle aria-hidden className="animate-spin" /> : <Plus aria-hidden />}
          {buttonLabel}
        </Button>
      </div>
      {error ? (
        <p id={`${id}-error`} role="alert" className="text-xs text-danger">
          {error}
        </p>
      ) : null}
    </form>
  );
}
