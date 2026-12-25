const express = require('express');
const {readJson, pickRandom} = require('../utils');

const router = express.Router();

router.get('/', async (req, res, next) => {
    try {
        const hero = await readJson('hero.json');
        res.json({
            image: pickRandom(hero.images),
            question: pickRandom(hero.questions),
            inspiration: hero.inspiration,
            chapters: hero.chapters,
            steps: hero.steps
        });
    }catch (err) {
        next(err);
    }
});

module.exports = router;