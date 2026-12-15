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

export interface DealReadinessInput {
  status: string;
  agreedPrice: number;
  propertyId?: number | null;
  buyerContactId?: number | null;
  leadId?: number | null;
  verifiedDocTypes?: string[];
  totalAmountPaid?: number;
  hasOverdueMilestones?: boolean;
  hasPendingMilestones?: boolean;
  hasDueUnpaidMilestones?: boolean;
  pendingMilestoneTitles?: string[];
  overdueMilestoneTitles?: string[];
  dueUnpaidMilestoneTitles?: string[];
}

export interface StageTransitionClassification {
  allowed: boolean;
  isNoOp: boolean;
  isTerminalReopen: boolean;
  requiresComment: boolean;
  requiresLostReason: boolean;
  disabledReason?: string;
}

export interface ParsedDealStageError {
  code: string;
  message: string;
  targetStage?: string;
  missingRequirements: string[];
}

const PROGRESSION_ORDER: Record<string, number> = {
  'Token Paid': 0,
  Agreement: 1,
  'Loan Processing': 2,
  Registration: 3,
  'Closed Won': 4,
};

export function getNextSequentialStage(currentStage: string): string | null {
  switch (currentStage) {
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
): StageTransitionClassification {
  if (currentStage === targetStage) {
    return {
      allowed: true,
      isNoOp: true,
      isTerminalReopen: false,
      requiresComment: false,
      requiresLostReason: false,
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
        disabledReason: `Reopening from ${currentStage} requires deals.reopen permission`,
      };
    }
    return {
      allowed: true,
      isNoOp: false,
      isTerminalReopen: true,
      requiresComment: true,
      requiresLostReason: targetStage === 'Lost',
    };
  }

  if (targetStage === 'Lost') {
    return {
      allowed: true,
      isNoOp: false,
      isTerminalReopen: false,
      requiresComment: false,
      requiresLostReason: true,
    };
  }

  if (targetStage === 'Hold') {
    return {
      allowed: true,
      isNoOp: false,
      isTerminalReopen: false,
      requiresComment: false,
      requiresLostReason: false,
    };
  }

  let requiresComment = false;
  if (currentStage === 'Hold') {
    requiresComment = targetStage !== 'Agreement';
  } else if (currentStage in PROGRESSION_ORDER && targetStage in PROGRESSION_ORDER) {
    requiresComment = PROGRESSION_ORDER[targetStage] - PROGRESSION_ORDER[currentStage] !== 1;
  }

  return {
    allowed: true,
    isNoOp: false,
    isTerminalReopen: false,
    requiresComment,
    requiresLostReason: false,
  };
}

export function evaluateDealStageGates(deal: DealReadinessInput, targetStage: string): string[] {
  const missing: string[] = [];
  const verifiedSet = new Set((deal.verifiedDocTypes ?? []).map((d) => d.trim().toLowerCase()));
  const hasDoc = (docType: string) => verifiedSet.has(docType.toLowerCase());
  const agreedPrice = Number(deal.agreedPrice ?? 0);
  const totalPaid = Number(deal.totalAmountPaid ?? 0);

  switch (targetStage) {
    case 'Agreement':
      if (agreedPrice <= 0) missing.push('Set Agreed Price greater than ₹0');
      if (!deal.propertyId) missing.push('Link a Property to this booking');
      if (!deal.buyerContactId && !deal.leadId) missing.push('Link a Buyer Contact or Buyer Lead');
      if (!hasDoc('KYC ID')) missing.push('Verify document: KYC ID');
      if (!hasDoc('Token Receipt')) missing.push('Verify document: Token Receipt');
      break;

    case 'Loan Processing':
      if (!hasDoc('Sale Agreement')) missing.push('Verify document: Sale Agreement');
      break;

    case 'Registration': {
      if (!hasDoc('Sale Agreement')) missing.push('Verify document: Sale Agreement');
      if (!hasDoc('RERA Doc')) missing.push('Verify document: RERA Doc');

      if (deal.overdueMilestoneTitles?.length) {
        for (const title of deal.overdueMilestoneTitles) {
          missing.push(`Clear overdue milestone: ${title}`);
        }
      } else if (deal.hasOverdueMilestones) {
        missing.push('Clear overdue payment milestones');
      }

      if (deal.dueUnpaidMilestoneTitles?.length) {
        for (const title of deal.dueUnpaidMilestoneTitles) {
          missing.push(`Pay scheduled milestone: ${title}`);
        }
      } else if (deal.hasDueUnpaidMilestones) {
        missing.push('Complete payment milestones scheduled on or before today');
      }

      if (agreedPrice > 0) {
        const required80 = Math.round(agreedPrice * 0.8);
        if (totalPaid < required80) {
          missing.push(`Collect at least 80% of Agreed Price (Paid ₹${totalPaid.toLocaleString('en-IN')} of ₹${required80.toLocaleString('en-IN')})`);
        }
      }
      break;
    }

    case 'Closed Won':
      for (const docType of DEAL_REQUIRED_CLOSING_DOCS) {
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

  const transition = classifyDealTransition(deal.status, optionStage, canReopen);
  if (!transition.allowed) {
    return { disabled: true, title: transition.disabledReason ?? 'Not permitted' };
  }

  const missing = evaluateDealStageGates(deal, optionStage);
  if (missing.length > 0) {
    return {
      disabled: true,
      title: `Blocked — ${missing.join('; ')}`,
    };
  }

  if (transition.isTerminalReopen) {
    return { disabled: false, title: 'Requires reopen reason/comment' };
  }
  if (transition.requiresComment) {
    return { disabled: false, title: 'Requires reason/comment for skip or backward move' };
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
