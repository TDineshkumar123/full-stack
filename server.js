const express = require('express');
const cors    = require('cors');
const path    = require('path');
const { processData } = require('./lib/processor');

const app  = express();
const PORT = process.env.PORT || 3000;

// ── Middleware ──
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// ── GET /bfhl ──
app.get('/bfhl', (_req, res) => {
    res.json({ operation_code: 1 });
});

// ── POST /bfhl ──
app.post('/bfhl', (req, res) => {
    try {
        const { data } = req.body;
        if (!data || !Array.isArray(data)) {
            return res.status(400).json({
                error: 'Invalid request body. "data" must be an array of strings.',
            });
        }
        const result = processData(data);
        return res.json(result);
    } catch (err) {
        console.error('Processing error:', err);
        return res.status(500).json({ error: 'Internal server error.' });
    }
});

// ── Start ──
app.listen(PORT, () => {
    console.log(`🚀  BFHL server running → http://localhost:${PORT}`);
});
