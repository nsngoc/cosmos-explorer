const express = require('express');
const {readJson, getText, matchesText} = require('../utils');

const router = express.Router();

const SEARCH_SOURCES = {
    planets:     {file: 'planets.json',     fields: ['name', 'description', 'type'],         nameField: 'name' },
    stars:       {file: 'stars.json',       fields: ['name', 'description'],                 nameField: 'name' },
    glossary:    {file: 'glossary.json',    fields: ['term', 'definition'],                  nameField: 'term' },
    gallery:     {file: 'gallery.json',     fields: ['title', 'caption', 'subject'],         nameField: 'title' },
    instruments: {file: 'instruments.json', fields: ['name', 'description', 'agency'],       nameField: 'name' },
    missions:    {file: 'missions.json',    fields: ['name', 'summary', 'target', 'agency'], nameField: 'name' },
    media:       {file: 'media.json',       fields: ['title', 'summary'],                    nameField: 'title' }
};

router.get('/', async (req, res, next) => {
    try {
        const q = getText(req.query.q);
        const category = getText(req.query.category);

        if (!q) {
            return res.status(400).json({ error: 'q is required', code: 400 });
        }

        if (category && !Object.hasOwn(SEARCH_SOURCES, category)) {
            const allowed = Object.keys(SEARCH_SOURCES).join(', ');
            return res.status(400).json({ error: 'category must be one of: ' + allowed, code: 400 });
        }

        const groups = category ? [category] : Object.keys(SEARCH_SOURCES);
        const results = {};
        let total = 0;

        for (const group of groups) {
            const source = SEARCH_SOURCES[group];
            const items = await readJson(source.file);
            results[group] = items
                .filter(item=>matchesText(item,source.fields,q))
                .map(item => ({id: item.id, name: item[source.nameField]}));
            total += results[group].length;
        }

        res.json({query: q,total, results});
    } catch(err){
        next(err);
    }
});

module.exports = router;