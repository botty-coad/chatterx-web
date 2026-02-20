// Chat Engine - Real-time messaging with E2E encryption
const messageMap = new Map();
const messageElements = new Map();
let isInitialLoadComplete = false;
let typingTimer = null;

async function initializeChatListeners() {
    const chatScroll = document.getElementById('chat-scroll');
    
    // Clear previous messages
    chatScroll.innerHTML = '';
    messageMap.clear();
    messageElements.clear();

    // Listen for new messages
    roomRefs.msgs.orderByChild('ts').limitToLast(50).on('child_added', async (snap) => {
        const messageId = snap.key;
        const messageData = snap.val();

        // Skip if already rendered or hidden
        if (messageElements.has(messageId) || storage.getHiddenMessages(currentRoom.id).includes(messageId)) {
            return;
        }

        messageMap.set(messageId, messageData);
        await renderMessage(messageId, messageData);
    });

    // Listen for message updates (status, deletions)
    roomRefs.msgs.on('child_changed', async (snap) => {
        const messageId = snap.key;
        const messageData = snap.val();

        messageMap.set(messageId, messageData);

        const el = messageElements.get(messageId);
        if (el) {
            // Update status
            updateMessageStatus(el, messageData);

            // Handle deletion
            if (messageData.deletedForEveryone) {
                el.innerHTML = '<div class="system-message">🚫 This message was deleted</div>';
            }
        }
    });

    // Listen to typing
    listenToTyping();
    listenToPresence();

    isInitialLoadComplete = true;
}

async function renderMessage(messageId, messageData) {
    const chatScroll = document.getElementById('chat-scroll');
    const isMe = messageData.uid === currentUser.uid;

    const messageRow = document.createElement('div');
    messageRow.id = messageId;
    messageRow.className = `message-row ${isMe ? 'me' : 'other'}`;

    // Decrypt message if needed
    let displayText = messageData.text || '';
    if (messageData.encrypted && messageData.encrypted !== 'simple') {
        try {
            displayText = cryptoManager.simpleDecrypt(displayText);
        } catch (e) {
            displayText = '[Encrypted message]';
        }
    }

    // Render message bubble
    const bubble = document.createElement('div');
    bubble.className = `message-bubble ${isMe ? 'me' : 'other'}`;

    if (!isMe) {
        const senderName = document.createElement('div');
        senderName.className = 'sender-name';
        senderName.textContent = messageData.emoji + ' ' + messageData.name;
        bubble.appendChild(senderName);
    }

    // Reply context
    if (messageData.reply) {
        const replyCtx = document.createElement('div');
        replyCtx.className = 'reply-context';
        replyCtx.innerHTML = `
            <div class="reply-context-name">${messageData.reply.emoji || '💬'} ${messageData.reply.name}</div>
            <div class="reply-context-text">${escapeHtml(messageData.reply.text || '')}</div>
        `;
        bubble.appendChild(replyCtx);
    }

    // Message content
    const contentDiv = document.createElement('div');
    contentDiv.className = 'message-content';

    // Handle different message types
    if (messageData.type === 'media') {
        const mediaContainer = document.createElement('div');
        mediaContainer.className = 'media-container';

        if (messageData.mediaType === 'image') {
            const img = document.createElement('img');
            img.src = messageData.mediaUrl;
            img.style.maxWidth = '100%';
            img.style.borderRadius = 'var(--radius-lg)';
            img.onclick = () => openMediaViewer(messageData.mediaUrl);
            mediaContainer.appendChild(img);
        } else if (messageData.mediaType === 'video') {
            const video = document.createElement('video');
            video.src = messageData.mediaUrl;
            video.style.maxWidth = '100%';
            video.style.borderRadius = 'var(--radius-lg)';
            video.controls = true;
            mediaContainer.appendChild(video);
        } else if (messageData.mediaType === 'file') {
            const fileLink = document.createElement('a');
            fileLink.href = messageData.mediaUrl;
            fileLink.target = '_blank';
            fileLink.innerHTML = `📎 ${messageData.fileName || 'Download File'}`;
            fileLink.style.cssText = 'display: flex; align-items: center; gap: 8px; padding: 12px; background: rgba(0,0,0,0.2); border-radius: 8px; text-decoration: none; color: inherit;';
            mediaContainer.appendChild(fileLink);
        }

        contentDiv.appendChild(mediaContainer);
    } else {
        const textDiv = document.createElement('div');
        textDiv.className = 'message-text';
        textDiv.textContent = displayText;
        contentDiv.appendChild(textDiv);
    }

    contentDiv.oncontextmenu = (e) => showContextMenu(messageId, messageData, e);

    bubble.appendChild(contentDiv);

    // Message meta (time + status)
    if (isMe) {
        const meta = document.createElement('div');
        meta.className = 'message-meta';
        meta.innerHTML = `
            <span>${formatTime(messageData.ts)}</span>
            <span class="status-icon">${getStatusIcon(messageData)}</span>
        `;
        bubble.appendChild(meta);
    } else {
        const meta = document.createElement('div');
        meta.className = 'message-meta';
        meta.textContent = formatTime(messageData.ts);
        bubble.appendChild(meta);
    }

    messageRow.appendChild(bubble);
    chatScroll.appendChild(messageRow);
    messageElements.set(messageId, messageRow);

    // Scroll to bottom
    setTimeout(() => {
        chatScroll.scrollTop = chatScroll.scrollHeight;
    }, 0);
}

