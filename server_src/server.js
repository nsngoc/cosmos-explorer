const express = require('express');

const app = express();
const PORT = 3000;

app.use(express.json());

app.use((req,res,next)=>{
    console.log(`${req.method} ${req.url}`);
    next();
});

app.get('/api/ping', (req, res)=>{
    res.json({ok: true,message: 'Cosmos Explorer is alive'});
});

app.use('/api/planets',require('./routes/planets'));
app.use('/api/stars', require('./routes/stars'));
app.use('/api/stars', require('./routes/stars'));
app.use('/api/glossary', require('./routes/glossary'));

app.use((req,res)=>{
    res.status(404).json({error: 'Router not found', code: 404});
});

app.use((err,req,res,next)=>{
    console.error(err);
    res.status(500).json({error: 'Internal Server Error', code: 500});
});

app.listen(PORT, ()=>{
    console.log(`Server: http://127.0.0.1:${PORT}`);
});

