import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import type { PermissionModuleGroup, RoleDetail, RoleListItem, RolePermissionAssignment } from '../auth/permission.models';

export interface UserListItem {
  id: number;
  fullName: string;
  email: string;
  phone: string;
  roleId: number | null;
  role: string;
  isActive: boolean;
  createdAt: string;
  lastActiveAt?: string | null;
  firstLoginAt?: string | null;
  isOnline: boolean;
}

export interface PropertyItem {
  id: number;
  propertyCode: string;
  title: string;
  projectName: string;
  propertyType: 'Plot' | 'Flat' | 'Villa' | 'Commercial' | string;
  transactionType: 'Buy' | 'Rent' | string;
  locality: string;
  city: string;
  pincode: string;
  address: string;
  reraNumber: string;
  carpetAreaSqft?: number | null;
  builtupAreaSqft?: number | null;
  plotAreaSqft?: number | null;
  bhkConfig: string;
  askingPrice: number;
  pricePerSqft?: number | null;
  isNegotiable: boolean;
  ownerContactId?: number | null;
  ownerName?: string | null;
  ownerMobile?: string | null;
  status: 'Available' | 'Hold' | 'Sold' | 'Rented' | string;
  assignedAgentId?: number | null;
  assignedAgentName?: string | null;
  facing: string;
  floorNumber: string;
  possessionStatus: string;
  description: string;
  primaryImageUrl?: string | null;
  createdAt: string;
}

export interface WhatsAppMessageItem {
  id: number;
  leadId: number;
  waMessageId?: string;
  direction: 'Inbound' | 'Outbound' | string;
  messageType: string;
  body: string;
  mediaUrl?: string;
  deliveryStatus: string;
  sentByUserId?: number;
  sentByUserName?: string;
  createdAt: string;
}

export interface LeadItem {
  id: number;
  leadCode: string;
  firstName: string;
  lastName: string;
  fullName: string;
  mobile: string;
  email: string;
  lookingFor: 'Buy' | 'Rent' | string;
  preferredPropertyType: string;
  preferredLocations: string;
  budgetMin?: number | null;
  budgetMax?: number | null;
  preferredBhk: string;
  leadSource: string;
  campaignName: string;
  platform?: string;
  purchaseTimeline?: string;
  buyerPurpose?: string;
  financingType?: string;
  preferredVisitSlot?: string;
  matchedPropertyId?: number | null;
  freeReplyWindowExpiresAt?: string | null;
  status: string;
  lostReason: string;
  leadOwnerId?: number | null;
  leadOwnerName: string;
  nextFollowupAt?: string | null;
  notes: string;
  createdAt: string;
  updatedAt: string;
}

export interface SiteVisitItem {
  id: number;
  visitCode: string;
  leadId: number;
  leadName: string;
  leadMobile: string;
  propertyId: number;
  propertyCode: string;
  propertyTitle: string;
  locality: string;
  city: string;
  agentId?: number | null;
  agentName: string;
  scheduledAt: string;
  completedAt?: string | null;
  pickupRequired: boolean;
  visitStatus: string;
  buyerInterest: string;
  outcome?: string;
  feedbackNotes: string;
  nextFollowupAt?: string | null;
}

export interface SiteVisitOutcomeResponse {
  id: number;
  visitCode: string;
  visitStatus: string;
  buyerInterest?: string;
  outcome?: string;
  dealId?: number | null;
  dealCreated?: boolean;
}

export interface DashboardDateVisitItem {
  id: number;
  visitCode: string;
  scheduledAt: string;
  visitStatus: string;
  pickupRequired: boolean;
  buyerInterest: string;
  feedbackNotes: string;
  leadId: number;
  buyerName: string;
  buyerMobile: string;
  buyerEmail: string;
  budgetMin?: number | null;
  budgetMax?: number | null;
  preferredBhk: string;
  leadSource: string;
  propertyId: number;
  propertyCode: string;
  propertyTitle: string;
  propertyLocality: string;
  advisorName: string;
}

export interface DashboardVisitsByDateResponse {
  date: string;
  totalCount: number;
  scheduledCount: number;
  completedCount: number;
  visits: DashboardDateVisitItem[];
}

export interface DealItem {
  id: number;
  dealNumber: string;
  title: string;
  leadId?: number | null;
  leadName?: string | null;
  buyerContactId?: number | null;
  buyerName: string;
  buyerMobile: string;
  propertyId?: number | null;
  propertyCode?: string | null;
  propertyTitle?: string | null;
  propertyType?: string | null;
  transactionType?: string | null;
  propertyStatus?: string | null;
  locality?: string | null;
  dealOwnerId?: number | null;
  dealOwnerName: string;
  sourceSiteVisitId?: number | null;
  sourceVisitCode?: string | null;
  agreedPrice: number;
  tokenAmount: number;
  tokenPaidAt?: string | null;
  tokenPaymentMode: string;
  commissionPercent: number;
  commissionAmount: number;
  commissionStatus: string;
  status: string;
  lostReason?: string;
  expectedCloseDate?: string | null;
  createdAt: string;
  verifiedDocsCount?: number;
  totalDocsCount?: number;
  verifiedDocTypes?: string[];
  totalAmountPaid?: number;
  hasOverdueMilestones?: boolean;
  hasPendingMilestones?: boolean;
  visitedStages?: string[];
}

