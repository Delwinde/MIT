"use client";

import { useState } from "react";
import { Eye, EyeOff } from "lucide-react";
import { loginAction } from "@/lib/actions/auth";
import { ActionForm, Field, SubmitButton } from "@/components/form-kit";

export function LoginForm({ next }: { next: string }) {
  const [show, setShow] = useState(false);
  return (
    <ActionForm action={loginAction}>
      <input type="hidden" name="next" value={next} />
      <Field label="Email">
        <input className="input" name="email" type="email" autoComplete="username" inputMode="email" required autoFocus />
      </Field>
      <Field label="Password">
        <div className="relative">
          <input className="input pr-11" name="password" type={show ? "text" : "password"} autoComplete="current-password" required />
          <button
            type="button"
            onClick={() => setShow((s) => !s)}
            className="absolute right-1 top-1/2 grid size-9 -translate-y-1/2 place-items-center rounded-lg text-muted hover:bg-surface2"
            aria-label={show ? "Hide password" : "Show password"}
          >
            {show ? <EyeOff size={18} /> : <Eye size={18} />}
          </button>
        </div>
      </Field>
      <SubmitButton className="btn btn-primary btn-lg w-full" pendingText="Signing in…">
        Sign in
      </SubmitButton>
    </ActionForm>
  );
}
