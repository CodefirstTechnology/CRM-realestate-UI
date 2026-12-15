import { DEAL_PIPELINE_STAGES } from './token-receipt-pdf.config';

export const DEAL_LOST_REASONS = [
  'Price Mismatch',
  'Loan Rejected',
  'Bought Competitor Property',
  'Client Unresponsive',
  'Legal/Title Issue',
  'Other',
] as const;

export const DEAL_REQUIRED_CLOSING_DOCS = [
  'KYC ID',
  'Token Receipt',
  'Allotment Letter',
  'Sale Agreement',
  'RERA Doc',
  'Index II',
] as const;

export const DEAL_REQUIRED_RENT_DOCS = [
  'KYC ID',
  'Token Receipt',
  'Sale Agreement',
] as const;

export interface DealReadinessInput {
  status: string;
  agreedPrice: number;
  tokenAmount?: number;
  propertyId?: number | null;
  propertyStatus?: string | null;
  transactionType?: string | null;
  buyerContactId?: number | null;
  leadId?: number | null;
  verifiedDocTypes?: string[];
  totalAmountPaid?: number;
  hasOverdueMilestones?: boolean;
  hasPendingMilestones?: boolean;
  pendingMilestoneTitles?: string[];
  overdueMilestoneTitles?: string[];
  visitedStages?: string[];
}

export interface StageTransitionClassification {
  allowed: boolean;
  isNoOp: boolean;
  isTerminalReopen: boolean;
  requiresComment: boolean;
  requiresLostReason: boolean;
  requiresTokenDetails: boolean;
  disabledReason?: string;
}

export interface ParsedDealStageError {
  code: string;
  message: string;
  targetStage?: string;
  missingRequirements: string[];
}

const PROGRESSION_ORDER: Record<string, number> = {
  Discussion: 0,
  'Token Paid': 1,
  Agreement: 2,
  'Loan Processing': 3,
  Registration: 4,
  'Closed Won': 5,
};

export function getNextSequentialStage(currentStage: string): string | null {
  switch (currentStage) {
    case 'Discussion':
      return 'Token Paid';
    case 'Token Paid':
    case 'Hold':
      return 'Agreement';
    case 'Agreement':
      return 'Loan Processing';
    case 'Loan Processing':
      return 'Registration';
    case 'Registration':
      return 'Closed Won';
    default:
      return null;
  }
}

export function classifyDealTransition(
  currentStage: string,
  targetStage: string,
  canReopen: boolean,
  tokenAmount = 0,
): StageTransitionClassification {
  if (currentStage === targetStage) {
    return {
      allowed: true,
      isNoOp: true,
      isTerminalReopen: false,
      requiresComment: false,
      requiresLostReason: false,
      requiresTokenDetails: false,
    };
  }

  const isTerminalCurrent = currentStage === 'Closed Won' || currentStage === 'Lost';
  if (isTerminalCurrent) {
    if (!canReopen) {
      return {
        allowed: false,
        isNoOp: false,
        isTerminalReopen: true,
        requiresComment: true,
        requiresLostReason: targetStage === 'Lost',
        requiresTokenDetails: false,
        disabledReason: `Reopening from ${currentStage} requires deals.reopen permission`,
      };
    }
    return {
      allowed: true,
      isNoOp: false,
      isTerminalReopen: true,
      requiresComment: true,
      requiresLostReason: targetStage === 'Lost',
      requiresTokenDetails: targetStage === 'Token Paid' && tokenAmount <= 0,
    };
  }

  if (targetStage === 'Lost') {
    return {
      allowed: true,
      isNoOp: false,
      isTerminalReopen: false,
      requiresComment: false,
      requiresLostReason: true,
      requiresTokenDetails: false,
    };
  }

  // Entering Token Paid from Discussion (or unpaid Hold) opens the Record Booking Token modal
  if (targetStage === 'Token Paid' && (currentStage === 'Discussion' || (currentStage === 'Hold' && tokenAmount <= 0))) {
    return {
      allowed: true,
      isNoOp: false,
      isTerminalReopen: false,
      requiresComment: false,
      requiresLostReason: false,
      requiresTokenDetails: true,
    };
  }

  // Entering Hold from Discussion without token requires an explicit comment
  if (currentStage === 'Discussion' && targetStage === 'Hold' && tokenAmount <= 0) {
    return {
      allowed: true,
      isNoOp: false,
      isTerminalReopen: false,
      requiresComment: true,
      requiresLostReason: false,
      requiresTokenDetails: false,
    };
  }

  if (targetStage === 'Hold') {
    return {
      allowed: true,
      isNoOp: false,
      isTerminalReopen: false,
      requiresComment: false,
      requiresLostReason: false,
      requiresTokenDetails: false,
    };
  }

  let requiresComment = false;
  if (currentStage === 'Hold') {
    requiresComment = targetStage !== 'Token Paid' && targetStage !== 'Agreement';
  } else if (currentStage in PROGRESSION_ORDER && targetStage in PROGRESSION_ORDER) {
    requiresComment = PROGRESSION_ORDER[targetStage] - PROGRESSION_ORDER[currentStage] !== 1;
  }

  return {
    allowed: true,
    isNoOp: false,
    isTerminalReopen: false,
    requiresComment,
    requiresLostReason: false,
    requiresTokenDetails: false,
  };
}