export interface DealStageUpdatePayload {
  status: string;
  lostReason?: string;
  comment?: string;
  tokenAmount?: number;
  tokenPaidAt?: string;
  tokenPaymentMode?: string;
  paymentReference?: string;
}

export interface ContactItem {
  id: number;
  contactType: string;
  salutation: string;
  firstName: string;
  lastName: string;
  fullName: string;
  mobile: string;
  alternateMobile: string;
  email: string;
  city: string;
  locality: string;
  address: string;
  panNumber: string;
  reraBrokerId: string;
  notes: string;
  ownerUserId?: number | null;
  ownerName: string;
}

export interface FollowUpTaskItem {
  id: number;
  title: string;
  description: string;
  taskType: string;
  status: string;
  priority: string;
  dueAt: string;
  completedAt?: string | null;
  isOverdue: boolean;
  isEscalatedToAdmin: boolean;
  assigneeUserId?: number | null;
  assigneeName: string;
  relatedLeadId?: number | null;
  relatedLeadName?: string | null;
  relatedSiteVisitId?: number | null;
  relatedVisitCode?: string | null;
  relatedDealId?: number | null;
  relatedDealNumber?: string | null;
}

export interface LocalityItem {
  id: number;
  name: string;
  city: string;
  state: string;
  pincode: string;
  isActive: boolean;
}

export interface CompanyProfileData {
  brandName: string;
  companyName: string;
  tagline: string;
  reraRegNo: string;
  gstin: string;
  logoContentType: string;
  logoBase64?: string | null;
  faviconContentType: string;
  faviconBase64?: string | null;
  address: string;
  contactNumber: string;
  email: string;
  website: string;
  bankName: string;
  accountNumber: string;
  ifscCode: string;
  branchName: string;
  signatoryName: string;
  signatoryMobile: string;
  jurisdiction: string;
  terms: { title: string; body: string }[];
}

@Injectable({ providedIn: 'root' })
export class RealEstateApiService {
  private readonly http = inject(HttpClient);
  private readonly base = environment.apiUrl.replace(/\/$/, '');

