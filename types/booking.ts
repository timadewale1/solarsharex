export interface FarmerProfile {
  farmerId: string;
  bookingAgentId: string;
  name: string;
  phone: string;
  community: string;
  farmLocation: string;
  farmSize?: string;
  notes?: string;
  createdAt?: string;
}
export type OrderStatus =
  | "draft"
  | "ready_to_broadcast"
  | "broadcast"
  | "claimed"
  | "in_progress"
  | "completed"
  | "verified"
  | "cancelled";
export interface BookingOrder {
  orderId: string;
  bookingAgentId: string;
  requestIds: string[];
  serviceType: string;
  community: string;
  requestedDate: string;
  status: OrderStatus;
}