// Send message
async function sendMessage(event) {
    event.preventDefault();

    const input = document.getElementById('message-input');
    const text = input.value.trim();

    if (!text && !pendingMedia.length) {
        return;
    }

    if (!isConnected) {
        // Queue for later
        const msgData = {
            text,
            media: pendingMedia,
            replyTo: replyData,
            timestamp: Date.now()
        };
        storage.addToOfflineQueue(msgData);
        showToast('Message queued. Will send when online.');
        input.value = '';
        clearReply();
        return;
    }

    try {
        let messageText = text;
        let encrypted = 'simple';

        // Encrypt message
        try {
            messageText = cryptoManager.simpleEncrypt(text);
            encrypted = 'simple';
        } catch (e) {
            console.log('Encryption failed, sending plain');
        }

        // Prepare message object
        const messageObj = {
            uid: currentUser.uid,
            name: currentUser.name,
            emoji: currentUser.emoji,
            text: messageText,
            encrypted,
            ts: firebase.database.ServerValue.TIMESTAMP,
            type: 'text'
        };

        // Add reply if exists
        if (replyData) {
            messageObj.reply = replyData;
        }

        // Handle media
        if (pendingMedia.length > 0) {
            messageObj.type = 'media';
            messageObj.mediaType = pendingMedia[0].type;
            messageObj.mediaUrl = pendingMedia[0].url;
            messageObj.fileName = pendingMedia[0].name;
            pendingMedia = [];
            updateMediaPreview();
        }

        // Send to Firebase
        const newMsgRef = roomRefs.msgs.push();
        await newMsgRef.set(messageObj);

        // Update last read
        await roomRefs.lastSeen.child(currentUser.uid).set({
            msgKey: newMsgRef.key,
            ts: firebase.database.ServerValue.TIMESTAMP
        });

        // Clear input
        input.value = '';
        storage.setDraft(currentRoom.id, '');
        clearReply();
        clearTyping();

        showToast('Message sent');
    } catch (error) {
        console.error('Send error:', error);
        showToast('Error sending message');
    }
}

// Typing indicator
function setupTypingListener() {
    const input = document.getElementById('message-input');

    input.addEventListener('input', () => {
        clearTimeout(typingTimer);
        
        // Set typing status
        if (input.value.length > 0 && isConnected) {
            roomRefs.typing.child(currentUser.uid).set({
                name: currentUser.name,
                ts: firebase.database.ServerValue.TIMESTAMP
            });
        }

        // Clear after delay
        typingTimer = setTimeout(() => {
            roomRefs.typing.child(currentUser.uid).remove();
        }, 2000);

        // Save draft
        storage.setDraft(currentRoom.id, input.value);
    });
}

function listenToTyping() {
    roomRefs.typing.on('value', (snap) => {
        const data = snap.val() || {};
        const now = Date.now();
        const activeTypers = [];

        Object.entries(data).forEach(([uid, typer]) => {
            if (uid !== currentUser.uid && typer && (now - typer.ts) < 3000) {
                activeTypers.push(typer.name);
            }
        });

        const typingEl = document.getElementById('typing');
        const typingText = document.getElementById('typing-text');

        if (activeTypers.length > 0) {
            typingText.textContent = activeTypers.join(', ') + ' is typing...';
            typingEl.style.display = 'flex';
        } else {
            typingEl.style.display = 'none';
        }
    });
}

// Delete for me
function deleteForMe(messageId) {
    storage.addHiddenMessage(currentRoom.id, messageId);
    const el = messageElements.get(messageId);
    if (el) {
        el.style.display = 'none';
    }
    showToast('Message hidden');
}

// Delete for everyone
async function deleteForEveryone(messageId) {
    try {
        await roomRefs.msgs.child(messageId).update({
            deletedForEveryone: true,
            text: '',
            type: 'deleted'
        });
        showToast('Message deleted');
    } catch (e) {
        showToast('Error deleting message');
    }
}

// Reply
let replyData = null;

function setReply(messageId, messageData) {
    replyData = {
        msgId: messageId,
        uid: messageData.uid,
        name: messageData.name,
        emoji: messageData.emoji,
        text: messageData.text.substring(0, 50)
    };

    const preview = document.getElementById('reply-preview');
    document.getElementById('reply-name').textContent = messageData.emoji + ' ' + messageData.name;
    document.getElementById('reply-text').textContent = messageData.text.substring(0, 50);
    preview.classList.add('show');

    document.getElementById('message-input').focus();
}

function clearReply() {
    replyData = null;
    document.getElementById('reply-preview').classList.remove('show');
}

// Utility functions
function getStatusIcon(messageData) {
    if (!messageData.ts) return '⏱️';
    if (messageData.deletedForEveryone) return '🗑️';
    return '✓';
}

function updateMessageStatus(el, messageData) {
    const statusIcon = el.querySelector('.status-icon');
    if (statusIcon) {
        statusIcon.textContent = getStatusIcon(messageData);
    }
}

function formatTime(timestamp) {
    if (!timestamp) return '';
    const date = new Date(timestamp);
    const hours = String(date.getHours()).padStart(2, '0');
    const mins = String(date.getMinutes()).padStart(2, '0');
    return `${hours}:${mins}`;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

// Sync offline messages
async function syncOfflineMessages() {
    const queue = storage.getOfflineQueue();
    if (queue.length === 0 || !isConnected) return;

    for (const msg of queue) {
        try {
            await sendMessage({ preventDefault: () => {}, target: { value: msg.text } });
        } catch (e) {
            console.error('Sync error:', e);
        }
    }

    storage.clearOfflineQueue();
}

// Clear typing
function clearTyping() {
    if (roomRefs.typing) {
        roomRefs.typing.child(currentUser.uid).remove();
    }
}

// Setup when message input is ready
document.addEventListener('DOMContentLoaded', () => {
    setTimeout(() => {
        setupTypingListener();
    }, 100);
});
