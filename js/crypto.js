// E2E Encryption Module using TweetNaCL
class CryptoManager {
    constructor() {
        this.publicKey = null;
        this.secretKey = null;
        this.sharedSecrets = new Map(); // userId -> sharedSecret
    }

    // Generate keypair for user
    generateKeyPair() {
        const keypair = nacl.box.keyPair();
        this.publicKey = nacl.util.encodeBase64(keypair.publicKey);
        this.secretKey = nacl.util.encodeBase64(keypair.secretKey);
        return { publicKey: this.publicKey, secretKey: this.secretKey };
    }

    // Encrypt message
    encryptMessage(message, recipientPublicKey) {
        try {
            const messageUint8 = nacl.util.decodeUTF8(message);
            const recipientPublicKeyUint8 = nacl.util.decodeBase64(recipientPublicKey);
            const ephemeralKeypair = nacl.box.keyPair();
            
            const nonce = nacl.randomBytes(nacl.box.nonceLength);
            const encrypted = nacl.box(
                messageUint8,
                nonce,
                recipientPublicKeyUint8,
                ephemeralKeypair.secretKey
            );

            return {
                encrypted: nacl.util.encodeBase64(encrypted),
                nonce: nacl.util.encodeBase64(nonce),
                ephemeralPublicKey: nacl.util.encodeBase64(ephemeralKeypair.publicKey)
            };
        } catch (e) {
            console.error('Encryption error:', e);
            return null;
        }
    }

    // Decrypt message
    decryptMessage(encryptedData, senderPublicKey) {
        try {
            const encrypted = nacl.util.decodeBase64(encryptedData.encrypted);
            const nonce = nacl.util.decodeBase64(encryptedData.nonce);
            const ephemeralPublicKey = nacl.util.decodeBase64(encryptedData.ephemeralPublicKey);
            const secretKeyUint8 = nacl.util.decodeBase64(this.secretKey);

            const decrypted = nacl.box.open(
                encrypted,
                nonce,
                ephemeralPublicKey,
                secretKeyUint8
            );

            if (!decrypted) return null;
            return nacl.util.encodeUTF8(decrypted);
        } catch (e) {
            console.error('Decryption error:', e);
            return null;
        }
    }

    // Simple XOR encryption for backward compatibility
    simpleEncrypt(text) {
        const key = 'chatterx-secure-key';
        let encrypted = '';
        for (let i = 0; i < text.length; i++) {
            encrypted += String.fromCharCode(text.charCodeAt(i) ^ key.charCodeAt(i % key.length));
        }
        return btoa(encrypted);
    }

    simpleDecrypt(encoded) {
        try {
            const encrypted = atob(encoded);
            const key = 'chatterx-secure-key';
            let decrypted = '';
            for (let i = 0; i < encrypted.length; i++) {
                decrypted += String.fromCharCode(encrypted.charCodeAt(i) ^ key.charCodeAt(i % key.length));
            }
            return decrypted;
        } catch (e) {
            return encoded;
        }
    }

    // Hash password
    async hashPassword(password) {
        const encoder = new TextEncoder();
        const data = encoder.encode(password);
        const hashBuffer = await crypto.subtle.digest('SHA-256', data);
        const hashArray = Array.from(new Uint8Array(hashBuffer));
        return hashArray.map(b => b.toString(16).padStart(2, '0')).join('');
    }
}

const cryptoManager = new CryptoManager();