  // Dashboard
  getDashboardSummary(): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${this.base}/dashboard/summary`);
  }
  getDashboardSiteVisitsByDate(date?: string): Observable<DashboardVisitsByDateResponse> {
    let params = new HttpParams();
    if (date && date.trim()) params = params.set('date', date.trim());
    return this.http.get<DashboardVisitsByDateResponse>(`${this.base}/dashboard/site-visits-by-date`, { params });
  }

  // Properties
  getProperties(filters: Record<string, string | number | undefined> = {}): Observable<PropertyItem[]> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') params = params.set(k, String(v));
    }
    return this.http.get<PropertyItem[]>(`${this.base}/properties`, { params });
  }
  getProperty(id: number): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${this.base}/properties/${id}`);
  }
  createProperty(body: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.base}/properties`, body);
  }
  updateProperty(id: number, body: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.put<Record<string, unknown>>(`${this.base}/properties/${id}`, body);
  }
  addPropertyMedia(id: number, body: Record<string, unknown>): Observable<unknown> {
    return this.http.post(`${this.base}/properties/${id}/media`, body);
  }
  removePropertyMedia(id: number, mediaId: number): Observable<unknown> {
    return this.http.delete(`${this.base}/properties/${id}/media/${mediaId}`);
  }
  deleteProperty(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/properties/${id}`);
  }

  // Buyer Leads
  getLeads(filters: Record<string, string | number | undefined> = {}): Observable<LeadItem[]> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v !== undefined && v !== null && String(v).trim() !== '') params = params.set(k, String(v));
    }
    return this.http.get<LeadItem[]>(`${this.base}/leads`, { params });
  }
  getLead(id: number): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${this.base}/leads/${id}`);
  }
  getLeadWhatsAppMessages(id: number): Observable<{
    leadId: number;
    waId?: string;
    waProfileName?: string;
    freeReplyWindowExpiresAt?: string;
    isWindowActive: boolean;
    messages: WhatsAppMessageItem[];
  }> {
    return this.http.get<any>(`${this.base}/leads/${id}/whatsapp/messages`);
  }
  sendLeadWhatsAppMessage(
    id: number,
    payload: { body: string; messageType?: string; mediaUrl?: string },
  ): Observable<WhatsAppMessageItem> {
    return this.http.post<WhatsAppMessageItem>(`${this.base}/leads/${id}/whatsapp/send`, payload);
  }
  createLead(body: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.base}/leads`, body);
  }
  updateLead(id: number, body: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.put<Record<string, unknown>>(`${this.base}/leads/${id}`, body);
  }
  updateLeadStatus(id: number, status: string, lostReason?: string): Observable<unknown> {
    return this.http.patch(`${this.base}/leads/${id}/status`, { status, lostReason });
  }
  assignLeadOwner(id: number, leadOwnerId: number | null): Observable<unknown> {
    return this.http.patch(`${this.base}/leads/${id}/assign`, { leadOwnerId });
  }
  importLeads(file: File): Observable<{ imported: number; skipped: number }> {
    const fd = new FormData();
    fd.append('file', file);
    return this.http.post<{ imported: number; skipped: number }>(`${this.base}/leads/import`, fd);
  }
  exportLeadsUrl(format: 'xlsx' | 'csv', userId: string): string {
    return `${this.base}/leads/export?format=${format}&userId=${encodeURIComponent(userId)}`;
  }
  deleteLead(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/leads/${id}`);
  }

  // Site Visits
  getSiteVisits(tab = 'all', search = '', date = ''): Observable<SiteVisitItem[]> {
    let params = new HttpParams().set('tab', tab);
    if (search.trim()) params = params.set('search', search.trim());
    if (date.trim()) params = params.set('date', date.trim());
    return this.http.get<SiteVisitItem[]>(`${this.base}/site-visits`, { params });
  }
  scheduleSiteVisit(body: Record<string, unknown>): Observable<SiteVisitOutcomeResponse> {
    return this.http.post<SiteVisitOutcomeResponse>(`${this.base}/site-visits`, body);
  }
  updateSiteVisit(id: number, body: Record<string, unknown>): Observable<SiteVisitOutcomeResponse> {
    return this.http.put<SiteVisitOutcomeResponse>(`${this.base}/site-visits/${id}`, body);
  }
  completeSiteVisit(id: number, body: Record<string, unknown>): Observable<SiteVisitOutcomeResponse> {
    return this.http.post<SiteVisitOutcomeResponse>(`${this.base}/site-visits/${id}/complete`, body);
  }
  deleteSiteVisit(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/site-visits/${id}`);
  }

  // Deals & Bookings
  getDeals(filters: Record<string, string | undefined> = {}): Observable<DealItem[]> {
    let params = new HttpParams();
    for (const [k, v] of Object.entries(filters)) {
      if (v && v.trim()) params = params.set(k, v.trim());
    }
    return this.http.get<DealItem[]>(`${this.base}/deals`, { params });
  }
  getDeal(id: number): Observable<Record<string, unknown>> {
    return this.http.get<Record<string, unknown>>(`${this.base}/deals/${id}`);
  }
  createDeal(body: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.post<Record<string, unknown>>(`${this.base}/deals`, body);
  }
  updateDeal(id: number, body: Record<string, unknown>): Observable<Record<string, unknown>> {
    return this.http.put<Record<string, unknown>>(`${this.base}/deals/${id}`, body);
  }
  updateDealStage(
    id: number,
    statusOrPayload: string | DealStageUpdatePayload,
    lostReason?: string,
    comment?: string,
  ): Observable<unknown> {
    const body: DealStageUpdatePayload = typeof statusOrPayload === 'string'
      ? { status: statusOrPayload, lostReason, comment }
      : statusOrPayload;
    return this.http.patch(`${this.base}/deals/${id}/stage`, body);
  }
  addMilestone(dealId: number, body: Record<string, unknown>): Observable<unknown> {
    return this.http.post(`${this.base}/deals/${dealId}/milestones`, body);
  }
  updateMilestone(dealId: number, milestoneId: number, body: Record<string, unknown>): Observable<unknown> {
    return this.http.put(`${this.base}/deals/${dealId}/milestones/${milestoneId}`, body);
  }
  addDealDocument(dealId: number, body: Record<string, unknown>): Observable<unknown> {
    return this.http.post(`${this.base}/deals/${dealId}/documents`, body);
  }
  verifyDealDocument(dealId: number, docId: number, isVerified: boolean, fileUrl?: string): Observable<unknown> {
    return this.http.patch(`${this.base}/deals/${dealId}/documents/${docId}/verify`, { isVerified, fileUrl });
  }
  deleteDeal(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/deals/${id}`);
  }

  // Contacts
  getContacts(contactType = '', search = ''): Observable<ContactItem[]> {
    let params = new HttpParams();
    if (contactType.trim()) params = params.set('contactType', contactType.trim());
    if (search.trim()) params = params.set('search', search.trim());
    return this.http.get<ContactItem[]>(`${this.base}/contacts`, { params });
  }
  createContact(body: Record<string, unknown>): Observable<ContactItem> {
    return this.http.post<ContactItem>(`${this.base}/contacts`, body);
  }
  updateContact(id: number, body: Record<string, unknown>): Observable<ContactItem> {
    return this.http.put<ContactItem>(`${this.base}/contacts/${id}`, body);
  }
  deleteContact(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/contacts/${id}`);
  }

  // Follow-ups & Tasks
  getTasks(filter = 'all'): Observable<FollowUpTaskItem[]> {
    return this.http.get<FollowUpTaskItem[]>(`${this.base}/tasks`, { params: new HttpParams().set('filter', filter) });
  }
  createTask(body: Record<string, unknown>): Observable<unknown> {
    return this.http.post(`${this.base}/tasks`, body);
  }
  updateTask(id: number, body: Record<string, unknown>): Observable<unknown> {
    return this.http.put(`${this.base}/tasks/${id}`, body);
  }
  completeTask(id: number): Observable<unknown> {
    return this.http.patch(`${this.base}/tasks/${id}/complete`, {});
  }
  deleteTask(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/tasks/${id}`);
  }

  // Comments & Activities
  addComment(entityType: string, entityId: number, body: string): Observable<unknown> {
    return this.http.post(`${this.base}/comments`, { entityType, entityId, body });
  }

  // Users, Roles, Settings, Master Data, Webhooks
  getUsers(): Observable<UserListItem[]> {
    return this.http.get<UserListItem[]>(`${this.base}/auth/users`);
  }
  getAdvisors(): Observable<UserListItem[]> {
    const params = new HttpParams().set('advisorsOnly', 'true');
    return this.http.get<UserListItem[]>(`${this.base}/auth/users`, { params }).pipe(
      map((list) => list.filter((u) => u.isActive && (u.role ?? '').trim().toLowerCase() !== 'admin')),
    );
  }
  updateUser(id: number, body: Record<string, unknown>): Observable<unknown> {
    return this.http.put(`${this.base}/auth/users/${id}`, body);
  }
  deleteUser(id: number, password: string): Observable<unknown> {
    return this.http.delete(`${this.base}/auth/users/${id}`, { body: { password } });
  }
  getRoles(): Observable<RoleListItem[]> {
    return this.http.get<RoleListItem[]>(`${this.base}/rbac/roles`);
  }
  getRoleDetail(id: number): Observable<RoleDetail> {
    return this.http.get<RoleDetail>(`${this.base}/rbac/roles/${id}`);
  }
  getPermissions(): Observable<PermissionModuleGroup[]> {
    return this.http.get<PermissionModuleGroup[]>(`${this.base}/rbac/permissions`);
  }
  createRole(name: string, description: string): Observable<RoleListItem> {
    return this.http.post<RoleListItem>(`${this.base}/rbac/roles`, { name, description, isActive: true });
  }
  updateRolePermissions(id: number, permissions: RolePermissionAssignment[]): Observable<RoleDetail> {
    return this.http.put<RoleDetail>(`${this.base}/rbac/roles/${id}/permissions`, { permissions });
  }
  getCompanyProfile(): Observable<CompanyProfileData> {
    return this.http.get<CompanyProfileData>(`${this.base}/company-profile`);
  }
  updateCompanyProfile(body: Record<string, unknown>): Observable<CompanyProfileData> {
    return this.http.put<CompanyProfileData>(`${this.base}/company-profile`, body);
  }
  getLocalities(): Observable<LocalityItem[]> {
    return this.http.get<LocalityItem[]>(`${this.base}/master-data/localities`);
  }
  createLocality(body: Record<string, unknown>): Observable<LocalityItem> {
    return this.http.post<LocalityItem>(`${this.base}/master-data/localities`, body);
  }
  deleteLocality(id: number): Observable<unknown> {
    return this.http.delete(`${this.base}/master-data/localities/${id}`);
  }
  getWebhookSources(): Observable<{ sources: Record<string, unknown>[]; recentLogs: Record<string, unknown>[] }> {
    return this.http.get<{ sources: Record<string, unknown>[]; recentLogs: Record<string, unknown>[] }>(`${this.base}/lead-sync/sources`);
  }
  updateWebhookSource(id: number, body: Record<string, unknown>): Observable<unknown> {
    return this.http.put(`${this.base}/lead-sync/sources/${id}`, body);
  }
  testWebhookLead(provider: 'meta' | 'whatsapp', payload: Record<string, unknown>): Observable<unknown> {
    return this.http.post(`${this.base}/webhooks/${provider}/leads`, payload);
  }
}
