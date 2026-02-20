// UI Management
let currentUser = null;
let currentRoom = null;
let isConnected = false;
let selectedEmoji = '💬';
const emojis = ['😊', '🚀', '🔥', '💎', '⚡', '🌟', '🎯', '💪', '🎨', '🌈', '🎭', '🎪', '🦸', '🧠', '🤖'];

// Initialize app
async function initializeApp() {
    // Check if user exists
    const user = storage.getUser();
    
    if (!user.uid) {
        // First time user
        showRoomModal();
    } else {
        // Existing user - get from storage
        currentUser = user;
        const room = storage.getCurrentRoom();
        if (room.id) {
            loadRoom(room.id);
        } else {
            showRoomModal();
        }
    }

    // Setup connection monitoring
    connectionRef.on('value', snap => {
        isConnected = snap.val() === true;
        updateConnectionStatus();
    });

    // Handle visibility changes
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) {
            syncOfflineMessages();
        }
    });
}

// Room Modal
function showRoomModal() {
    document.getElementById('room-modal-overlay').classList.add('show');
    populateEmojiPicker();
}

function closeRoomModal() {
    document.getElementById('room-modal-overlay').classList.remove('show');
}

function populateEmojiPicker() {
    const picker = document.getElementById('emoji-picker');
    picker.innerHTML = '';
    emojis.forEach(emoji => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.textContent = emoji;
        btn.style.padding = '12px';
        btn.style.fontSize = '20px';
        btn.style.background = 'rgba(255,255,255,0.1)';
        btn.style.border = '1px solid var(--border-color)';
        btn.style.borderRadius = '8px';
        btn.style.cursor = 'pointer';
        btn.style.transition = 'all 0.2s ease';
        btn.onclick = () => {
            selectedEmoji = emoji;
            document.querySelectorAll('#emoji-picker button').forEach(b => {
                b.style.background = 'rgba(255,255,255,0.1)';
                b.style.transform = 'scale(1)';
            });
            btn.style.background = 'var(--primary)';
            btn.style.transform = 'scale(1.2)';
        };
        picker.appendChild(btn);
    });
}

async function createRoom() {
    const nameInput = document.getElementById('user-name-input');
    const roomNameInput = document.getElementById('room-name-input');
    
    if (!nameInput.value.trim()) {
        showToast('Please enter your name');
        return;
    }

    // Generate user ID and keys
    const uid = Math.random().toString(36).slice(2, 10);
    const keypair = cryptoManager.generateKeyPair();

    currentUser = {
        uid,
        name: nameInput.value.trim(),
        emoji: selectedEmoji,
        publicKey: keypair.publicKey
    };

    // Save to storage
    storage.setUser(uid, currentUser.name, currentUser.emoji, currentUser.publicKey);

    // Create or join room
    let roomId = roomNameInput.value.trim();
    if (!roomId) {
        roomId = Math.random().toString(36).slice(2, 8);
    }

    // Initialize room references
    initializeRoomRefs(roomId);

    // Create room if doesn't exist
    await getOrCreateRoom(roomId);

    // Store room info
    currentRoom = { id: roomId, name: roomNameInput.value.trim() || 'Room ' + roomId };
    storage.setCurrentRoom(roomId, currentRoom.name);

    closeRoomModal();
    loadRoom(roomId);
}

async function loadRoom(roomId) {
    currentRoom = { id: roomId, name: storage.getCurrentRoom().name };
    
    // Update header
    document.getElementById('room-name').textContent = currentRoom.name || roomId;

    // Initialize listeners
    await initializeChatListeners();
    updatePresence();
    
    // Restore draft
    const draft = storage.getDraft(roomId);
    if (draft) {
        document.getElementById('message-input').value = draft;
    }

    // Sync offline messages
    syncOfflineMessages();

    showToast('Connected to ' + currentRoom.name);
}

// Update online status
function updateConnectionStatus() {
    const dot = document.querySelector('.status-dot');
    if (isConnected) {
        dot.style.background = 'var(--success)';
    } else {
        dot.style.background = 'var(--warning)';
    }
}

// Update presence
function updatePresence() {
    if (!currentUser || !isConnected) return;

    const myRef = roomRefs.pres.child(currentUser.uid);
    myRef.onDisconnect().remove();
    
    myRef.set({
        name: currentUser.name,
        emoji: currentUser.emoji,
        state: document.hidden ? 'background' : 'active',
        ts: firebase.database.ServerValue.TIMESTAMP
    });
}

