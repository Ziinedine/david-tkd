// Ενδιάμεσος ανάμεσα στο /admin και το GitHub.
// Το GitHub token μένει εδώ (μεταβλητή στο Netlify) και δεν φτάνει ποτέ στον browser.
// Επιτρέπει μόνο σε προσκεκλημένους χρήστες, και μόνο αλλαγές στα νέα, στις φωτογραφίες της αρχικής και στις εικόνες τους.
const PREFIX = '/api/cms/github';
const BRANCH = 'main';
const EDITABLE = /^(content\/nea\/[\w.-]+\.json|content\/slider\.json|images\/(nea|slider)\/[\w.-]+\.(jpe?g|png|webp|gif))$/i;

const fail = (status, message) => Response.json({ message }, { status });

export default async req => {
    const { CMS_GITHUB_TOKEN: token, CMS_GITHUB_REPO: repo } = process.env;
    if (!token || !/^[\w.-]+\/[\w.-]+$/.test(repo ?? '')) return fail(500, 'Λείπουν οι μεταβλητές CMS_GITHUB_TOKEN ή CMS_GITHUB_REPO στο Netlify.');

    // 1. Ποιος είναι;
    const url = new URL(req.url);
    const identity = `${process.env.URL || url.origin}/.netlify/identity`;
    const authorization = req.headers.get('authorization') ?? '';
    if (!authorization.startsWith('Bearer ')) return fail(401, 'Χρειάζεται σύνδεση.');
    const [user, settings] = await Promise.all([
        fetch(`${identity}/user`, { headers: { authorization } }),
        fetch(`${identity}/settings`),
    ]);
    if (!user.ok) return fail(401, 'Η σύνδεση έληξε. Συνδεθείτε ξανά.');
    if (!settings.ok || (await settings.json()).disable_signup !== true) return fail(403, 'Οι εγγραφές στο Netlify Identity πρέπει να είναι "Invite only".');

    // 2. Επιτρέπεται αυτό που ζητάει;
    const route = url.pathname.slice(PREFIX.length);
    let body;
    if (req.method === 'GET') {
        if (/(^|\/)\.\.?(\/|$)|%2e/i.test(route) || !/^\/(git\/(trees|blobs)\/|branches\/|commits(\/|$))/.test(route)) return fail(403, 'Δεν επιτρέπεται.');
    } else {
        let data;
        try { data = JSON.parse(await req.text()); } catch { return fail(400, 'Μη έγκυρο αίτημα.'); }
        if (req.method === 'POST' && route === '/git/blobs') {
            body = data;
        } else if (req.method === 'POST' && route === '/git/trees') {
            const ok = typeof data.base_tree === 'string' && Array.isArray(data.tree)
                && data.tree.every(f => EDITABLE.test(f.path) && f.type === 'blob' && f.mode === '100644');
            if (!ok) return fail(403, 'Επιτρέπονται μόνο αλλαγές στα νέα και στις φωτογραφίες της αρχικής.');
            body = data;
        } else if (req.method === 'POST' && route === '/git/commits') {
            // Χωρίς author: το commit γράφεται στον κάτοχο του token
            body = { message: data.message, tree: data.tree, parents: data.parents };
        } else if (req.method === 'PATCH' && route === `/git/refs/heads/${BRANCH}`) {
            body = { sha: data.sha, force: false };
        } else {
            return fail(403, 'Δεν επιτρέπεται.');
        }
    }

    // 3. Προώθηση στο GitHub
    const res = await fetch(`https://api.github.com/repos/${repo}${route}${url.search}`, {
        method: req.method,
        headers: {
            authorization: `Bearer ${token}`,
            accept: req.headers.get('accept')?.includes('github') ? req.headers.get('accept') : 'application/vnd.github+json',
            'content-type': 'application/json',
            'user-agent': 'david-tkd-cms',
        },
        body: body && JSON.stringify(body),
    });
    // 401 από το GitHub σημαίνει ληγμένο token, όχι πρόβλημα στη σύνδεση του χρήστη
    if (res.status === 401) return fail(502, 'Έληξε το GitHub token του site. Χρειάζεται καινούριο στο Netlify.');
    return new Response(await res.arrayBuffer(), {
        status: res.status,
        headers: { 'content-type': res.headers.get('content-type') ?? 'application/json', 'cache-control': 'no-store' },
    });
};

export const config = { path: "/api/cms/github/*" };
