"use client";

import React, {
  createContext,
  useContext,
  useRef,
  useState,
  type ButtonHTMLAttributes,
  type FormEvent,
  type FormHTMLAttributes,
  type MouseEvent,
  type Ref,
  type ReactNode,
} from "react";
import { LoaderCircle } from "lucide-react";

type ActionResult = void | Promise<unknown>;

function isPromiseLike(result: ActionResult): result is Promise<unknown> {
  return (
    result !== undefined &&
    result !== null &&
    typeof result === "object" &&
    "then" in result &&
    typeof result.then === "function"
  );
}

type PendingActionButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "onClick"> & {
  onClick: (event: MouseEvent<HTMLButtonElement>) => ActionResult;
  pendingLabel: string;
};

export function PendingActionButton({
  onClick,
  pendingLabel,
  children,
  disabled = false,
  type = "button",
  ...buttonProps
}: PendingActionButtonProps) {
  const [isPending, setIsPending] = useState(false);
  const inFlight = useRef(false);

  async function handleClick(event: MouseEvent<HTMLButtonElement>) {
    if (inFlight.current || disabled) {
      event.preventDefault();
      return;
    }

    inFlight.current = true;
    try {
      const result = onClick(event);
      if (!isPromiseLike(result)) return;
      setIsPending(true);
      await result;
    } finally {
      inFlight.current = false;
      setIsPending(false);
    }
  }

  return (
    <button
      {...buttonProps}
      type={type}
      onClick={handleClick}
      disabled={disabled || isPending}
      aria-busy={isPending || undefined}
    >
      <span className="inline-flex items-center gap-2">
        {isPending && (
          <LoaderCircle
            aria-hidden="true"
            className="h-4 w-4 animate-spin motion-reduce:animate-none"
          />
        )}
        {isPending ? pendingLabel : children}
      </span>
    </button>
  );
}

const PendingFormContext = createContext(false);

type PendingFormProps = Omit<FormHTMLAttributes<HTMLFormElement>, "onSubmit"> & {
  onSubmit: (event: FormEvent<HTMLFormElement>) => ActionResult;
  ref?: Ref<HTMLFormElement>;
  children: ReactNode;
};

export function PendingForm({ onSubmit, ref: formRef, children, ...formProps }: PendingFormProps) {
  const [isPending, setIsPending] = useState(false);
  const inFlight = useRef(false);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (inFlight.current) return;

    inFlight.current = true;
    try {
      const result = onSubmit(event);
      if (!isPromiseLike(result)) return;
      setIsPending(true);
      await result;
    } finally {
      inFlight.current = false;
      setIsPending(false);
    }
  }

  return (
    <form ref={formRef} {...formProps} onSubmit={handleSubmit} aria-busy={isPending || undefined}>
      <PendingFormContext.Provider value={isPending}>{children}</PendingFormContext.Provider>
    </form>
  );
}

type PendingSubmitButtonProps = Omit<ButtonHTMLAttributes<HTMLButtonElement>, "type"> & {
  pendingLabel: string;
  children: ReactNode;
};

export function PendingSubmitButton({
  pendingLabel,
  children,
  disabled = false,
  ...buttonProps
}: PendingSubmitButtonProps) {
  const isPending = useContext(PendingFormContext);

  return (
    <button
      {...buttonProps}
      type="submit"
      disabled={disabled || isPending}
      aria-busy={isPending || undefined}
    >
      <span className="inline-flex items-center gap-2">
        {isPending && (
          <LoaderCircle
            aria-hidden="true"
            className="h-4 w-4 animate-spin motion-reduce:animate-none"
          />
        )}
        {isPending ? pendingLabel : children}
      </span>
    </button>
  );
}
