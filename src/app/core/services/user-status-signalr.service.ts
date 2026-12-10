import { inject, Injectable, NgZone, signal } from '@angular/core';
import { HubConnection, HubConnectionBuilder, HubConnectionState, HttpTransportType, LogLevel } from '@microsoft/signalr';
import { Observable, Subject } from 'rxjs';
import { environment } from '../../../environments/environment';
import { AuthService } from '../auth/auth.service';

export interface UserStatusChangedEvent {
  userId: string | number;
  email?: string | null;
  isOnline: boolean;
  lastActiveAt?: string | null;
  firstLoginAt?: string | null;
}

export interface FollowUpPopupEventDto {
  taskId: number;
  leadId?: number | null;
  leadFormattedId: string;
  buyerName: string;
  mobile: string;
  taskTitle: string;
  dueDate: string;
  minutesOverdue: number;
  isInitialDue: boolean;
}

export interface FollowUpAdminEscalationDto {
  taskId: number;
  leadId?: number | null;
  leadFormattedId: string;
  buyerName: string;
  agentName: string;
  agentUserId: number;
  taskTitle: string;
  dueDate: string;
  minutesOverdue: number;
  severity: string;
  escalatedAt: string;
}

export interface WebhookLeadAlertDto {
  leadId: number;
  leadCode: string;
  buyerName: string;
  mobile: string;
  source: string;
  isNewLead: boolean;
  message: string;
  receivedAt: string;
}

@Injectable({ providedIn: 'root' })
export class UserStatusSignalRService {
  private readonly zone = inject(NgZone);
  private readonly auth = inject(AuthService);

  private hubConnection: HubConnection | null = null;
  private readonly statusChangedSubject = new Subject<UserStatusChangedEvent>();
  public readonly userStatusChanged$: Observable<UserStatusChangedEvent> = this.statusChangedSubject.asObservable();
  private readonly whatsappMessageSubject = new Subject<WebhookLeadAlertDto>();
  public readonly whatsappMessageReceived$: Observable<WebhookLeadAlertDto> = this.whatsappMessageSubject.asObservable();
  private readonly leadReEnquirySubject = new Subject<WebhookLeadAlertDto>();
  public readonly leadReEnquiry$: Observable<WebhookLeadAlertDto> = this.leadReEnquirySubject.asObservable();
  public readonly isConnected = signal(false);
  public readonly activeFollowUpPopup = signal<FollowUpPopupEventDto | null>(null);
  public readonly adminEscalations = signal<FollowUpAdminEscalationDto[]>([]);

  private isStarting = false;

  async start(): Promise<void> {
    if (this.hubConnection?.state === HubConnectionState.Connected || this.isStarting) return;
    const rawHub = (environment.hubUrl || '/hubs').replace(/\/$/, '');
    const hubPath = rawHub.endsWith('/user-status') ? rawHub : `${rawHub}/user-status`;
    const uid = this.auth.user()?.id;
    const hubUrl = `${hubPath}${uid ? `?userId=${uid}` : ''}`;
    this.isStarting = true;

    try {
      if (!this.hubConnection) {
        this.hubConnection = new HubConnectionBuilder()
          .withUrl(hubUrl, {
            transport: HttpTransportType.WebSockets | HttpTransportType.ServerSentEvents | HttpTransportType.LongPolling,
          })
          .withAutomaticReconnect([0, 2000, 5000, 10000, 30000])
          .configureLogging(LogLevel.None)
          .build();

        this.hubConnection.on('UserStatusChanged', (p: UserStatusChangedEvent) => {
          this.zone.run(() => this.statusChangedSubject.next(p));
        });

        this.hubConnection.on('FollowUpReminderPopup', (ev: FollowUpPopupEventDto) => {
          this.zone.run(() => this.activeFollowUpPopup.set(ev));
        });

        this.hubConnection.on('FollowUpAdminEscalation', (ev: FollowUpAdminEscalationDto) => {
          this.zone.run(() => {
            this.adminEscalations.update((list) => [ev, ...list.filter((x) => x.taskId !== ev.taskId)]);
          });
        });

        this.hubConnection.on('WhatsAppMessageReceived', (ev: WebhookLeadAlertDto) => {
          this.zone.run(() => this.whatsappMessageSubject.next(ev));
        });

        this.hubConnection.on('LeadReEnquiry', (ev: WebhookLeadAlertDto) => {
          this.zone.run(() => this.leadReEnquirySubject.next(ev));
        });

        this.hubConnection.onreconnected(() => this.zone.run(() => this.isConnected.set(true)));
        this.hubConnection.onclose(() => this.zone.run(() => this.isConnected.set(false)));
      }

      if (this.hubConnection.state === HubConnectionState.Disconnected) {
        await this.hubConnection.start();
        this.zone.run(() => this.isConnected.set(true));
      }
    } catch {
      this.zone.run(() => this.isConnected.set(false));
    } finally {
      this.isStarting = false;
    }
  }

  async stop(): Promise<void> {
    if (this.hubConnection) {
      try {
        await this.hubConnection.stop();
      } catch {}
      this.zone.run(() => this.isConnected.set(false));
    }
  }

  dismissLocalPopup(): void {
    this.activeFollowUpPopup.set(null);
  }
}
