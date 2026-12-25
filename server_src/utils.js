const fs = require('fs').promises;
const path = require('path');

async function readJson(fileName) {
    const filePath = path.join(__dirname, 'data', fileName);
    const text = await fs.readFile(filePath, 'utf8');
    return JSON.parse(text);
}

function getPaging(req){
    const page = req.query.page === undefined ? 1: Number(req.query.page);
    const limit = req.query.limit === undefined ? 10: Number(req.query.limit);
    if (!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1){
        return null;
    }
    return {page, limit};
}

function getText(value){
    return typeof value === 'string' ? value.trim().toLocaleLowerCase() : '';
}

function matchesText(item, fields, q){
    return fields.some(field => String(item[field] ?? '').toLowerCase().includes(q));
}

function pickFields(obj,fields){
    const result = {};
    for (const field of fields){
        result[field] = obj[field];
    }
    return result;
}

function pickRandom(list) {
  if (!Array.isArray(list) || list.length === 0) return null;
  return list[Math.floor(Math.random() * list.length)];
}

module.exports = { readJson, getPaging, getText, matchesText, pickFields, pickRandom };