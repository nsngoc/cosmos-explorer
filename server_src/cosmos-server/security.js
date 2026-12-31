const crypto = require('crypto');
const { promisify } = require('util');
const { readJson, writeJson, withLock } = require('./utils');

const scrypt = promisify(crypto.scrypt);
const SESSION_DAYS = 7;


async function hashPassword(password) {
    const salt = crypto.randomBytes(16);
    const hash = await scrypt(password, salt, 64);
    return salt.toString('hex') + ':' + hash.toString('hex');
}

async function verifyPassword(password, stored) {
    const [saltHex, hashHex] = String(stored).split(':');
    if (!saltHex || !hashHex) return false;
    const expected = Buffer.from(hashHex, 'hex');
    const actual = await scrypt(password, Buffer.from(saltHex, 'hex'), expected.length);
    return crypto.timingSafeEqual(actual, expected);
}

function sha256(text) {
    return crypto.createHash('sha256').update(text).digest('hex');
}

async function createSession(userId) {
    const token = crypto.randomBytes(32).toString('hex');
    await withLock(async () => {
        const sessions = await readJson('sessions.json', {});
        const now = Date.now();
        for (const key of Object.keys(sessions)) {
            if (sessions[key].expiresAt < now) delete sessions[key];
        }
        sessions[sha256(token)] = { userId, expiresAt: now + SESSION_DAYS * 24 * 60 * 60 * 1000 };
        await writeJson('sessions.json', sessions);
    });
    return token;
}

async function deleteSession(token) {
    await withLock(async () => {
        const sessions = await readJson('sessions.json', {});
        delete sessions[sha256(token)];
        await writeJson('sessions.json', sessions);
    });
}

function getToken(req) {
    const match = /^Bearer (.+)$/.exec(req.headers.authorization || '');
    return match ? match[1].trim() : null;
}

async function findUserByToken(token) {
    const sessions = await readJson('sessions.json', {});
    const session = sessions[sha256(token)];
    if (!session || session.expiresAt < Date.now()) return null;
    const users = await readJson('users.json', []);
    const user = users.find(u => u.id === session.userId);
    return user ? { id: user.id, username: user.username } : null;
}

async function requireAuth(req, res, next) {
    try {
        const token = getToken(req);
        const user = token ? await findUserByToken(token) : null;
        if (!user) {
            return res.status(401).json({ error: 'Authentication required', code: 401 });
        }
        req.user = user;
        req.token = token;
        next();
    }catch (err) {
        next(err);
    }
}

async function optionalAuth(req, res, next) {
    try {
        const token = getToken(req);
        req.user = token ? await findUserByToken(token) : null;
        next();
    }catch (err) {
        next(err);
    }
}

module.exports = {hashPassword, verifyPassword, createSession, deleteSession, requireAuth, optionalAuth};