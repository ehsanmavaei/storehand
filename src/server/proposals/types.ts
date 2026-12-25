export const PROPOSAL_TTL_MS = 24 * 60 * 60 * 1000;
export const MAX_PROPOSAL_PRODUCTS = 100;

export type ProposalType =
  | "discount"
  | "price"
  | "stock"
  | "status"
  | "description"
  | "undo";

export type ProposalStatus =
  | "pending"
  | "applied"
  | "rejected"
  | "expired"
  | "stale"
  | "failed";

export type ProposalItem = {
  productId: string;
  productName: string;
  productVersion: number;
  variantId?: string;
  variantTitle?: string;
  sku?: string;
  variantVersion?: number;
  oldPriceMinor?: number;
  newPriceMinor?: number;
  oldSalePriceMinor?: number;
  newSalePriceMinor?: number;
  oldStock?: number;
  newStock?: number;
  oldStatus?: "draft" | "active" | "archived";
  newStatus?: "draft" | "active" | "archived";
  oldDescription?: string;
  newDescription?: string;
};

export type ProposalPreview = {
  title: string;
  timezone: string;
  currency: string;
  startsAt?: string;
  endsAt?: string;
  warning?: string;
  items: ProposalItem[];
  itemCount: number;
  changeCount: number;
  discount?: {
    percent: number;
    startsAt: string;
    endsAt: string;
    productIds: string[];
  };
  undoAction?:
    | "cancel-discount"
    | "restore-prices"
    | "restore-stock"
    | "restore-status"
    | "restore-description";
  reversesProposalId?: string;
};

export type ProposalRecord = {
  id: string;
  storeId: string;
  conversationId: string | null;
  type: string;
  input: unknown;
  preview: ProposalPreview;
  status: ProposalStatus;
  expiresAt: Date;
  decidedAt: Date | null;
  appliedAt: Date | null;
  error: string | null;
  reversesProposalId: string | null;
  createdAt: Date;
};

export class ProposalError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ProposalError";
  }
}

export class ProposalNotFoundError extends Error {
  constructor() {
    super("Proposal not found.");
    this.name = "ProposalNotFoundError";
  }
}
