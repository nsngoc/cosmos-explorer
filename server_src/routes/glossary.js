const express = require('express');
const {readJson, getText, matchesText} = require('../utils');

const router = express.Router();

router.get('/',async(req,res,next) => {
    try{
        const q = getText(req.query.q);
        const letter = getText(req.query.letter);

        if(letter && !/^[a-z]$/.test(letter)){
            return res.status(400).json({error: 'letter must be a single letter A-Z', code: 400});
        }

        let terms = await readJson('glossary.json');
        if(q){
            terms = terms.filter(t=>matchesText(t,['term','definition'],q));
        }
        if(letter){
            terms = terms.filter(t=>t.term.toLowerCase().startsWith(letter));
        }
        terms.sort((a,b)=>a.term.localeCompare(b.term));

        res.json(terms);
    }catch(err){
        next(err);
    }
});

module.exports = router;