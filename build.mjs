// Φτιάχνει το τελικό site στον φάκελο dist/.
// Διαβάζει τα νέα από content/nea/*.json και τα βάζει στην αρχική και στο /nea/.
// Δεν χρειάζεται npm install. Τοπική δοκιμή: node build.mjs && npx serve dist
import fs from 'node:fs';
import path from 'node:path';

const OUT = 'dist';
const SITE = (process.env.URL || 'https://david-tkd.gr').replace(/\/$/, '');
const SKIP = new Set([OUT, 'content', 'netlify', 'node_modules', 'netlify.toml', 'build.mjs', 'README.md', 'package.json', 'package-lock.json']);

fs.rmSync(OUT, { recursive: true, force: true });
fs.mkdirSync(OUT);
for (const name of fs.readdirSync('.')) {
    if (SKIP.has(name) || name.startsWith('.')) continue;
    fs.cpSync(name, path.join(OUT, name), { recursive: true });
}

const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
const abs = u => encodeURI(u.startsWith('http') ? u : SITE + u);
const short = (s, n) => { s = s.replace(/\s+/g, ' ').trim(); return s.length > n ? s.slice(0, n).replace(/\s\S*$/, '') + '…' : s; };
const greekDate = d => new Date(d + 'T12:00:00Z').toLocaleDateString('el-GR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'UTC' });
const safeImage = u => typeof u === 'string' && /^(\/images\/|https:\/\/)/.test(u) ? u : '';

// Απλό κείμενο -> παράγραφοι, με τα links να γίνονται πατήσιμα
const toHtml = text => text.trim().split(/\n\s*\n/).map(p => '<p>' + esc(p.trim())
    .replace(/https?:\/\/[^\s<]+[^\s<.,;:!?)]/g, u => `<a href="${u}" target="_blank" rel="noopener">${u}</a>`)
    .replace(/\n/g, '<br>') + '</p>').join('\n');

