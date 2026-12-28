const express = require('express');
const { getPaging, getText } = require('../utils');

const router = express.Router();

const API_KEY = process.env.NASA_API_KEY || 'DEMO_KEY';

const APOD_URL = process.env.NASA_APOD_URL || 'https://api.nasa.gov/planetary/apod';
const IMAGES_URL = process.env.NASA_IMAGES_URL || 'https://images-api.nasa.gov/search';

const TIMEOUT_MS = 8000;
const TTL_LATEST = 60 * 60 * 1000;         
const TTL_DATED = 24 * 60 * 60 * 1000;      
const TTL_IMAGES = 24 * 60 * 60 * 1000;
const RETRY_AFTER_FAIL = 60 * 1000;        
const MAX_CACHE_ENTRIES = 200;
const MAX_IMAGE_LIMIT = 24;
const FIRST_APOD_DATE = '1995-06-16';

class UpstreamError extends Error {
    constructor(status, message) {
        super(message);
        this.status = status;
    }
}


async function fetchJson(url) {
    let res;
    try {
        res = await fetch(url, { signal: AbortSignal.timeout(TIMEOUT_MS), headers: { Accept: 'application/json' } });
    }catch {
        throw new UpstreamError(502, 'NASA service is unreachable');
    }
    if (res.status === 429) throw new UpstreamError(503, 'NASA rate limit reached, try again later');
    if (res.status === 400 || res.status === 404) throw new UpstreamError(404, 'NASA has no result for this request');
    if (res.status === 403) console.warn('[nasa] NASA rejected the API key (check NASA_API_KEY)');
    if (!res.ok) throw new UpstreamError(502, 'NASA service error');
    try {
        return await res.json();
    }catch {
        throw new UpstreamError(502, 'NASA returned an invalid response');
    }
}


const cache = new Map();      
const inflight = new Map();   

function remember(key, value, ttl, stale) {
    cache.delete(key);
    if (cache.size >= MAX_CACHE_ENTRIES) cache.delete(cache.keys().next().value);   
        cache.set(key, { value, expires: Date.now() + ttl, stale });
}

async function cached(key, ttl, load) {
    const hit = cache.get(key);
    if (hit && hit.expires > Date.now()) return { value: hit.value, stale: hit.stale };
    if (inflight.has(key)) return inflight.get(key);

    const job = (async () => {
    try {
        const value = await load();
        remember(key, value, ttl, false);
        return { value, stale: false };
    }catch (err) {
    if (hit && !(err instanceof UpstreamError && err.status === 404)) {
        remember(key, hit.value, RETRY_AFTER_FAIL, true);
        return { value: hit.value, stale: true };
    }
    throw err;
    }finally {
        inflight.delete(key);
    }
    })();
    inflight.set(key, job);
    return job;
}


function text(value) {
    return typeof value === 'string' ? value.replace(/\s+/g, ' ').trim() : '';
}

function plain(value) {
    if (typeof value !== 'string') return '';
    return text(value
        .replace(/<[^>]*>/g, ' ')
        .replace(/&quot;/g, '"')
        .replace(/&#39;|&apos;/g, "'")
        .replace(/&lt;/g, '<')
        .replace(/&gt;/g, '>')
        .replace(/&amp;/g, '&'));
}

function safeUrl(value) {
    if (typeof value !== 'string' || !/^https?:\/\//i.test(value)) return null;
    return value.replace(/^http:\/\//i, 'https://');
}

function toApod(raw) {
    const mediaUrl = safeUrl(raw?.url);
    if (typeof raw?.title !== 'string' || typeof raw?.date !== 'string' || !mediaUrl) {
        throw new UpstreamError(502, 'NASA returned an unexpected response');
    }
    return {
        date: raw.date,
        title: text(raw.title),
        explanation: text(raw.explanation),
        media_type: raw.media_type === 'video' ? 'video' : 'image',
        media_url: mediaUrl,
        hd_url: safeUrl(raw.hdurl),
        copyright: text(raw.copyright) || null,
        source_url: 'https://apod.nasa.gov/apod/astropix.html'
    };
}

function toImages(raw) {
    const items = raw?.collection?.items;
    if (!Array.isArray(items)) {
        throw new UpstreamError(502, 'NASA returned an unexpected response');
    }
    const data = [];
    for (const item of items) {
        const d = Array.isArray(item?.data) ? item.data[0] : null;
        if (!d || typeof d.nasa_id !== 'string') continue;
        const preview = Array.isArray(item.links) ? item.links.find(l => l?.rel === 'preview') : null;
        const description = plain(d.description);
        data.push({
            nasa_id: d.nasa_id,
            title: plain(d.title),
            description: description.length > 400 ? description.slice(0, 400) + '...' : description,
            date_created: typeof d.date_created === 'string' ? d.date_created : null,
            center: text(d.center) || null,
            photographer: text(d.photographer) || text(d.secondary_creator) || null,
            thumbnail_url: safeUrl(preview?.href),
            source_url: 'https://images.nasa.gov/details/' + encodeURIComponent(d.nasa_id)
        });
    }
  const totalHits = raw.collection.metadata?.total_hits;
  return { total: Number.isInteger(totalHits) ? totalHits : data.length, data };
}

function sendUpstreamError(err, res, next) {
    if (!(err instanceof UpstreamError)) return next(err);
    if (err.status >= 500) console.warn('[nasa]', err.message);
    res.status(err.status).json({ error: err.message, code: err.status });
}


function parseDate(value) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
    const d = new Date(value + 'T00:00:00Z');
    if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== value) return false;
    const today = new Date().toISOString().slice(0, 10);
    return value >= FIRST_APOD_DATE && value <= today;
}

router.get('/apod', async (req, res, next) => {
    try {
        let date = null;
        if (req.query.date !== undefined) {
            if (typeof req.query.date !== 'string' || !parseDate(req.query.date)) {
            return res.status(400).json({ error: 'date must be a real date (YYYY-MM-DD) between ' + FIRST_APOD_DATE + ' and today', code: 400 });
        }
        date = req.query.date;
    }

    const { value, stale } = await cached('apod:' + (date || 'latest'), date ? TTL_DATED : TTL_LATEST, async () => {
        const url = new URL(APOD_URL);
        url.searchParams.set('api_key', API_KEY);
        if (date) url.searchParams.set('date', date);
        return toApod(await fetchJson(url));
    });

    res.json({ ...value, stale });
    }catch (err) {
        sendUpstreamError(err, res, next);
    }
});


router.get('/images', async (req, res, next) => {
    try {
        const q = getText(req.query.q);
        if (!q || q.length > 100) {
            return res.status(400).json({ error: 'q is required (1 to 100 characters)', code: 400 });
        }
        const paging = getPaging(req);
        if (!paging || paging.limit > MAX_IMAGE_LIMIT) {
        return res.status(400).json({ error: 'page and limit must be positive integers (limit at most ' + MAX_IMAGE_LIMIT + ')', code: 400 });
    }

    const key = 'images:' + paging.page + ':' + paging.limit + ':' + q;
    const { value, stale } = await cached(key, TTL_IMAGES, async () => {const url = new URL(IMAGES_URL);
        url.searchParams.set('q', q);
        url.searchParams.set('media_type', 'image');
        url.searchParams.set('page', String(paging.page));
        url.searchParams.set('page_size', String(paging.limit));
        return toImages(await fetchJson(url));
    });

    res.json({ query: q, page: paging.page, limit: paging.limit, total: value.total, data: value.data, stale });
    }catch (err) {
        sendUpstreamError(err, res, next);
    }
});

module.exports = router;