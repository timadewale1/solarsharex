"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { doc, onSnapshot } from "firebase/firestore";
import { useParams } from "next/navigation";
import { OperatorShell } from "@/components/operator-shell";
import { PendingActionButton, PendingForm, PendingSubmitButton } from "@/components/pending-actions";
import {
  advanceServiceRequestProgress,
  completeServiceRequest,
  requestScheduleChange,
} from "@/lib/booking-actions";
import { getFirebaseFirestore } from "@/lib/firebase/client";

export default function JobDetail() {
  const { requestId } = useParams<{ requestId: string }>();
  const [job, setJob] = useState<any>(null);
  const [status, setStatus] = useState("");
  const [change, setChange] = useState(false);

  useEffect(() => {
    return onSnapshot(
      doc(getFirebaseFirestore(), "serviceRequests", requestId),
      (snapshot) => setJob(snapshot.exists() ? { id: snapshot.id, ...snapshot.data() } : null),
      () => setJob(null),
    );
  }, [requestId]);

  async function complete() {
    setStatus("Completing job…");
    try {
      await completeServiceRequest(requestId);
      setStatus("Job marked complete. The booking agent can now review the work.");
    } catch (error) {
      setStatus(
        error instanceof Error
          ? error.message
          : "Completion failed. Confirm this job is assigned to you.",
      );
    }
  }

  async function advance(status: "en_route" | "in_progress") {
    setStatus(status === "en_route" ? "Updating travel status…" : "Starting work…");
    try {
      await advanceServiceRequestProgress(requestId, status);
      setStatus(status === "en_route" ? "Your travel status is shared." : "Work started.");
    } catch (error) {
      setStatus(error instanceof Error ? error.message : "Could not update this job’s progress.");
    }
  }

  async function schedule(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setStatus("Sending schedule request…");
    try {
      await requestScheduleChange({
        requestId,
        proposedDate: String(data.get("date")),
        reason: String(data.get("reason")),
      });
      setStatus("Your suggested time has been sent to the equipment owner.");
      setChange(false);
    } catch {
      setStatus("Schedule request failed.");
    }
  }

  if (!job)
    return (
      <OperatorShell title="Job details">
        <div className="rounded-xl border border-dashed border-[#c9ddcc] bg-white p-8 text-center text-sm text-[#718078]">
          We couldn’t find this job. It may have been removed, or you may no longer have access to
          it.
        </div>
      </OperatorShell>
    );

  return (
    <OperatorShell title="Job details" eyebrow="Active job">
      <div className="space-y-5">
        <Link href="/operator/jobs" className="text-xs font-bold text-[#2d8242]">
          ← Back to jobs
        </Link>
        <section className="rounded-xl border border-[#dce6dc] bg-white p-5 sm:p-7">
          <span className="rounded-full bg-[#e6f3f6] px-2 py-1 text-[10px] font-bold text-[#237c91]">
            {String(job.status || "Assigned").replaceAll("_", " ")}
          </span>
          <h2 className="mt-3 text-2xl font-extrabold">{job.serviceType || "Service job"}</h2>
          <p className="mt-1 text-sm text-[#718078]">
            {job.location || "Location pending"} ·{" "}
            {job.confirmedDate || job.requestedDate || "Schedule pending"}
          </p>
          <div className="mt-7 grid gap-3 sm:grid-cols-3">
            {[
              [
                "Equipment",
                job.equipmentName || (job.equipmentId ? "Assigned equipment" : "Pending"),
              ],
              ["Owner", job.ownerName || "Equipment owner"],
              ["Location", job.location || "Pending"],
            ].map(([label, value]) => (
              <div className="rounded-lg bg-[#f1f7ef] p-4" key={label}>
                <p className="text-[10px] uppercase text-[#718078]">{label}</p>
                <p className="mt-2 text-sm font-bold">{value}</p>
              </div>
            ))}
          </div>
          <div className="mt-7 flex flex-wrap gap-2">
            {job.status === "confirmed" && (
              <PendingActionButton
                type="button"
                onClick={() => advance("en_route")}
                pendingLabel="Updating travel status…"
                className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
              >
                Mark on the way
              </PendingActionButton>
            )}
            {job.status === "en_route" && (
              <PendingActionButton
                type="button"
                onClick={() => advance("in_progress")}
                pendingLabel="Starting work…"
                className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
              >
                Start work
              </PendingActionButton>
            )}
            {job.status === "in_progress" && (
              <PendingActionButton
                type="button"
                onClick={complete}
                pendingLabel="Completing job…"
                className="rounded-lg bg-[#2d8242] px-4 py-3 text-xs font-bold text-white"
              >
                Mark completed
              </PendingActionButton>
            )}
            {["operator_assigned", "confirmed"].includes(job.status) && (
              <button
                type="button"
                onClick={() => setChange(true)}
                className="rounded-lg border border-[#dce6dc] px-4 py-3 text-xs font-bold"
              >
                Request different time
              </button>
            )}
            <Link
              href={`/operator/messages?request=${requestId}`}
              className="rounded-lg border border-[#dce6dc] px-4 py-3 text-xs font-bold"
            >
              Message owner
            </Link>
          </div>
          {change && (
            <PendingForm onSubmit={schedule} className="mt-5 rounded-lg bg-[#f6f8f4] p-4">
              <label className="block text-xs font-bold">
                Proposed date and time
                <input
                  required
                  name="date"
                  type="datetime-local"
                  className="mt-2 w-full rounded-lg border p-3 text-sm"
                />
              </label>
              <label className="mt-3 block text-xs font-bold">
                Reason
                <textarea
                  required
                  name="reason"
                  className="mt-2 w-full rounded-lg border p-3 text-sm"
                />
              </label>
              <PendingSubmitButton
                pendingLabel="Sending request…"
                className="mt-3 rounded-lg bg-[#173c2b] px-4 py-2 text-xs font-bold text-white"
              >
                Send request
              </PendingSubmitButton>
            </PendingForm>
          )}
          {status && (
            <p
              role="status"
              className="mt-5 rounded-lg bg-[#eef5ed] p-3 text-xs font-semibold text-[#28743b]"
            >
              {status}
            </p>
          )}
        </section>
      </div>
    </OperatorShell>
  );
}
