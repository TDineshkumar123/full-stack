const { processData } = require('../lib/processor');

module.exports = (req, res) => {
    // ── CORS ──
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET, POST, OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type');

    if (req.method === 'OPTIONS') return res.status(200).end();

    // ── GET ──
    if (req.method === 'GET') {
        return res.status(200).json({ operation_code: 1 });
    }

    // ── POST ──
    if (req.method !== 'POST') {
        return res.status(405).json({ error: 'Method not allowed' });
    }

    try {
        const { data } = req.body;
        if (!data || !Array.isArray(data)) {
            return res.status(400).json({
                error: 'Invalid request body. "data" must be an array of strings.',
            });
        }
        const result = processData(data);
        return res.status(200).json(result);
    } catch (err) {
        console.error('Processing error:', err);
        return res.status(500).json({ error: 'Internal server error.' });
    }
};
