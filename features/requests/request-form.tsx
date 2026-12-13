"use client";

import { FormEvent, useState } from "react";
import { firebaseIsConfigured } from "@/lib/firebase/client";
import { createEnergyRequest } from "@/features/requests/request-service";
import type { CreateEnergyRequestInput, ServiceType } from "@/types/energy-request";

const initial: CreateEnergyRequestInput = {
  serviceType: "irrigation",
  farmOrPlot: "",
  location: "",
  requestedDate: "",
  availabilityNotes: "",
  notes: "",
};
const fieldStyle =
  "mt-1 block w-full rounded-md border border-[var(--line)] bg-white px-3 py-2 text-[var(--ink)] shadow-sm";

export function RequestForm() {
  const [values, setValues] = useState(initial);
  const [state, setState] = useState<"idle" | "submitting" | "success" | "error">("idle");
  const [message, setMessage] = useState("");
  const update = <K extends keyof CreateEnergyRequestInput>(
    key: K,
    value: CreateEnergyRequestInput[K],
  ) => setValues((current) => ({ ...current, [key]: value }));

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setMessage("");
    if (!firebaseIsConfigured()) {
      setState("error");
      setMessage(
        "This environment is not connected to Firebase yet. Request submission is unavailable until it is configured.",
      );
      return;
    }
    setState("submitting");
    try {
      const request = await createEnergyRequest(values);
      setState("success");
      setMessage(`Request ${request.requestId} was submitted for review.`);
      setValues(initial);
    } catch (error) {
      setState("error");
      setMessage(
        error instanceof Error
          ? error.message
          : "We could not submit the request. Please try again.",
      );
    }
  }

  return (
    <form onSubmit={submit} className="space-y-5" noValidate>
      <label className="block text-sm font-medium">
        Service needed <span aria-hidden="true">*</span>
        <select
          className={fieldStyle}
          value={values.serviceType}
          onChange={(e) => update("serviceType", e.target.value as ServiceType)}
        >
          {(["irrigation", "threshing", "milling", "haulage"] as const).map((service) => (
            <option key={service} value={service}>
              {service[0].toUpperCase() + service.slice(1)}
            </option>
          ))}
        </select>
      </label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium">
          Farm or plot <span aria-hidden="true">*</span>
          <input
            className={fieldStyle}
            required
            value={values.farmOrPlot}
            onChange={(e) => update("farmOrPlot", e.target.value)}
          />
        </label>
        <label className="text-sm font-medium">
          Location <span aria-hidden="true">*</span>
          <input
            className={fieldStyle}
            required
            value={values.location}
            onChange={(e) => update("location", e.target.value)}
            autoComplete="address-level2"
          />
        </label>
      </div>
      <label className="block text-sm font-medium">
        Preferred service date <span aria-hidden="true">*</span>
        <input
          className={fieldStyle}
          required
          type="date"
          value={values.requestedDate}
          onChange={(e) => update("requestedDate", e.target.value)}
        />
      </label>
      <label className="block text-sm font-medium">
        Availability or timing <span className="font-normal text-[var(--muted)]">(optional)</span>
        <input
          className={fieldStyle}
          value={values.availabilityNotes}
          onChange={(e) => update("availabilityNotes", e.target.value)}
          placeholder="For example, mornings or after harvest"
        />
      </label>
      <label className="block text-sm font-medium">
        Additional notes <span className="font-normal text-[var(--muted)]">(optional)</span>
        <textarea
          className={fieldStyle}
          rows={3}
          value={values.notes}
          onChange={(e) => update("notes", e.target.value)}
        />
      </label>
      <p className="text-sm text-[var(--muted)]">
        Your account role is verified when the request is submitted. By submitting, you confirm that
        these details are accurate.
      </p>
      {state !== "idle" && (
        <div
          role={state === "error" ? "alert" : "status"}
          className={
            state === "error"
              ? "rounded-md border border-red-200 bg-red-50 p-3 text-sm text-red-800"
              : "rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-900"
          }
        >
          {state === "submitting" ? "Submitting your request…" : message}
        </div>
      )}
      <button
        disabled={state === "submitting"}
        className="inline-flex w-full justify-center rounded-md bg-[var(--brand)] px-4 py-2.5 font-medium text-white hover:bg-[#10543b] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
        type="submit"
      >
        {state === "submitting" ? "Submitting…" : "Submit request"}
      </button>
    </form>
  );
}
