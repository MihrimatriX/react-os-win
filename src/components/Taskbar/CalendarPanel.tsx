import React, { useEffect, useState } from "react";
import {
  Bell,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Monitor,
  Play,
  Shield,
  X,
} from "../Common/FluentIcons";
import { useSystem } from "../../context/SystemContext";
import { notify, onNotify } from "../../notifications";
import { getPreferences, relativeTime } from "../../preferences";
import { AppWindowIcon } from "../Common/Win11Icons";
import "./calendar.css";

type NotificationItem = {
  id: string;
  icon: "shield" | "monitor" | "app";
  appId?: string;
  title: string;
  body: string;
  time: number;
};

const initialNotifications = (): NotificationItem[] => [
  {
    id: "sec",
    icon: "shield" as const,
    title: "Windows Güvenliği",
    body: "Cihazınız güvende. Tehdit algılanmadı.",
    time: Date.now(),
  },
  {
    id: "upd",
    icon: "monitor" as const,
    title: "Windows Update",
    body: "Sisteminiz güncel.",
    time: getPreferences().lastUpdateCheck,
  },
];

export const CalendarPanel: React.FC = () => {
  const { isCalendarOpen } = useSystem();
  const [now, setNow] = useState(new Date());
  const [viewDate, setViewDate] = useState(
    () => new Date(new Date().getFullYear(), new Date().getMonth(), 1),
  );
  const [selectedDay, setSelectedDay] = useState<number | null>(null);
  const [notifications, setNotifications] = useState(initialNotifications);
  const [wasOpen, setWasOpen] = useState(isCalendarOpen);
  const [calendarCollapsed, setCalendarCollapsed] = useState(false);
  const [focusMinutes, setFocusMinutes] = useState(30);
  const [focusEndsAt, setFocusEndsAt] = useState<number | null>(null);

  // Panel stays mounted while closed: jump back to the current month on open.
  if (isCalendarOpen !== wasOpen) {
    setWasOpen(isCalendarOpen);
    if (isCalendarOpen) {
      const today = new Date();
      setNow(today);
      setViewDate(new Date(today.getFullYear(), today.getMonth(), 1));
      setSelectedDay(null);
    }
  }

  useEffect(
    () =>
      onNotify((n) =>
        setNotifications((list) => [
          {
            id: n.id,
            icon: "app",
            appId: n.appId,
            title: n.appName,
            body: n.body ? `${n.title}. ${n.body}` : n.title,
            time: n.time,
          },
          ...list,
        ]),
      ),
    [],
  );

  useEffect(() => {
    if (!isCalendarOpen) return;
    const interval = window.setInterval(() => setNow(new Date()), 15000);
    return () => window.clearInterval(interval);
  }, [isCalendarOpen]);

  useEffect(() => {
    if (focusEndsAt === null) return;
    const remaining = focusEndsAt - Date.now();
    const timer = window.setTimeout(() => {
      setFocusEndsAt(null);
      notify({
        appName: "Odaklanma",
        title: "Odaklanma oturumu tamamlandı",
        body: "İyi iş. Kısa bir ara verebilirsiniz.",
      });
    }, Math.max(0, remaining));
    return () => window.clearTimeout(timer);
  }, [focusEndsAt]);

  if (!isCalendarOpen) return null;

  // Win11 calendar card header: "4 Aralık Perşembe"
  const todayLabel = now.toLocaleDateString("tr-TR", {
    day: "numeric",
    month: "long",
    weekday: "long",
  });
  const focusRemaining =
    focusEndsAt === null ? 0 : Math.max(1, Math.round((focusEndsAt - now.getTime()) / 60000));

  const year = viewDate.getFullYear();
  const month = viewDate.getMonth();
  const monthName = viewDate.toLocaleDateString("tr-TR", {
    month: "long",
    year: "numeric",
  });
  const weekdayNames = ["Pt", "Sa", "Ça", "Pe", "Cu", "Ct", "Pz"];
  const firstDayIndex = new Date(year, month, 1).getDay();
  const startDay = firstDayIndex === 0 ? 6 : firstDayIndex - 1;
  const days = Array.from({ length: 42 }, (_, index) => {
    const date = new Date(year, month, index - startDay + 1);
    return {
      date,
      day: date.getDate(),
      isCurrentMonth: date.getMonth() === month,
      isToday:
        date.getFullYear() === now.getFullYear() &&
        date.getMonth() === now.getMonth() &&
        date.getDate() === now.getDate(),
    };
  });

  const moveMonth = (direction: number) => {
    setViewDate((current) => {
      const next = new Date(
        current.getFullYear(),
        current.getMonth() + direction,
        1,
      );
      return next;
    });
    setSelectedDay(null);
  };

  return (
    <div
      className="calendar-panel-stack"
      role="dialog"
      aria-label="Bildirimler ve takvim"
      onClick={(event) => event.stopPropagation()}
    >
    <section className="flyout-card notification-center-card glass" aria-label="Bildirimler">
      <div className="notifications-section">
        <div className="notifications-header">
          <span className="notif-title">
            Bildirimler
            {notifications.length > 0 && (
              <span className="notification-count">{notifications.length}</span>
            )}
          </span>
          <button
            type="button"
            className="clear-all-btn"
            onClick={() => setNotifications([])}
            disabled={notifications.length === 0}
          >
            Tümünü temizle
          </button>
        </div>

        {notifications.length > 0 ? (
          <div className="notifications-list">
            {notifications.map((notification) => (
              <article className="notif-card" key={notification.id}>
                <div className="notif-card-top">
                  <span className="notif-card-icon" aria-hidden>
                    {notification.icon === "app" && notification.appId ? (
                      <AppWindowIcon appId={notification.appId} size={18} />
                    ) : notification.icon === "shield" ? (
                      <Shield size={18} />
                    ) : (
                      <Monitor size={18} />
                    )}
                  </span>
                  <div className="notif-card-text">
                    <div className="notif-card-header">
                      <span className="notif-app-name">{notification.title}</span>
                      <span className="notif-time">
                        {relativeTime(notification.time, Math.max(now.getTime(), notification.time))}
                      </span>
                    </div>
                    <div className="notif-card-body">{notification.body}</div>
                  </div>
                  <button
                    type="button"
                    className="notif-dismiss"
                    aria-label="Bildirimi kapat"
                    onClick={() =>
                      setNotifications((prev) =>
                        prev.filter((item) => item.id !== notification.id),
                      )
                    }
                  >
                    <X size={14} />
                  </button>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="notifications-empty" role="status">
            <Bell size={28} strokeWidth={1.5} />
            <span>Yeni bildirim yok</span>
          </div>
        )}
      </div>

    </section>

    <section className="flyout-card calendar-card glass" aria-label="Takvim">
      <div className="calendar-card-header">
        <span className="calendar-card-date">{todayLabel}</span>
        <button
          type="button"
          className="calendar-collapse-btn"
          onClick={() => setCalendarCollapsed((v) => !v)}
          aria-expanded={!calendarCollapsed}
          aria-label={calendarCollapsed ? "Takvimi genişlet" : "Takvimi daralt"}
        >
          {calendarCollapsed ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
        </button>
      </div>

      {!calendarCollapsed && (
      <div className="calendar-section">
        <div className="calendar-month-header">
          <button
            type="button"
            className="calendar-today-button"
            onClick={() => {
              setViewDate(new Date(now.getFullYear(), now.getMonth(), 1));
              setSelectedDay(now.getDate());
            }}
          >
            {monthName}
          </button>
          <div className="calendar-navigation">
            <button
              type="button"
              onClick={() => moveMonth(-1)}
              aria-label="Önceki ay"
            >
              <ChevronLeft size={16} />
            </button>
            <button
              type="button"
              onClick={() => moveMonth(1)}
              aria-label="Sonraki ay"
            >
              <ChevronRight size={16} />
            </button>
          </div>
        </div>

        <div className="calendar-weekdays-grid" aria-hidden="true">
          {weekdayNames.map((name) => (
            <div key={name} className="weekday-label">
              {name}
            </div>
          ))}
        </div>

        <div className="calendar-days-grid" role="grid">
          {days.map((item) => (
            <button
              type="button"
              key={item.date.toISOString()}
              className={`calendar-day-cell ${!item.isCurrentMonth ? "other-month" : ""} ${item.isToday ? "today" : ""} ${selectedDay === item.day && item.isCurrentMonth ? "selected" : ""}`}
              onClick={() => {
                if (!item.isCurrentMonth) {
                  setViewDate(
                    new Date(item.date.getFullYear(), item.date.getMonth(), 1),
                  );
                }
                setSelectedDay(item.day);
              }}
              aria-label={item.date.toLocaleDateString("tr-TR", {
                day: "numeric",
                month: "long",
                year: "numeric",
              })}
              aria-current={item.isToday ? "date" : undefined}
              aria-selected={
                selectedDay === item.day && item.isCurrentMonth
              }
              role="gridcell"
            >
              <span className="day-number">{item.day}</span>
            </button>
          ))}
        </div>
      </div>
      )}

      <div className="focus-footer">
        {focusEndsAt === null ? (
          <>
            <div className="focus-stepper">
              <button
                type="button"
                onClick={() => setFocusMinutes((m) => Math.max(5, m - 5))}
                aria-label="Odaklanma süresini azalt"
              >
                −
              </button>
              <span className="focus-minutes">{focusMinutes} dk</span>
              <button
                type="button"
                onClick={() => setFocusMinutes((m) => Math.min(240, m + 5))}
                aria-label="Odaklanma süresini artır"
              >
                +
              </button>
            </div>
            <button
              type="button"
              className="focus-start-btn"
              onClick={() => setFocusEndsAt(Date.now() + focusMinutes * 60000)}
            >
              <Play size={14} />
              <span>Odaklan</span>
            </button>
          </>
        ) : (
          <>
            <span className="focus-minutes">Odaklanma: {focusRemaining} dk kaldı</span>
            <button
              type="button"
              className="focus-start-btn"
              onClick={() => setFocusEndsAt(null)}
            >
              <span>Durdur</span>
            </button>
          </>
        )}
      </div>
    </section>
    </div>
  );
};

export default CalendarPanel;
