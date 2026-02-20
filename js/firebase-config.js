// Firebase Configuration & Initialization
const firebaseConfig = {
    apiKey: "AIzaSyB-92RUPXgI2OWlXsSJT_HYgFk6Zz5uUPA",
    authDomain: "canvas-3baf6.firebaseapp.com",
    databaseURL: "https://canvas-3baf6-default-rtdb.firebaseio.com",
    projectId: "canvas-3baf6",
    storageBucket: "canvas-3baf6.firebasestorage.app",
    messagingSenderId: "339628289852",
    appId: "1:339628289852:web:10e7a381cec59b2f333839"
};

// Initialize Firebase
firebase.initializeApp(firebaseConfig);
const db = firebase.database();
const storage = firebase.storage();
let messaging = null;

try {
    messaging = firebase.messaging();
} catch (e) {
    console.log('Messaging not available');
}

// Database References
let roomRefs = {
    msgs: null,
    pres: null,
    typing: null,
    lastSeen: null
};

const connectionRef = db.ref('.info/connected');

// Initialize room references
function initializeRoomRefs(roomId) {
    roomRefs = {
        msgs: db.ref(`rooms/${roomId}/msgs`),
        pres: db.ref(`rooms/${roomId}/pres`),
        typing: db.ref(`rooms/${roomId}/typing`),
        lastSeen: db.ref(`rooms/${roomId}/lastSeen`),
        settings: db.ref(`rooms/${roomId}/settings`)
    };
}

// Get or create room with metadata
async function getOrCreateRoom(roomId) {
    const roomRef = db.ref(`rooms/${roomId}`);
    const snapshot = await roomRef.once('value');
    
    if (!snapshot.exists()) {
        await roomRef.set({
            created: firebase.database.ServerValue.TIMESTAMP,
            updated: firebase.database.ServerValue.TIMESTAMP,
            encrypted: true
        });
    }
    
    return snapshot.val();
}