export function evaluateDealStageGates(
  deal: DealReadinessInput,
  targetStage: string,
  options: { checkTokenFields?: boolean } = {},
): string[] {
  const missing: string[] = [];
  const verifiedSet = new Set((deal.verifiedDocTypes ?? []).map((d) => d.trim().toLowerCase()));
  const hasDoc = (docType: string) => verifiedSet.has(docType.toLowerCase());
  const agreedPrice = Number(deal.agreedPrice ?? 0);
  const totalPaid = Number(deal.totalAmountPaid ?? 0);
  const isRent = (deal.transactionType ?? '').toLowerCase() === 'rent';

  const checkPropertyAvailable = () => {
    if (!deal.propertyId) {
      missing.push('Link a Property before locking a booking');
      return;
    }
    if (
      (deal.status === 'Discussion' || deal.status === 'Lost') &&
      deal.propertyStatus &&
      deal.propertyStatus.toLowerCase() !== 'available'
    ) {
      missing.push(`Property must be Available (currently ${deal.propertyStatus})`);
    }
  };

  switch (targetStage) {
    case 'Token Paid':
      if (options.checkTokenFields && Number(deal.tokenAmount ?? 0) <= 0) {
        missing.push('Record Booking Token amount (> ₹0), date, and payment mode');
      }
      checkPropertyAvailable();
      break;

    case 'Hold':
      if (deal.status === 'Discussion' || deal.status === 'Lost') {
        checkPropertyAvailable();
      }
      break;

    case 'Agreement':
      if (agreedPrice <= 0) missing.push('Set Agreed Price greater than ₹0');
      if (!deal.propertyId) missing.push('Link a Property to this booking');
      if (!deal.buyerContactId && !deal.leadId) missing.push('Link a Buyer Contact or Buyer Lead');
      if (!hasDoc('KYC ID')) missing.push('Verify document: KYC ID');
      if (!hasDoc('Token Receipt')) missing.push('Verify document: Token Receipt');
      if (deal.status === 'Discussion' || deal.status === 'Lost') checkPropertyAvailable();
      break;

    case 'Loan Processing':
      if (!hasDoc('Sale Agreement')) missing.push('Verify document: Sale Agreement');
      if (deal.status === 'Discussion' || deal.status === 'Lost') checkPropertyAvailable();
      break;

    case 'Registration':
      if (!hasDoc('Sale Agreement')) missing.push('Verify document: Sale Agreement');
      if (!hasDoc('RERA Doc')) missing.push('Verify document: RERA Doc');

      if (deal.overdueMilestoneTitles?.length) {
        for (const title of deal.overdueMilestoneTitles) {
          missing.push(`Clear overdue milestone: ${title}`);
        }
      } else if (deal.hasOverdueMilestones) {
        missing.push('Clear overdue payment milestones');
      }
      if (deal.status === 'Discussion' || deal.status === 'Lost') checkPropertyAvailable();
      break;

    case 'Closed Won': {
      if (!isRent) {
        const visited = new Set((deal.visitedStages ?? []).map((s) => s.toLowerCase()));
        visited.add(deal.status.toLowerCase());
        if (!visited.has('agreement') || !visited.has('registration')) {
          missing.push('Sale deals must pass through Agreement and Registration before Closed Won');
        }
      }

      const requiredDocs = isRent ? DEAL_REQUIRED_RENT_DOCS : DEAL_REQUIRED_CLOSING_DOCS;
      for (const docType of requiredDocs) {
        if (!hasDoc(docType)) missing.push(`Verify document: ${docType}`);
      }
      if (agreedPrice <= 0) missing.push('Set Agreed Price greater than ₹0');

      if (deal.pendingMilestoneTitles?.length) {
        for (const title of deal.pendingMilestoneTitles) {
          missing.push(`Complete pending milestone: ${title}`);
        }
      } else if (deal.hasPendingMilestones) {
        missing.push('Complete all pending/overdue payment milestones');
      }

      if (agreedPrice > 0 && Math.abs(totalPaid - agreedPrice) > 0.01) {
        missing.push(`Total paid across milestones (₹${totalPaid.toLocaleString('en-IN')}) must equal Agreed Price (₹${agreedPrice.toLocaleString('en-IN')})`);
      }
      break;
    }
  }

  return missing;
}

