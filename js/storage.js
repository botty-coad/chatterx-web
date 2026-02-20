// Local Storage Management
class StorageManager {
    constructor() {
        this.prefix = 'chatterx_';
    }

    // User data
    setUser(uid, name, emoji, publicKey) {
        localStorage.setItem(this.prefix + 'uid', uid);
        localStorage.setItem(this.prefix + 'name', name);
        localStorage.setItem(this.prefix + 'emoji', emoji);
        localStorage.setItem(this.prefix + 'publicKey', publicKey);
    }

    getUser() {
        return {
            uid: localStorage.getItem(this.prefix + 'uid'),
            name: localStorage.getItem(this.prefix + 'name'),
            emoji: localStorage.getItem(this.prefix + 'emoji'),
            publicKey: localStorage.getItem(this.prefix + 'publicKey')
        };
    }

    // Room data
    setCurrentRoom(roomId, roomName) {
        localStorage.setItem(this.prefix + 'room_id', roomId);
        localStorage.setItem(this.prefix + 'room_name', roomName);
    }

    getCurrentRoom() {
        return {
            id: localStorage.getItem(this.prefix + 'room_id'),
            name: localStorage.getItem(this.prefix + 'room_name')
        };
    }

    // Hidden messages
    addHiddenMessage(roomId, messageId) {
        const key = this.prefix + 'hidden_' + roomId;
        let hidden = JSON.parse(localStorage.getItem(key) || '[]');
        if (!hidden.includes(messageId)) {
            hidden.push(messageId);
            localStorage.setItem(key, JSON.stringify(hidden));
        }
    }

    getHiddenMessages(roomId) {
        const key = this.prefix + 'hidden_' + roomId;
        return JSON.parse(localStorage.getItem(key) || '[]');
    }

    // Offline queue
    addToOfflineQueue(message) {
        const key = this.prefix + 'offline_queue';
        let queue = JSON.parse(localStorage.getItem(key) || '[]');
        queue.push({ ...message, timestamp: Date.now() });
        localStorage.setItem(key, JSON.stringify(queue));
    }

    getOfflineQueue() {
        const key = this.prefix + 'offline_queue';
        return JSON.parse(localStorage.getItem(key) || '[]');
    }

    clearOfflineQueue() {
        localStorage.removeItem(this.prefix + 'offline_queue');
    }

    // Draft messages
    setDraft(roomId, text) {
        localStorage.setItem(this.prefix + 'draft_' + roomId, text);
    }

    getDraft(roomId) {
        return localStorage.getItem(this.prefix + 'draft_' + roomId) || '';
    }

    clearDraft(roomId) {
        localStorage.removeItem(this.prefix + 'draft_' + roomId);
    }

    // Last read message
    setLastRead(roomId, messageId) {
        localStorage.setItem(this.prefix + 'lastread_' + roomId, messageId);
    }

    getLastRead(roomId) {
        return localStorage.getItem(this.prefix + 'lastread_' + roomId);
    }

    // Preferences
    setPreference(key, value) {
        localStorage.setItem(this.prefix + 'pref_' + key, JSON.stringify(value));
    }

    getPreference(key, defaultValue = null) {
        const value = localStorage.getItem(this.prefix + 'pref_' + key);
        return value ? JSON.parse(value) : defaultValue;
    }

    // Clear all data
    clearAll() {
        Object.keys(localStorage).forEach(key => {
            if (key.startsWith(this.prefix)) {
                localStorage.removeItem(key);
            }
        });
    }
}

const storage = new StorageManager();
