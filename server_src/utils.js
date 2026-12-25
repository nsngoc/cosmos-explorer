const fs = require('fs').promises;
const path = require('path');


async function readJson(fileName, fallback) {
    const filePath = path.join(__dirname, 'data', fileName);
    try {
        const text = await fs.readFile(filePath, 'utf8');
        return JSON.parse(text);
    }catch (err) {
        if (err.code === 'ENOENT' && fallback !== undefined) return fallback;
        throw err;
    }
}

async function writeJson(fileName, data) {
    const filePath = path.join(__dirname, 'data', fileName);
    const tmpPath = filePath + '.tmp';
    await fs.writeFile(tmpPath, JSON.stringify(data, null, 2), 'utf8');
    await fs.rename(tmpPath, filePath);
}

let lockChain = Promise.resolve();
function withLock(task) {
    const result = lockChain.then(task);
    lockChain = result.catch(() => {});
    return result;
}

function getPaging(req) {
    const page = req.query.page === undefined ? 1 : Number(req.query.page);
    const limit = req.query.limit === undefined ? 10 : Number(req.query.limit);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1) {
        return null;
    }
    return { page, limit };
}

function getText(value) {
    return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

function matchesText(item, fields, q) {
    return fields.some(field => String(item[field] ?? '').toLowerCase().includes(q));
}

function pickFields(obj, fields) {
    const result = {};
    for(const field of fields) {
        result[field] = obj[field];
    }
    return result;
}

function pickRandom(list) {
    if (!Array.isArray(list) || list.length === 0) return null;
    return list[Math.floor(Math.random() * list.length)];
}

module.exports = {readJson, writeJson, withLock, getPaging, getText, matchesText, pickFields, pickRandom};