export function getStageOptionState(
  deal: DealReadinessInput,
  optionStage: (typeof DEAL_PIPELINE_STAGES)[number],
  canReopen: boolean,
): { disabled: boolean; title: string } {
  if (optionStage === deal.status) {
    return { disabled: false, title: 'Current stage' };
  }

  const transition = classifyDealTransition(deal.status, optionStage, canReopen, deal.tokenAmount ?? 0);
  if (!transition.allowed) {
    return { disabled: true, title: transition.disabledReason ?? 'Not permitted' };
  }

  const missing = evaluateDealStageGates(deal, optionStage, { checkTokenFields: false });
  if (missing.length > 0) {
    return {
      disabled: true,
      title: `Blocked — ${missing.join('; ')}`,
    };
  }

  if (transition.requiresTokenDetails) {
    return { disabled: false, title: 'Opens Record Booking Token dialog' };
  }
  if (transition.isTerminalReopen) {
    return { disabled: false, title: 'Requires reopen reason/comment' };
  }
  if (transition.requiresComment) {
    return { disabled: false, title: 'Requires reason/comment' };
  }
  if (transition.requiresLostReason) {
    return { disabled: false, title: 'Requires Lost Reason' };
  }
  return { disabled: false, title: `Move to ${optionStage}` };
}

export function parseDealStageError(err: unknown): ParsedDealStageError {
  const e = err as { error?: unknown; message?: string } | null;
  const body = e?.error as Record<string, unknown> | string | undefined;

  if (body && typeof body === 'object') {
    const missing = Array.isArray(body['missingRequirements'])
      ? (body['missingRequirements'] as unknown[]).map((x) => String(x))
      : [];
    return {
      code: String(body['code'] ?? ''),
      message: String(body['message'] ?? body['title'] ?? 'Stage transition failed.'),
      targetStage: body['targetStage'] ? String(body['targetStage']) : undefined,
      missingRequirements: missing,
    };
  }

  if (typeof body === 'string' && body.trim()) {
    return { code: '', message: body.trim(), missingRequirements: [] };
  }

  return {
    code: '',
    message: e?.message || 'Could not update booking stage.',
    missingRequirements: [],
  };
}
