"use client";

import { TriangleAlert } from "lucide-react";
import { useActionState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { signIn, type LoginState } from "./actions";

const start: LoginState = {};

export function LoginForm() {
  const [state, action, pending] = useActionState(signIn, start);
  const problem = state.error
    ? { "aria-invalid": true, "aria-describedby": "login-error" }
    : undefined;

  return (
    <form action={action} className="grid gap-5">
      {/* The page is prerendered, so only the browser knows which view was asked for. */}
      <input
        type="hidden"
        name="view"
        ref={(input) => {
          if (input) input.value = window.location.search;
        }}
      />
      <div className="grid gap-1.5">
        <Label htmlFor="email">Email</Label>
        <Input
          id="email"
          name="email"
          type="email"
          autoComplete="username"
          placeholder="name@company.com"
          defaultValue={state.email}
          required
          {...problem}
        />
      </div>
      <div className="grid gap-1.5">
        <Label htmlFor="password">Password</Label>
        <Input
          id="password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          {...problem}
        />
      </div>
      <div role="alert" className="empty:hidden">
        {state.error && !pending && (
          <p id="login-error" className="flex gap-2 text-bad">
            <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0" />
            {state.error}
          </p>
        )}
      </div>
      <Button size="lg" disabled={pending}>
        {pending ? "Signing in…" : "Sign in"}
      </Button>
    </form>
  );
}
