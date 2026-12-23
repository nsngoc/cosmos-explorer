const express = require('express');
const { read } = require('fs');
const fs = require('fs').promises;
const path = require('path');

const app = express();
const PORT = 3000;

async function readJson(fileName){
    const filePath = path.join(__dirname, 'data', fileName);
    const text = await fs.readFile(filePath,'utf8');
    return JSON.parse(text);
}

app.get((req,res,next) => {
    res.json({ok: true, message: 'Cosmos Explorer is alive'});
});

app.use((req, res, next) => {
    console.log(`${req.method} ${req.url}`);
    next();
});

app.get('/api/planets', async(req,res,next) =>{
    try{
        const page = req.query.page == undefined ? 1: Number(req.query.page);
        const limit = req.query.limit == undefined ? 10: Number(req.query.limit);
        const q = (req.query.q || '').toLowerCase();

        if(!Number.isInteger(page) || page < 1 || !Number.isInteger(limit) || limit < 1){
            return res.status(400).json({error: 'page and limit must be possitive integers', code: 400});
        }
        let planets = await readJson('planets.json');
        if(q){
            planets = planets.filter(p => p.name.toLowerCase().includes(q));
        }

        const total = planets.length;
        const start = (page - 1)*limit;
        const data = planets
            .slice(start,start+limit)
            .map(({id, name, type, thumbnail})=> ({id, name, type, thumbnail}));

        res.json({total, data});
    } catch(err){
        next(err);
    }
});

app.get('/api/planets/:id', async(req, res, next)=> {
    try{
        const id = Number(req.params.id);
        if(!Number.isInteger(id)){
            return res.status(400).json({error: 'id must be an integer', code: 400});
        }

        const planets = await readJson('planets.json');
        const planet = planets.find(p=> p.id === id);

        if(!planet){
            return res.status(404).json({error: 'Planet not found', code: 404});
        }
        res.json(planet);
    }catch(err){
        next(err);
    }
});

app.use((req,res)=> {
    res.status(404).json({error: 'Route not found', code: 404});
});

app.use((err,req,res,next)=>{
    console.error(err);
    res.status(500).json({error: 'Internal Server Error', code: 500});
});

app.listen(PORT, () => {
  console.log(`Server: http://127.0.0.1:${PORT}`);
});