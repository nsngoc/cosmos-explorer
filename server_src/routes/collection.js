const express = require('express');
const {readJson, getPaging, getText, matchesText, pickFields} = require('../utils');

function createCollectionRouter({ file, label, listFields, searchFields, filterFields = [] }){
    const router = express.Router();
    router.get('/', async(req,res,next)=>{
        try{
            const paging = getPaging(req);
            if(!paging){
                return res.status(400).json({error: 'page and limit must be possitive integer', code: 400});
            }
            
            const q = getText(req.query.q);
            let items = await readJson(file);

            if(q){
                items = items.filter(item => matchesText(item, searchFields, q));
            }
            for (const field of filterFields){
                const wanted = getText(req.query[field]);
                if(wanted){
                    items = items.filter(item => String(item[field] ?? '').toLowerCase() === wanted);
                }
            }

            const total = items.length;
            const start = (paging.page - 1)*paging.limit;
            const data = items
                .slice(start, start + paging.limit)
                .map(item => pickFields(item, listFields));

            res.json({total, data});
        }catch(err){
            next(err);
        }
    });

    router.get('/:id',async(req,res,next)=>{
        try{
            const id = Number(req.params.id);
            if(!Number.isInteger(id)){
                return res.status(400).json({error: 'id must be an integer', code: 400});
            }
            const items = await readJson(file);
            const item = items.find(i=>i.id===id);
            if(!item){
                return res.status(404).json({error: lable + 'not found', code: 404});
            }
            res.json(item);
        }catch(err){
            next(err);
        }
    });

    return router;
}

module.exports = createCollectionRouter;