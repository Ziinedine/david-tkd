// Πριν ανέβει μια φωτογραφία: τη μικραίνει (έως 1600px), τη γυρνάει σωστά
// και σβήνει τα κρυφά στοιχεία της, π.χ. την τοποθεσία GPS από το κινητό.
const MAX = 1600;

async function shrink(file, i) {
    const bitmap = await createImageBitmap(file, { imageOrientation: 'from-image' });
    const scale = Math.min(1, MAX / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(bitmap.width * scale);
    canvas.height = Math.round(bitmap.height * scale);
    const ctx = canvas.getContext('2d');
    ctx.fillStyle = '#fff';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    const blob = await new Promise(done => canvas.toBlob(done, 'image/jpeg', 0.85));
    return new File([blob], `foto-${Date.now()}-${i + 1}.jpg`, { type: 'image/jpeg' });
}

document.addEventListener('change', async e => {
    const input = e.target;
    if (input.type !== 'file' || e.shrunk || !input.files.length) return;
    e.stopImmediatePropagation();
    try {
        const files = await Promise.all([...input.files].map(shrink));
        const list = new DataTransfer();
        files.forEach(f => list.items.add(f));
        input.files = list.files;
    } catch {
        input.value = '';
        alert('Αυτό το αρχείο δεν ανοίγει ως φωτογραφία. Δοκιμάστε με JPG ή PNG.');
        return;
    }
    const again = new Event('change', { bubbles: true });
    again.shrunk = true;
    input.dispatchEvent(again);
}, true);

// Το «Ξέχασα τον κωδικό» φαίνεται μόνο στην οθόνη σύνδεσης
setInterval(() => {
    document.getElementById('forgot').hidden = !document.querySelector('input[type=password]');
}, 500);

// Ο editor γράφει «(προαιρετικός)» δίπλα στα πεδία και δεν έχει ρύθμιση για να φύγει
new MutationObserver(changes => {
    for (const { addedNodes } of changes) for (const added of addedNodes) {
        const texts = document.createTreeWalker(added, NodeFilter.SHOW_TEXT);
        for (let t = added.nodeType === Node.TEXT_NODE ? added : texts.nextNode(); t; t = texts.nextNode()) {
            if (t.data.includes('(προαιρετικός)')) t.data = t.data.replace(/\s*\(προαιρετικός\)/, '');
        }
    }
}).observe(document.documentElement, { childList: true, subtree: true });
