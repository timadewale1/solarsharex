/** Canonical lifecycle from the product brief. Server transitions will be added incrementally. */
export type EnergyRequestStatus =
  | "draft"
  | "broadcast"
  | "claimed"
  | "equipment_selected"
  | "time_proposed"
  | "operator_assigned"
  | "operator_change_requested"
  | "customer_time_confirmation"
  | "confirmed"
  | "requested"
  | "demand_building"
  | "matched"
  | "accepted"
  | "en_route"
  | "in_progress"
  | "completed"
  | "verified"
  | "paid"
  | "cancelled";
export type ServiceType = "irrigation" | "threshing" | "milling" | "haulage";
export type AppRole = "farmer" | "booking_agent" | "operator" | "operations" | "admin";

export interface CreateEnergyRequestInput {
  serviceType: ServiceType;
  farmOrPlot: string;
  location: string;
  requestedDate: string;
  availabilityNotes?: string;
  notes?: string;
}

export interface EnergyRequest {
  requestId: string;
  status: EnergyRequestStatus;
  createdAt: string;
}

export interface CreateEnergyRequestResult {
  requestId: string;
  status: "requested";
  createdAt: string;
}