const news = [];
for (const file of fs.existsSync('content/nea') ? fs.readdirSync('content/nea') : []) {
    if (!file.endsWith('.json')) continue;
    try {
        const n = JSON.parse(fs.readFileSync(path.join('content/nea', file), 'utf8'));
        const date = String(n.date ?? '').slice(0, 10);
        if (!n.title || !/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new Error('λείπει τίτλος ή ημερομηνία');
        news.push({
            slug: file.slice(0, -5), title: String(n.title), date, body: String(n.body ?? ''),
            image: safeImage(n.image), photos: [].concat(n.photos ?? []).map(safeImage).filter(Boolean),
        });
    } catch (e) {
        console.warn(`ΠΡΟΣΟΧΗ: παραλείφθηκε το ${file}: ${e.message}`); // ένα χαλασμένο αρχείο δεν ρίχνει το site
    }
}
news.sort((a, b) => b.date.localeCompare(a.date) || b.slug.localeCompare(a.slug, 'en', { numeric: true }));

const card = n => `
                <a class="card news-card reveal-up" href="/nea/${encodeURIComponent(n.slug)}/">
                    ${n.image ? `<img class="news-thumb" src="${esc(n.image)}" alt="" loading="lazy">` : '<div class="news-thumb news-thumb-empty"><img src="/images/logo.png" alt="" loading="lazy"></div>'}
                    <div class="news-card-body">
                        <time datetime="${n.date}">${greekDate(n.date)}</time>
                        <h3>${esc(n.title)}</h3>
                        <p>${esc(short(n.body, 130))}</p>
                        <span class="news-more">Διαβάστε περισσότερα →</span>
                    </div>
                </a>`;

// ---- Φωτογραφίες αρχικής (content/slider.json) ----
// Κείμενα κουμπιών ανά ενότητα. Αν αλλάξει το «Πού πάει το κουμπί» και το παλιό κείμενο
// δεν ταιριάζει με τη νέα ενότητα, μπαίνει το πρώτο της λίστας.
const BUTTONS = {
    about: ['Η Ιστορία μας', 'Η Φιλοσοφία μας', 'Μάθετε Περισσότερα'],
    taekwondo: ['Γνωρίστε το Άθλημα'],
    benefits: ['Τα Οφέλη'],
    team: ['Γνωρίστε την Ομάδα', 'Γνωρίστε μας'],
    classes: ['Γνωρίστε τα Τμήματά μας', 'Δοκιμαστική Προπόνηση', 'Τα Τμήματά μας', 'Ξεκινήστε Μαζί Μας'],
    rules: ['Δείτε τον Κανονισμό'],
    contact: ['Επικοινωνήστε μαζί μας', 'Ελάτε στην Οικογένειά μας', 'Ελάτε στην Παρέα μας'],
};
const buttonHtml = s => {
    const link = Object.hasOwn(BUTTONS, s.link) ? s.link : 'classes';
    const text = BUTTONS[link].includes(s.button) ? s.button : BUTTONS[link][0];
    return `<a href="#${link}" class="btn btn-primary">${text}</a>`;
};
const slides = (JSON.parse(fs.readFileSync('content/slider.json', 'utf8')).slides ?? []).filter(s => {
    const ok = safeImage(s?.image) && (!s.image.startsWith('/') || fs.existsSync('.' + s.image));
    if (!ok) console.warn(`ΠΡΟΣΟΧΗ: παραλείφθηκε φωτογραφία της αρχικής που δεν υπάρχει: ${s?.image}`);
    return ok;
});
if (!slides.length) throw new Error('Δεν υπάρχει καμία φωτογραφία για την αρχική. Το site μένει όπως ήταν.');
const cssUrl = u => encodeURI(u).replace(/['()]/g, c => '%' + c.charCodeAt(0).toString(16));
const slidesHtml = slides.map((s, i) => `<div class="slide${i ? '' : ' active'}" style="background-image: url('${cssUrl(s.image)}');">
                <div class="slide-overlay"></div>
                <div class="slide-content">
                    <span class="slide-badge">🥋 Α.Σ. Ταεκβοντό ΔΑΥΙΔ</span>
                    ${s.title || s.accent ? `<h1>${esc(s.title)} <span class="text-accent">${esc(s.accent)}</span></h1>` : ''}
                    ${buttonHtml(s)}
                </div>
            </div>`).join('\n            ');
const dotsHtml = slides.map((_, i) => `<button class="dot${i ? '' : ' active'}" data-slide="${i}" aria-label="Φωτογραφία ${i + 1}"></button>`).join('');

// ---- Αρχική ----
const source = fs.readFileSync('index.html', 'utf8');
for (const m of ['<!-- NEA:MENU -->', '<!-- NEA:SECTION -->', '<!-- SLIDER:SLIDES -->', '<!-- SLIDER:DOTS -->']) {
    if (!source.includes(m)) throw new Error(`Λείπει το ${m} από το index.html`);
}
const fill = (html, menu, section) => html.replace('<!-- NEA:MENU -->', () => menu).replace('<!-- NEA:SECTION -->', () => section);
fs.writeFileSync(`${OUT}/index.html`, fill(source.replace('<!-- SLIDER:SLIDES -->', () => slidesHtml).replace('<!-- SLIDER:DOTS -->', () => dotsHtml),
    news.length ? '<li><a href="#nea">Νέα</a></li>' : '',
    news.length ? `<section id="nea" class="section section-news">
        <div class="container">
            <div class="section-label text-center">Τι Συμβαίνει στον Σύλλογο</div>
            <h2 class="section-title section-title-dark">Τα Νέα μας</h2>
            <div class="grid-3 news-grid">${news.slice(0, 3).map(card).join('')}
            </div>
            ${news.length > 3 ? '<p class="news-all"><a href="/nea/" class="btn btn-primary">Όλα τα Νέα</a></p>' : ''}
        </div>
    </section>` : ''));

// ---- Σελίδες νέων (ίδιο μενού και footer με την αρχική) ----
const inner = html => html.replace(/href="#"/g, 'href="/"').replace(/href="#/g, 'href="/#').replace(/src="images\//g, 'src="/images/');
const header = inner(fill(source.match(/<header[\s\S]*?<\/header>/)[0], '<li><a href="/nea/">Νέα</a></li>', ''));
const footer = inner(source.match(/<footer[\s\S]*?<\/footer>/)[0]);
const fonts = source.match(/<link href="https:\/\/fonts\.googleapis[^>]*>/)?.[0] ?? '';

function page({ url, title, description, image, type, main }) {
    const dir = path.join(OUT, url);
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(path.join(dir, 'index.html'), `<!DOCTYPE html>
<html lang="el">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>${esc(title)} | Α.Σ. Ταεκβοντό ΔΑΥΙΔ</title>
    <meta name="description" content="${esc(description)}">
    <link rel="canonical" href="${esc(abs(url))}">
    <link rel="icon" href="/images/tetragono.logo.sosto.png" type="image/png">
    <meta property="og:title" content="${esc(title)}">
    <meta property="og:description" content="${esc(description)}">
    <meta property="og:type" content="${type}">
    <meta property="og:url" content="${esc(abs(url))}">
    <meta property="og:image" content="${esc(abs(image || '/images/og-image.png'))}">
    ${fonts}
    <link rel="stylesheet" href="/styles.css">
</head>
<body class="news-page">
    ${header}
    <main class="section section-news">
        <div class="container">${main}
        </div>
    </main>
    ${footer}
    <script src="/script.js"></script>
</body>
</html>
`);
}

page({
    url: '/nea/', type: 'website', title: 'Νέα', description: 'Τα νέα και οι ανακοινώσεις του Α.Σ. Ταεκβοντό ΔΑΥΙΔ στο Ρέθυμνο.',
    main: `
            <h1 class="section-title section-title-dark">Τα Νέα μας</h1>
            ${news.length ? `<div class="grid-3 news-grid">${news.map(card).join('')}</div>` : '<p class="text-center">Δεν υπάρχουν νέα ακόμα.</p>'}`,
});

for (const n of news) {
    page({
        url: `/nea/${n.slug}/`, type: 'article', title: n.title, description: short(n.body, 160) || n.title, image: n.image || n.photos[0],
        main: `
            <article class="news-article">
                <a class="news-back" href="/nea/">← Όλα τα νέα</a>
                <time datetime="${n.date}">${greekDate(n.date)}</time>
                <h1>${esc(n.title)}</h1>
                ${n.image ? `<img class="news-cover" src="${esc(n.image)}" alt="">` : ''}
                <div class="news-text">${toHtml(n.body)}</div>
                ${n.photos.length ? `<div class="news-photos">${n.photos.map((p, i) => `<a href="${esc(p)}" target="_blank" rel="noopener"><img src="${esc(p)}" alt="Φωτογραφία ${i + 1}" loading="lazy"></a>`).join('')}</div>` : ''}
            </article>`,
    });
}

if (news.length && fs.existsSync('sitemap.xml')) {
    const urls = ['/nea/', ...news.map(n => `/nea/${n.slug}/`)].map(u => `  <url>\n    <loc>${esc(abs(u))}</loc>\n  </url>\n`).join('');
    fs.writeFileSync(`${OUT}/sitemap.xml`, fs.readFileSync('sitemap.xml', 'utf8').replace('</urlset>', () => urls + '</urlset>'));
}
console.log(`Έτοιμο: ${news.length} νέα, ${slides.length} φωτογραφίες στην αρχική`);
