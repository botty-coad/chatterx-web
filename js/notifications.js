// Push Notifications & Service Worker Integration
class NotificationManager {
    constructor() {
        this.permission = 'default';
        this.initializeNotifications();
    }

    async initializeNotifications() {
        if (!('Notification' in window)) {
            console.log('Notifications not supported');
            return;
        }

        this.permission = Notification.permission;

        if (this.permission === 'default') {
            this.requestPermission();
        }

        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.addEventListener('message', (event) => {
                if (event.data.type === 'NOTIFICATION_CLICK') {
                    this.handleNotificationClick(event.data);
                }
            });
        }
    }

    async requestPermission() {
        if (!('Notification' in window)) return;

        try {
            const permission = await Notification.requestPermission();
            this.permission = permission;

            if (permission === 'granted') {
                // Setup Firebase messaging if available
                if (messaging) {
                    try {
                        const token = await messaging.getToken({
                            vapidKey: 'Your_VAPID_Key_Here' // Add your VAPID key from Firebase Console
                        });
                        console.log('FCM Token:', token);
                        // Store token in Firebase for later use
                        if (currentUser) {
                            db.ref(`users/${currentUser.uid}/fcmToken`).set(token);
                        }
                    } catch (e) {
                        console.log('FCM setup failed:', e);
                    }
                }
            }
        } catch (e) {
            console.error('Permission request error:', e);
        }
    }

    // Show notification for incoming message
    showMessageNotification(messageData) {
        if (this.permission !== 'granted' || document.hasFocus()) {
            return;
        }

        const options = {
            body: messageData.text || '[Media Message]',
            icon: '💬',
            badge: '💬',
            tag: 'message-' + messageData.uid,
            requireInteraction: false,
            actions: [
                { action: 'reply', title: 'Reply' },
                { action: 'dismiss', title: 'Dismiss' }
            ],
            data: {
                roomId: currentRoom.id,
                messageId: messageData.id,
                userId: messageData.uid
            }
        };

        if ('serviceWorker' in navigator) {
            navigator.serviceWorker.controller.postMessage({
                type: 'SHOW_NOTIFICATION',
                title: messageData.emoji + ' ' + messageData.name,
                options: options
            });
        } else {
            new Notification(messageData.emoji + ' ' + messageData.name, options);
        }
    }

    // Show typing notification
    showTypingNotification(userName) {
        if (this.permission !== 'granted' || document.hasFocus()) {
            return;
        }

        const options = {
            body: userName + ' is typing...',
            icon: '✏️',
            tag: 'typing-' + userName,
            requireInteraction: false,
            silent: true
        };

        new Notification('ChatterX', options);
    }

    // Show status notification
    showStatusNotification(title, message) {
        if (this.permission !== 'granted') {
            return;
        }

        const options = {
            body: message,
            icon: '💬',
            tag: 'status',
            requireInteraction: false
        };

        new Notification(title, options);
    }

    handleNotificationClick(data) {
        // Handle notification click - bring app to focus
        if (data.action === 'reply') {
            window.focus();
            document.getElementById('message-input').focus();
        }
    }
}

const notificationManager = new NotificationManager();

// Listen to incoming messages and show notifications
function setupNotificationListeners() {
    if (!currentRoom) return;

    roomRefs.msgs.limitToLast(1).on('child_added', (snap) => {
        const message = snap.val();
        
        // Don't notify for own messages
        if (message.uid === currentUser.uid) return;

        // Show notification
        notificationManager.showMessageNotification({
            ...message,
            id: snap.key
        });

        // Play sound
        playNotificationSound();
    });
}

// Notification sound
function playNotificationSound() {
    try {
        const audioContext = new (window.AudioContext || window.webkitAudioContext)();
        
        const oscillator = audioContext.createOscillator();
        const gainNode = audioContext.createGain();

        oscillator.connect(gainNode);
        gainNode.connect(audioContext.destination);

        oscillator.frequency.value = 800;
        oscillator.type = 'sine';

        gainNode.gain.setValueAtTime(0.3, audioContext.currentTime);
        gainNode.gain.exponentialRampToValueAtTime(0.01, audioContext.currentTime + 0.1);

        oscillator.start(audioContext.currentTime);
        oscillator.stop(audioContext.currentTime + 0.1);
    } catch (e) {
        console.log('Sound playback failed');
    }
}

// Badge notifications (for unread count)
function updateBadge(count) {
    if ('setAppBadge' in navigator) {
        if (count > 0) {
            navigator.setAppBadge(count);
        } else {
            navigator.clearAppBadge();
        }
    }
}

// Setup notification listeners after chat is initialized
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        setupNotificationListeners();
    }, 2000);
});

// Web API for notifications
window.ChatterXAPI = {
    // Allow PWA to access notification functions
    showNotification: (title, options) => {
        if (notificationManager.permission === 'granted') {
            new Notification(title, options);
        }
    },
    
    updateBadge: updateBadge,
    
    requestNotificationPermission: () => {
        return notificationManager.requestPermission();
    }
};
