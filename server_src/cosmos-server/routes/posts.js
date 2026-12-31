const express = require('express');
const fs = require('fs').promises;
const path = require('path');
const crypto = require('crypto');
const { readJson, writeJson, withLock, getPaging } = require('../utils');
const { requireAuth, optionalAuth } = require('../security');

const router = express.Router();

const UPLOAD_DIR = path.join(__dirname, '..', 'uploads');
const MAX_IMAGE_BYTES = 5 * 1024 * 1024;
const MAX_CAPTION = 280;
const MAX_POSTS_PER_USER = 20;

function detectImageType(buf) {
    if (buf.length >= 3 && buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) {
        return { ext: 'jpg', mime: 'image/jpeg' };
    }
    if (buf.length >= 8 && buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) {
        return { ext: 'png', mime: 'image/png' };
    }
    if (buf.length >= 12 && buf.toString('ascii', 0, 4) === 'RIFF' && buf.toString('ascii', 8, 12) === 'WEBP') {
        return { ext: 'webp', mime: 'image/webp' };
    }
    return null;
}

function decodeImage(input) {
    if (typeof input !== 'string') return null;
    const base64 = input.replace(/^data:[^;,]+;base64,/, '');
    if (!/^[A-Za-z0-9+/]+={0,2}$/.test(base64)) return null;
    return Buffer.from(base64, 'base64');
}

async function loadLikes() {
    const favorites = await readJson('favorites.json', []);
    return favorites.filter(f => f.type === 'post');
}

function toPublic(post, likes, viewer) {
    return {
        id: post.id,
        caption: post.caption,
        username: post.username,
        createdAt: post.createdAt,
        image_url: '/api/posts/' + post.id + '/image',
        download_url: '/api/posts/' + post.id + '/image?download=1',
        likeCount: likes.filter(l => l.id === post.id).length,
        likedByMe: viewer ? likes.some(l => l.id === post.id && l.userId === viewer.id) : false,
        mine: viewer ? post.userId === viewer.id : false
    };
}

function parseId(req, res) {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
        res.status(400).json({ error: 'id must be an integer', code: 400 });
        return null;
    }
    return id;
}

router.post('/', requireAuth, async (req, res, next) => {
    try {
        const { caption = '', image } = req.body ?? {};

        if (typeof caption !== 'string' || caption.trim().length > MAX_CAPTION) {
            return res.status(400).json({ error: 'caption must be text of at most ' + MAX_CAPTION + ' characters', code: 400 });
        }
        const buffer = decodeImage(image);
        if (!buffer) {
            return res.status(400).json({ error: 'image must be a base64 string', code: 400 });
        }
        if (buffer.length > MAX_IMAGE_BYTES) {
            return res.status(413).json({ error: 'image must be at most 5 MB', code: 413 });
        }
        const type = detectImageType(buffer);
        if (!type) {
        return res.status(400).json({ error: 'image must be a JPEG, PNG or WebP file', code: 400 });
        }

    await fs.mkdir(UPLOAD_DIR, { recursive: true });
    const fileName = crypto.randomBytes(16).toString('hex') + '.' + type.ext;
    const filePath = path.join(UPLOAD_DIR, fileName);
    await fs.writeFile(filePath, buffer, { flag: 'wx' });

    let post;
    try {
        post = await withLock(async () => {
            const posts = await readJson('posts.json', []);
            if (posts.filter(p => p.userId === req.user.id).length >= MAX_POSTS_PER_USER) {
                return null;
            }
            const newPost = {
                id: posts.reduce((max, p) => Math.max(max, p.id), 0) + 1,
                userId: req.user.id,
                username: req.user.username,
                caption: caption.trim(),
                file: fileName,
                createdAt: new Date().toISOString()
            };
        posts.push(newPost);
        await writeJson('posts.json', posts);
        return newPost;
        });
    }catch(err) {
        await fs.unlink(filePath).catch(() => {});
        throw err;
    }

    if (!post) {
        await fs.unlink(filePath).catch(() => {});
        return res.status(403).json({ error: 'post limit reached (' + MAX_POSTS_PER_USER + ' per user)', code: 403 });
    }

    res.status(201).json(toPublic(post, [], req.user));
    }catch (err) {
        next(err);
    }
});

router.get('/', optionalAuth, async (req, res, next) => {
    try {
        const paging = getPaging(req);
        if (!paging) {
        return res.status(400).json({ error: 'page and limit must be positive integers', code: 400 });
        }

    const posts = (await readJson('posts.json', [])).reverse();   // mới nhất lên đầu
    const likes = await loadLikes();

    const total = posts.length;
    const start = (paging.page - 1) * paging.limit;
    const data = posts.slice(start, start + paging.limit).map(p => toPublic(p, likes, req.user));

    res.json({ total, data });
    }catch (err) {
        next(err);
    }
});

router.get('/:id', optionalAuth, async (req, res, next) => {
    try {
        const id = parseId(req, res);
        if (id === null) return;

        const posts = await readJson('posts.json', []);
        const post = posts.find(p => p.id === id);
        if (!post) {
            return res.status(404).json({ error: 'Post not found', code: 404 });
        }
        res.json(toPublic(post, await loadLikes(), req.user));
    }catch (err) {
        next(err);
    }
});

router.get('/:id/image', async (req, res, next) => {
    try {
        const id = parseId(req, res);
        if (id === null) return;

        const posts = await readJson('posts.json', []);
        const post = posts.find(p => p.id === id);
        if (!post) {
            return res.status(404).json({ error: 'Post not found', code: 404 });
        }

        res.set('X-Content-Type-Options', 'nosniff');
        res.set('Cache-Control', 'public, max-age=3600');
        const filePath = path.join(UPLOAD_DIR, post.file);

        if (req.query.download === '1') {
            const downloadName = 'cosmos-post-' + post.id + path.extname(post.file);
            return res.download(filePath, downloadName, err => {
            if (err && !res.headersSent) next(err);
            });
        }
        res.sendFile(filePath, err => {
        if (err) next(err);
        });
    }catch (err) {
        next(err);
    }
});

router.delete('/:id', requireAuth, async (req, res, next) => {
    try {
        const id = parseId(req, res);
        if (id === null) return;

        const result = await withLock(async () => {
        const posts = await readJson('posts.json', []);
        const index = posts.findIndex(p => p.id === id);
        if (index === -1) return 'missing';
        if (posts[index].userId !== req.user.id) return 'forbidden';

        const [removed] = posts.splice(index, 1);
        await writeJson('posts.json', posts);

        const favorites = await readJson('favorites.json', []);
        const kept = favorites.filter(f => !(f.type === 'post' && f.id === id));
        if (kept.length !== favorites.length) await writeJson('favorites.json', kept);

        return removed;
        });

        if (result === 'missing') {
            return res.status(404).json({ error: 'Post not found', code: 404 });
        }
        if (result === 'forbidden') {
            return res.status(403).json({ error: 'you can only delete your own posts', code: 403 });
        }

        await fs.unlink(path.join(UPLOAD_DIR, result.file)).catch(() => {});
        res.json({ ok: true });
    }catch (err) {
        next(err);
    }
});

module.exports = router;