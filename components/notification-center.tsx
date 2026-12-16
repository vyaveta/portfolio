"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { BatteryWidget, CalendarWidget, ClockWidget, WeatherWidget } from "@/components/widgets";
import { useClock } from "@/components/widgets/use-clock";

export type DesktopNotification = {
  id: string;
  /** App the notification belongs to: groups the stack and is opened on click. */
  appId?: string;
  title: string;
  message: string;
  icon: string;
  createdAt: number;
};

type NotificationCenterProps = {
  show: boolean;
  notifications: DesktopNotification[];
  onClose: () => void;
  onClear: () => void;
  onDismiss: (ids: string[]) => void;
  onOpenApp?: (appId: string) => void;
};

const EXIT_MS = 220;

/** "now", "5m ago", then the time, like macOS. */
function relativeTime(time: number, now: number) {
  const minutes = Math.floor((now - time) / 60_000);
  if (minutes < 1) return "now";
  if (minutes < 60) return `${minutes}m ago`;
  return new Date(time).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
}

type Group = { key: string; items: DesktopNotification[] };

function groupByApp(notifications: DesktopNotification[]): Group[] {
  const groups: Group[] = [];
  for (const item of notifications) {
    const key = item.appId ?? item.title;
    const group = groups.find((entry) => entry.key === key);
    if (group) group.items.push(item);
    else groups.push({ key, items: [item] });
  }
  return groups;
}

function NotificationCard({ item, now, onOpen, onDismiss, stacked = 0 }: {
  item: DesktopNotification; now: number; onOpen: () => void; onDismiss: () => void; stacked?: number;
}) {
  return (
    <div className={`nc-card-wrap${stacked ? ` is-stacked stack-${Math.min(stacked, 2)}` : ""}`}>
      <button type="button" className="nc-card nc-notification" onClick={onOpen}>
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img src={item.icon} alt="" />
        <span className="nc-notification-text">
          <span className="nc-notification-head"><strong>{item.title}</strong><time>{relativeTime(item.createdAt, now)}</time></span>
          <span className="nc-notification-body">{item.message}</span>
          {stacked > 0 && <small>{stacked} more {stacked === 1 ? "notification" : "notifications"}</small>}
        </span>
      </button>
      <button type="button" className="nc-dismiss" onClick={onDismiss} aria-label={`Clear ${item.title}`}><X size={10} strokeWidth={3} /></button>
    </div>
  );
}

export default function NotificationCenter({ show, notifications, onClose, onClear, onDismiss, onOpenApp }: NotificationCenterProps) {
  const now = useClock().getTime();
  const [expanded, setExpanded] = useState<string | null>(null);
  const [leaving, setLeaving] = useState(false);

  // Slide out before unmounting.
  const close = () => {
    if (leaving) return;
    setLeaving(true);
    window.setTimeout(() => { setLeaving(false); setExpanded(null); onClose(); }, EXIT_MS);
  };

  useEffect(() => {
    if (!show) return;
    const keydown = (event: KeyboardEvent) => { if (event.key === "Escape") close(); };
    window.addEventListener("keydown", keydown);
    return () => window.removeEventListener("keydown", keydown);
  });

  if (!show) return null;

  const groups = groupByApp(notifications);
  const open = (item: DesktopNotification) => {
    if (item.appId && onOpenApp) { onOpenApp(item.appId); close(); }
  };

  return (
    <div className={`nc-backdrop${leaving ? " is-leaving" : ""}`} onPointerDown={close}>
      <aside className="nc-column" onPointerDown={(event) => event.stopPropagation()} aria-label="Notification Center">
        {groups.length > 0 && (
          <section className="nc-notifications" aria-label="Notifications">
            {notifications.length > 1 && (
              <div className="nc-section-header">
                <button type="button" className="nc-pill" onClick={onClear}>Clear All</button>
              </div>
            )}
            {groups.map((group) => {
              const [latest, ...rest] = group.items;
              if (rest.length === 0 || expanded !== group.key) {
                return (
                  <NotificationCard
                    key={group.key}
                    item={latest}
                    now={now}
                    stacked={rest.length}
                    onOpen={() => (rest.length ? setExpanded(group.key) : open(latest))}
                    onDismiss={() => onDismiss(group.items.map((item) => item.id))}
                  />
                );
              }
              return (
                <div key={group.key} className="nc-group">
                  <div className="nc-group-header">
                    <strong>{latest.title}</strong>
                    <button type="button" className="nc-pill" onClick={() => setExpanded(null)}>Show Less</button>
                    <button type="button" className="nc-pill is-round" onClick={() => { onDismiss(group.items.map((item) => item.id)); setExpanded(null); }} aria-label={`Clear all ${latest.title} notifications`}><X size={11} strokeWidth={2.5} /></button>
                  </div>
                  {group.items.map((item) => (
                    <NotificationCard key={item.id} item={item} now={now} onOpen={() => open(item)} onDismiss={() => onDismiss([item.id])} />
                  ))}
                </div>
              );
            })}
          </section>
        )}

        <section className="nc-widgets" aria-label="Widgets">
          <CalendarWidget compact onOpen={onOpenApp && (() => onOpenApp("calendar"))} />
          <WeatherWidget compact />
          <ClockWidget compact />
          <BatteryWidget compact />
        </section>
      </aside>
    </div>
  );
}
