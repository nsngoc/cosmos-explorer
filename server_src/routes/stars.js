const express = require('express');
const {readJson, getPaging, getText} = require('../utils');

const router = express.Router();

router.get('/', async(req,res,next) => {
    try{
        const paging = getPaging(req);
        if (!paging){
            return res.status(400).json({error: 'page and limit must be positive integers', code: 400});
        }
        const q = getText(req.query.q);

        let stars = await readJson('stars.json');
        if(q){
            stars = stars.filter(s => s.name.toLowerCase().includes(q));
        }

        const total = stars.length;
        const start = (paging.page - 1) * paging.limit;
        const data = stars
            .slice(start,start + paging.limit)
            .map(({id, name, type, thumbnail}) => ({id, name, type, thumbnail}));

        res.json({total, data});
    } catch(err){
        next(err);
    }
});

router.get('/:id', async(req,res,next)=>{
    try{
        const id = Number(req.params.id);
        if(!Number.isInteger(id)){
            return res.status(400).json({error: 'id must be an integer', code: 400});
        }
        const stars = await readJson('stars.json');
        const star = stars.find(p => p.id === id);
        if(!star){
            return res.status(404).json({error: 'Star not found', code: 404});
        }
        res.json(star);
    } catch (err){
        next(err);
    }
});

module.exports = router;