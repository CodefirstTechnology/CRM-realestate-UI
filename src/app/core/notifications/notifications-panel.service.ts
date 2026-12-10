import { computed, inject, Injectable, signal } from '@angular/core';
import { RealEstateApiService } from '../services/real-estate-api.service';

export interface NotificationItem {
  id: string;
  title: string;
  body: string;
  timeLabel: string;
  category: 'deal' | 'task' | 'message' | 'system';
  read: boolean;
}

@Injectable({ providedIn: 'root' })
export class NotificationsPanelService {
  private readonly api = inject(RealEstateApiService);
  private lastTrigger: HTMLElement | null = null;

  readonly open = signal(false);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);
  readonly notifications = signal<NotificationItem[]>([]);
  readonly unreadCount = computed(() => this.notifications().filter((n) => !n.read).length);

  toggle(trigger?: HTMLElement): void {
    if (trigger) this.lastTrigger = trigger;
    const next = !this.open();
    this.open.set(next);
    if (next) this.refresh();
  }

  close(opts?: { restoreFocus?: boolean }): void {
    this.open.set(false);
    if (opts?.restoreFocus) {
      queueMicrotask(() => this.lastTrigger?.focus());
    }
  }

  refresh(): void {
    this.loading.set(true);
    this.error.set(null);
    this.api.getTasks('overdue').subscribe({
      next: (tasks) => {
        const mapped: NotificationItem[] = tasks.map((t) => ({
          id: `task-${t.id}`,
          title: t.title,
          body: `${t.taskType} · Due ${new Date(t.dueAt).toLocaleString('en-IN')}`,
          timeLabel: t.isOverdue ? 'Overdue' : 'Due',
          category: 'task',
          read: false,
        }));
        this.notifications.set(mapped);
        this.loading.set(false);
      },
      error: () => {
        this.loading.set(false);
      },
    });
  }

  markRead(id: string): void {
    this.notifications.update((list) => list.map((n) => (n.id === id ? { ...n, read: true } : n)));
  }

  markAllRead(): void {
    this.notifications.update((list) => list.map((n) => ({ ...n, read: true })));
  }
}
