const crypto = require('node:crypto');

const COOKIE_NAME = 'portfolio_private_session';
const SESSION_TTL_SECONDS = 60 * 60 * 8;
const ADMIN_PASSWORD = 'fs202';
const SESSION_SECRET = '7d25a9f5c30e4b71a8649c20f3d6a08c62b159e74a3f0d8b91c5e2a6f7b4d03c';
const PORTFOLIOS = [
    { name: '*Amrani Rania', url: 'https://rania-portfolio-lac.vercel.app/' },
    { name: 'Aoulad haj yassmina', url: 'https://portfolio-yasmina-2-anner-15k2.vercel.app/' },
    { name: 'chentouf iyad', url: 'https://tpfs202.vercel.app/' },
    { name: 'Hajar Dahbi', url: 'https://hajar-dahbi.vercel.app/' },
    { name: 'El Habibi Ali', url: 'https://ali-portfolio-web-2026-09.vercel.app/' },
    { name: 'El hammioui Noora', url: 'https://noura-elhamiioui-portfolio.vercel.app/' },
    { name: '*El handira Doha', url: 'https://dohaportfolio-three.vercel.app/' },
    { name: 'El Maimouni Bassma', url: 'https://portfolio-basma-202-h8o3.vercel.app/' },
    { name: '*El Harti oumaima', url: 'https://oumaima-elharti-portfolio-3nld.vercel.app/' },
    { name: '*El ouahabi Safae', url: 'https://safae-el-ouahabi-portfolio.vercel.app/' },
    { name: '*Hamjan Hiba', url: 'https://hibahamjan-portfolio.vercel.app/' },
    { name: '*Karmoun douae', url: 'https://karmoun-douae-portfolio.vercel.app/' },
    { name: 'Mkaddem Imane', url: 'https://imane-m-kadem-portfolio.vercel.app/' },
    { name: '*Marmoud Houssam', url: 'https://houssam-marmoud-portfolio.vercel.app/' },
    { name: '*Tahayekt maryam', url: 'https://mariam-tahayekt-portfolio.vercel.app/' },
    { name: 'Tarchouli Mohamed', url: 'https://mohamed-tarchouli-portfolio-git-main-tarchouli-mohamed.vercel.app/' },
    { name: '*Yekhlef Ilyass', url: 'https://portfolioilyass.vercel.app/' },
    { name: 'Zemran Abdellah', url: 'https://abdellah-zammrane-portfolio-nine.vercel.app/' }
];

function safeEqual(left, right) {
    const a = Buffer.from(left);
    const b = Buffer.from(right);
    return a.length === b.length && crypto.timingSafeEqual(a, b);
}

function sign(value, secret) {
    return crypto.createHmac('sha256', secret).update(value).digest('base64url');
}

function createSession(secret) {
    const value = Buffer.from(JSON.stringify({ exp: Math.floor(Date.now() / 1000) + SESSION_TTL_SECONDS })).toString('base64url');
    return `${value}.${sign(value, secret)}`;
}

function validSession(token, secret) {
    if (!token || !secret) return false;
    const [value, signature, extra] = token.split('.');
    if (!value || !signature || extra) return false;
    if (!safeEqual(signature, sign(value, secret))) return false;
    try {
        const session = JSON.parse(Buffer.from(value, 'base64url').toString('utf8'));
        return Number.isInteger(session.exp) && session.exp > Math.floor(Date.now() / 1000);
    } catch {
        return false;
    }
}

function getCookie(req, name) {
    const cookies = (req.headers.cookie || '').split(';');
    const prefix = `${name}=`;
    const entry = cookies.find(cookie => cookie.trim().startsWith(prefix));
    if (!entry) return '';
    try {
        return decodeURIComponent(entry.trim().slice(prefix.length));
    } catch {
        return '';
    }
}

function getPortfolios() {
    let parsed;
    try {
        parsed = JSON.parse(process.env.PORTFOLIO_STAGIAIRES || '');
    } catch {
        throw new Error('PORTFOLIO_STAGIAIRES doit contenir un JSON valide.');
    }
    if (!Array.isArray(parsed) || !parsed.every(item =>
        item && typeof item.name === 'string' && typeof item.url === 'string' &&
        /^https:\/\//i.test(item.url) && item.name.length <= 120 && item.url.length <= 2048
    )) {
        throw new Error('PORTFOLIO_STAGIAIRES doit être une liste de noms et d’URL HTTPS.');
    }
    return parsed;
}

function send(res, status, body) {
    res.status(status).json(body);
}

module.exports = async function handler(req, res) {
    res.setHeader('Cache-Control', 'no-store, private');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Vary', 'Cookie');

    const password = ADMIN_PASSWORD;
    const secret = SESSION_SECRET;
    if (Buffer.byteLength(secret) < 32) {
        return send(res, 503, { error: 'La configuration de l’espace privé est incomplète.' });
    }

    if (req.method !== 'GET') {
        const origin = req.headers.origin;
        const host = req.headers['x-forwarded-host'] || req.headers.host;
        if (origin && host) {
            try {
                if (new URL(origin).host !== host) return send(res, 403, { error: 'Origine refusée.' });
            } catch {
                return send(res, 403, { error: 'Origine refusée.' });
            }
        }
    }

    if (req.method === 'DELETE') {
        const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
        res.setHeader('Set-Cookie', `${COOKIE_NAME}=; Path=/; HttpOnly; SameSite=Strict; Max-Age=0${secure}`);
        return send(res, 200, { ok: true });
    }

    if (req.method === 'GET') {
        if (!validSession(getCookie(req, COOKIE_NAME), secret)) return send(res, 401, { error: 'Authentification requise.' });
        try {
            return send(res, 200, { portfolios: PORTFOLIOS });
        } catch (error) {
            return send(res, 503, { error: error.message });
        }
    }

    if (req.method !== 'POST') {
        res.setHeader('Allow', 'GET, POST, DELETE');
        return send(res, 405, { error: 'Méthode non autorisée.' });
    }

    const submittedPassword = typeof req.body?.password === 'string' ? req.body.password : '';
    if (!safeEqual(submittedPassword, password)) return send(res, 401, { error: 'Mot de passe incorrect.' });

    try {
        const secure = req.headers['x-forwarded-proto'] === 'https' ? '; Secure' : '';
        res.setHeader('Set-Cookie', `${COOKIE_NAME}=${createSession(secret)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=${SESSION_TTL_SECONDS}${secure}`);
        return send(res, 200, { portfolios: PORTFOLIOS });
    } catch (error) {
        return send(res, 503, { error: error.message });
    }
};
