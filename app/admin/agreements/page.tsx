"use client";
import Link from "next/link";
import { useState } from "react";
import { AppShell } from "@/components/app-shell";
import { AdminBackButton } from "@/components/admin-back-button";
import { PendingActionButton } from "@/components/pending-actions";
import { AdminDataList } from "@/components/admin-data-list";
import { useAdminCollection } from "@/components/use-admin-collection";
import { demoAgreements } from "@/lib/admin-demo-data";
import { generateAssignmentAgreementPdf } from "@/lib/booking-actions";
export default function AdminAgreements() {
  const rows = useAdminCollection("assignmentAgreements", demoAgreements);
  const [downloadError, setDownloadError] = useState("");
  async function downloadAgreement(agreementId: string) {
    try {
      setDownloadError("");
      const result = await generateAssignmentAgreementPdf(agreementId);
      window.location.assign(result.downloadUrl);
    } catch {
      setDownloadError("The agreement could not be generated or downloaded.");
    }
  }
  return (
    <AppShell>
      <main className="space-y-5 py-6">
        <AdminBackButton fallback="/admin" />
        <h1 className="text-2xl font-extrabold">Assignment agreements</h1>
        <p className="text-sm text-[var(--muted)]">
          Review operator percentage agreements and signature state.
        </p>
        {downloadError && (
          <p role="status" className="border border-red-200 bg-red-50 p-3 text-xs text-red-800">
            {downloadError}
          </p>
        )}
        <AdminDataList
          rows={rows}
          searchFields={["status"]}
          filters={[
            {
              field: "status",
              label: "Status",
              options: ["sent", "owner_signed", "operator_signed", "locked", "active"].map(
                (value) => ({ label: value.replaceAll("_", " "), value }),
              ),
            },
          ]}
          emptyMessage="No agreements found."
        >
          {(visibleRows) => (
            <div className="overflow-x-auto border border-[var(--line)] bg-white">
              <table className="w-full min-w-[700px] text-left text-xs">
                <thead className="border-b bg-[#f6f8f4] text-[10px] uppercase text-[var(--muted)]">
                  <tr>
                    <th className="p-4">Agreement</th>
                    <th>Equipment</th>
                    <th>Owner</th>
                    <th>Operator</th>
                    <th>Status</th>
                    <th>PDF</th>
                  </tr>
                </thead>
                <tbody>
                  {visibleRows.map((a) => (
                    <tr key={a.id} className="border-t">
                      <td className="p-4">
                        <Link
                          href={`/admin/agreements/${a.id}`}
                          className="font-bold text-[var(--brand)]"
                        >
                          {a.id}
                        </Link>
                      </td>
                      <td>
                        {a.equipmentId ? (
                          <Link
                            href={`/admin/equipment/${a.equipmentId}`}
                            className="text-[var(--brand)]"
                          >
                            {a.equipmentId}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {a.ownerId ? (
                          <Link href={`/admin/users/${a.ownerId}`} className="text-[var(--brand)]">
                            {a.ownerId}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td>
                        {a.operatorId ? (
                          <Link
                            href={`/admin/users/${a.operatorId}`}
                            className="text-[var(--brand)]"
                          >
                            {a.operatorId}
                          </Link>
                        ) : (
                          "—"
                        )}
                      </td>
                      <td className="capitalize">
                        {String(a.status || "draft").replaceAll("_", " ")}
                      </td>
                      <td>
                        <PendingActionButton
                          type="button"
                          onClick={() => downloadAgreement(a.id)}
                          pendingLabel="Preparing PDF…"
                          className="font-bold text-[var(--brand)]"
                        >
                          Download PDF
                        </PendingActionButton>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </AdminDataList>
      </main>
    </AppShell>
  );
}
