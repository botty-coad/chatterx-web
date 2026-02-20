// Media Handling - Images, Videos, Files
let pendingMedia = [];
const MAX_FILE_SIZE = 10 * 1024 * 1024; // 10MB
const ALLOWED_IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/gif', 'image/webp'];
const ALLOWED_VIDEO_TYPES = ['video/mp4', 'video/webm'];

// Trigger file inputs
function triggerGallery() {
    document.getElementById('file-gallery').click();
}

function triggerCamera() {
    document.getElementById('file-camera').click();
}

function triggerFile() {
    document.getElementById('file-upload').click();
}

// Handle file selections
document.getElementById('file-gallery').addEventListener('change', handleFileSelect);
document.getElementById('file-camera').addEventListener('change', handleFileSelect);
document.getElementById('file-upload').addEventListener('change', handleFileSelect);

async function handleFileSelect(event) {
    const files = Array.from(event.target.files);
    
    for (const file of files) {
        if (file.size > MAX_FILE_SIZE) {
            showToast(`File ${file.name} is too large (max 10MB)`);
            continue;
        }

        try {
            const fileData = await processFile(file);
            if (fileData) {
                pendingMedia.push(fileData);
            }
        } catch (e) {
            console.error('File processing error:', e);
            showToast(`Error processing ${file.name}`);
        }
    }

    updateMediaPreview();
    event.target.value = '';
}

async function processFile(file) {
    return new Promise((resolve) => {
        const reader = new FileReader();

        reader.onload = async (e) => {
            const data = e.target.result;

            // Determine file type
            let fileType = 'file';
            let mediaType = 'file';

            if (ALLOWED_IMAGE_TYPES.includes(file.type)) {
                fileType = 'image';
                mediaType = 'image';
            } else if (ALLOWED_VIDEO_TYPES.includes(file.type)) {
                fileType = 'video';
                mediaType = 'video';
            }

            // Create thumbnail
            let thumbnail = data;
            if (fileType === 'image') {
                thumbnail = await createImageThumbnail(data);
            }

            const fileObj = {
                name: file.name,
                type: mediaType,
                data: data,
                thumbnail: thumbnail,
                size: file.size,
                mimeType: file.type,
                url: data // For preview, will be replaced with Firebase URL
            };

            resolve(fileObj);
        };

        reader.onerror = () => resolve(null);
        reader.readAsDataURL(file);
    });
}

function createImageThumbnail(imageData) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            const maxSize = 150;
            let width = img.width;
            let height = img.height;

            if (width > height) {
                if (width > maxSize) {
                    height = (height * maxSize) / width;
                    width = maxSize;
                }
            } else {
                if (height > maxSize) {
                    width = (width * maxSize) / height;
                    height = maxSize;
                }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            resolve(canvas.toDataURL('image/jpeg', 0.8));
        };
        img.onerror = () => resolve(imageData);
        img.src = imageData;
    });
}

function updateMediaPreview() {
    const container = document.getElementById('media-preview');
    container.innerHTML = '';

    pendingMedia.forEach((media, index) => {
        const item = document.createElement('div');
        item.className = 'preview-item';

        if (media.type === 'image') {
            const img = document.createElement('img');
            img.src = media.thumbnail || media.url;
            item.appendChild(img);
        } else if (media.type === 'video') {
            const video = document.createElement('video');
            video.src = media.url;
            item.appendChild(video);

            const playIcon = document.createElement('div');
            playIcon.style.cssText = 'position: absolute; top: 50%; left: 50%; transform: translate(-50%, -50%); font-size: 24px;';
            playIcon.textContent = '▶️';
            item.appendChild(playIcon);
        } else {
            item.textContent = '📎';
            item.style.cssText += 'display: flex; align-items: center; justify-content: center; font-size: 32px;';
        }

        const removeBtn = document.createElement('button');
        removeBtn.type = 'button';
        removeBtn.className = 'preview-remove';
        removeBtn.textContent = '✕';
        removeBtn.onclick = () => {
            pendingMedia.splice(index, 1);
            updateMediaPreview();
        };
        item.appendChild(removeBtn);

        container.appendChild(item);
    });
}

// Upload to Firebase Storage
async function uploadMediaToFirebase(mediaData) {
    try {
        const storageRef = storage.ref(`/rooms/${currentRoom.id}/${Date.now()}_${mediaData.name}`);
        
        // Convert data URL to blob
        const response = await fetch(mediaData.data);
        const blob = await response.blob();

        const uploadTask = storageRef.put(blob, {
            contentType: mediaData.mimeType
        });

        return new Promise((resolve, reject) => {
            uploadTask.on(
                'state_changed',
                (snapshot) => {
                    const progress = (snapshot.bytesTransferred / snapshot.totalBytes) * 100;
                    console.log('Upload progress:', progress);
                },
                (error) => {
                    reject(error);
                },
                async () => {
                    const downloadUrl = await uploadTask.snapshot.ref.getDownloadURL();
                    resolve(downloadUrl);
                }
            );
        });
    } catch (error) {
        console.error('Upload error:', error);
        throw error;
    }
}

// Open media in fullscreen viewer
function openMediaViewer(url) {
    const viewer = document.createElement('div');
    viewer.style.cssText = `
        position: fixed;
        top: 0;
        left: 0;
        right: 0;
        bottom: 0;
        background: rgba(0,0,0,0.95);
        z-index: 5000;
        display: flex;
        align-items: center;
        justify-content: center;
        animation: fadeIn 0.3s ease;
    `;

    const img = document.createElement('img');
    img.src = url;
    img.style.cssText = 'max-width: 100%; max-height: 100%; object-fit: contain;';
    
    const closeBtn = document.createElement('button');
    closeBtn.textContent = '✕';
    closeBtn.style.cssText = `
        position: absolute;
        top: 20px;
        right: 20px;
        background: rgba(255,255,255,0.2);
        border: none;
        color: white;
        width: 40px;
        height: 40px;
        border-radius: 8px;
        cursor: pointer;
        font-size: 20px;
    `;
    closeBtn.onclick = () => viewer.remove();

    viewer.appendChild(img);
    viewer.appendChild(closeBtn);
    viewer.onclick = (e) => {
        if (e.target === viewer) viewer.remove();
    };

    document.body.appendChild(viewer);
}

// Compress image before upload
async function compressImage(imageData, quality = 0.8) {
    return new Promise((resolve) => {
        const img = new Image();
        img.onload = () => {
            const canvas = document.createElement('canvas');
            canvas.width = img.width;
            canvas.height = img.height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0);
            resolve(canvas.toDataURL('image/jpeg', quality));
        };
        img.src = imageData;
    });
}

// Handle paste
document.addEventListener('paste', (e) => {
    const items = e.clipboardData.items;
    
    for (let item of items) {
        if (item.type.startsWith('image/')) {
            e.preventDefault();
            const blob = item.getAsFile();
            
            const reader = new FileReader();
            reader.onload = async (event) => {
                const fileData = await processFile(new File([blob], 'pasted-image.png', { type: 'image/png' }));
                if (fileData) {
                    pendingMedia.push(fileData);
                    updateMediaPreview();
                }
            };
            reader.readAsDataURL(blob);
        }
    }
});
