const express = require('express');
const app = express();
app.use(express.json());

const FIREBASE_URL = process.env.FIREBASE_URL || 'https://voice-yok-b9493-default-rtdb.firebaseio.com';

app.all('*', async (req, res) => {
  const path = req.path;
  const targetUrl = `${FIREBASE_URL}${path}.json`;
  
  try {
    const fbRes = await fetch(targetUrl, {
      method: req.method,
      headers: { 'Content-Type': 'application/json' },
      body: req.method !== 'GET' ? JSON.stringify(req.body) : undefined,
    });
    const text = await fbRes.text();
    res.status(fbRes.status).setHeader('Content-Type', 'application/json').send(text);
  } catch (e) {
    res.status(502).json({ error: String(e) });
  }
});

const PORT = process.env.PORT || 3000;
app.listen(PORT, () => {
  console.log(`Proxy running on port ${PORT}`);
});
