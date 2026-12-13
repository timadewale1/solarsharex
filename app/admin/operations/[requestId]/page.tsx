import { redirect } from "next/navigation";

export default async function LegacyAdminRequestDetails({
  params,
}: {
  params: Promise<{ requestId: string }>;
}) {
  const { requestId } = await params;
  redirect(`/admin/requests/${requestId}`);
}
