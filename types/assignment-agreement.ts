export type AssignmentAgreementStatus =
  "draft" | "sent" | "owner_signed" | "operator_signed" | "locked" | "voided";

export interface AssignmentAgreement {
  agreementId: string;
  equipmentId: string;
  ownerId: string;
  operatorId: string;
  operatorSharePercent: number;
  status: AssignmentAgreementStatus;
  documentPath?: string;
  ownerSignedAt?: string;
  operatorSignedAt?: string;
  lockedAt?: string;
  /** The signed agreement is immutable once both parties have signed. */
  locked: boolean;
}