// Listen to presence changes
function listenToPresence() {
    roomRefs.pres.on('value', snap => {
        const users = snap.val() || {};
        const activeUsers = Object.values(users).filter(u => u && u.state === 'active');
        document.getElementById('online-count').textContent = Math.max(1, activeUsers.length) + ' Online';
    });
}

// Show toast notification
function showToast(message) {
    const toast = document.getElementById('toast');
    toast.textContent = message;
    toast.classList.add('show');
    setTimeout(() => {
        toast.classList.remove('show');
    }, 3000);
}

// Context menu
let selectedMessageId = null;
let selectedMessageData = null;

function showContextMenu(messageId, messageData, event) {
    event.preventDefault();
    selectedMessageId = messageId;
    selectedMessageData = messageData;

    const menu = document.getElementById('context-menu');
    menu.innerHTML = '';

    // Copy option
    const copyItem = document.createElement('div');
    copyItem.className = 'context-item';
    copyItem.textContent = '📋 Copy';
    copyItem.onclick = () => {
        navigator.clipboard.writeText(messageData.text || '');
        showToast('Copied!');
        hideContextMenu();
    };
    menu.appendChild(copyItem);

    // Reply option
    const replyItem = document.createElement('div');
    replyItem.className = 'context-item';
    replyItem.textContent = '↩️ Reply';
    replyItem.onclick = () => {
        setReply(messageId, messageData);
        hideContextMenu();
    };
    menu.appendChild(replyItem);

    // Delete for me
    const delItem = document.createElement('div');
    delItem.className = 'context-item danger';
    delItem.textContent = '🗑️ Delete for Me';
    delItem.onclick = () => {
        deleteForMe(messageId);
        hideContextMenu();
    };
    menu.appendChild(delItem);

    // Delete for everyone (if own message)
    if (messageData.uid === currentUser.uid) {
        const delEveryoneItem = document.createElement('div');
        delEveryoneItem.className = 'context-item danger';
        delEveryoneItem.textContent = '⛔ Delete for Everyone';
        delEveryoneItem.onclick = () => {
            deleteForEveryone(messageId);
            hideContextMenu();
        };
        menu.appendChild(delEveryoneItem);
    }

    menu.style.display = 'block';
    menu.style.left = event.pageX + 'px';
    menu.style.top = event.pageY + 'px';
}

function hideContextMenu() {
    document.getElementById('context-menu').style.display = 'none';
}

// Copy room link
function copyRoomLink() {
    const link = location.origin + location.pathname + '#' + currentRoom.id;
    navigator.clipboard.writeText(link);
    showToast('Room link copied! Share it with others');
}

// Room info
function showRoomInfo() {
    document.getElementById('room-info-overlay').classList.add('show');
    loadRoomMembers();
}

function closeRoomInfo() {
    document.getElementById('room-info-overlay').classList.remove('show');
}

async function loadRoomMembers() {
    const container = document.getElementById('room-members');
    container.innerHTML = '<p style="color: var(--text-secondary);">Loading members...</p>';

    try {
        const snap = await roomRefs.pres.once('value');
        const users = snap.val() || {};

        if (Object.keys(users).length === 0) {
            container.innerHTML = '<p style="color: var(--text-secondary);">No members yet</p>';
            return;
        }

        container.innerHTML = '';
        Object.entries(users).forEach(([uid, user]) => {
            if (!user) return;
            
            const div = document.createElement('div');
            div.style.cssText = 'padding: 12px; background: rgba(255,255,255,0.05); border-radius: 8px; margin-bottom: 8px; display: flex; align-items: center; gap: 12px;';
            div.innerHTML = `
                <span style="font-size: 24px;">${user.emoji}</span>
                <div>
                    <div style="font-weight: 600;">${user.name}</div>
                    <div style="font-size: 12px; color: var(--text-secondary);">${user.state}</div>
                </div>
            `;
            container.appendChild(div);
        });
    } catch (e) {
        container.innerHTML = '<p style="color: var(--danger);">Error loading members</p>';
    }
}

// Menu toggle
function toggleMenu() {
    // Add menu options
    showToast('Menu coming soon!');
}

// Document click to close context menu
document.addEventListener('click', () => {
    hideContextMenu();
});

// Initialize when DOM is ready
if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
} else {
    initializeApp();
}
