import { useState } from 'react';
import { AppNotification, type User } from '../types';
import { mutateServer } from './serverSync';

export interface UseNotificationsDeps {
  currentUser: User | null;
  isAuthenticated: boolean;
  authHeaders: (extra?: Record<string, string>) => Record<string, string>;
}

export function useNotifications({ currentUser, isAuthenticated, authHeaders }: UseNotificationsDeps) {
  // Notifications : chargées depuis l'API, mises en cache localStorage, enrichies via Socket.io.
  const [notifications, setNotifications] = useState<AppNotification[]>(() => {
    try {
      // Versioning du cache : les notifications mises en cache AVANT l'ajout des
      // champs groupId/conversationId ne savent pas router le clic (un message de
      // groupe ouvrait alors un DM avec l'expediteur). On purge l'ancien cache une
      // fois pour forcer un re-chargement frais depuis le serveur.
      const NOTIF_CACHE_V = '2';
      if (localStorage.getItem('plume_notifications_v') !== NOTIF_CACHE_V) {
        localStorage.removeItem('plume_notifications');
        localStorage.setItem('plume_notifications_v', NOTIF_CACHE_V);
        return [];
      }
      return JSON.parse(localStorage.getItem('plume_notifications') || '[]');
    } catch {
      return [];
    }
  });

  const saveNotifications = (nextNotifications: AppNotification[]) => {
    setNotifications(nextNotifications);
    localStorage.setItem('plume_notifications', JSON.stringify(nextNotifications));
  };

  const createLocalNotification = (notificationData: Omit<AppNotification, 'id' | 'createdAt' | 'read'>) => {
    if (!notificationData.targetUserId || notificationData.targetUserId === notificationData.actorId) return;

    const nextNotification: AppNotification = {
      ...notificationData,
      id: `notification_${Date.now()}_${Math.random().toString(36).slice(2)}`,
      createdAt: new Date().toISOString(),
      read: false,
    };

    saveNotifications([nextNotification, ...notifications].slice(0, 120));
  };

  const handleMarkNotificationsRead = (type?: AppNotification['type'] | AppNotification['type'][] | 'all') => {
    if (!currentUser) return;
    const matchesType = (t: AppNotification['type']) =>
      !type || type === 'all' ? true : Array.isArray(type) ? type.includes(t) : t === type;
    const nextNotifications = notifications.map((notification) => {
      if (notification.targetUserId !== currentUser.id) return notification;
      if (matchesType(notification.type)) {
        return { ...notification, read: true };
      }
      return notification;
    });

    saveNotifications(nextNotifications);

    if (isAuthenticated) {
      // Filtre par type : on n'envoie au serveur QUE les ids concernés (sinon
      // tout repassait « lu » au rechargement).
      const isAll = !type || type === 'all';
      const ids = isAll ? undefined : notifications
        .filter((n) => n.targetUserId === currentUser.id && !n.read && matchesType(n.type))
        .map((n) => n.id);
      if (ids && ids.length === 0) return;
      // mutateServer rejoue la requete si le reseau ou le serveur flanche
      // (sinon le badge revenait au prochain rechargement).
      mutateServer('PUT', `/api/notifications/${currentUser.id}/read-all`, ids ? { ids } : undefined);
    }
  };

  return { notifications, setNotifications, saveNotifications, createLocalNotification, handleMarkNotificationsRead };
}
