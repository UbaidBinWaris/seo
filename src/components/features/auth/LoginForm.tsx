"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import { LoaderCircle } from "lucide-react";
import { useRouter } from "next/navigation";
import type { JSX } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import { login } from "@/actions/auth";
import { Button } from "@/components/ui/button";
import { Field, fieldAria, Input } from "@/components/ui/form-controls";

const LoginFormSchema = z.object({ password: z.string().min(1, "Enter your password") });
type LoginFormValues = z.infer<typeof LoginFormSchema>;

export function LoginForm({ next }: { next?: string }): JSX.Element {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    setError,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(LoginFormSchema), defaultValues: { password: "" } });

  async function onSubmit(values: LoginFormValues): Promise<void> {
    const result = await login({ password: values.password, next });
    if (result.error !== null) {
      setError("password", { message: result.error });
      return;
    }
    router.replace(result.data.redirectTo);
    router.refresh();
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="mt-6 space-y-4" noValidate>
      <Field id="password" label="Password" error={errors.password?.message}>
        <Input type="password" autoComplete="current-password" autoFocus {...fieldAria("password", errors.password?.message)} {...register("password")} />
      </Field>
      <Button type="submit" className="w-full" disabled={isSubmitting}>
        {isSubmitting ? <LoaderCircle aria-hidden className="animate-spin" /> : null}
        Log in
      </Button>
    </form>
  );
}
