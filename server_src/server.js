const express = require('express');

const app = express();
const PORT = 3000;

app.get('/api/ping', (req,res) => {
    res.json({ok:true,message: 'Cosmos Explorer is alive'});
});

app.listen(PORT,() => {
    console.log(`Server: http://127.0.0.1:${PORT}`)
});

