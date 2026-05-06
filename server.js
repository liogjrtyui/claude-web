const express = require('express');
const https = require('https');
const path = require('path');
const crypto = require('crypto');
const fs = require('fs');

const logFile = path.join(__dirname, 'server.log');
function log(msg) {
  const line = `[${new Date().toISOString()}] ${msg}`;
  console.log(line);
  fs.appendFileSync(logFile, line + '\n');
}

log('Starting...');

const app = express();
const PORT = 3000;
const API_KEY = 'sk-88aa9e1579604f6eac4ea24e3d711bf9';

const sessions = new Map();

app.use(express.json({ limit: '1mb' }));
app.use(express.static(path.join(__dirname, 'public')));

// POST /api/chat — 非流式，等完整结果再返回
app.post('/api/chat', (req, res) => {
  const { prompt, sessionId: existingId } = req.body;
  if (!prompt) return res.status(400).json({ error: 'prompt is required' });

  const sid = existingId || crypto.randomUUID();
  sessions.set(sid, Date.now());

  log(`[${sid.slice(0,8)}] >> ${prompt.slice(0,80)}`);

  // 直接调 DeepSeek API，非流式
  const body = JSON.stringify({
    model: 'deepseek-chat',
    messages: [{ role: 'user', content: prompt }],
    stream: false,
    max_tokens: 4096,
  });

  const apiReq = https.request({
    hostname: 'api.deepseek.com',
    path: '/chat/completions',
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      'Authorization': `Bearer ${API_KEY}`,
      'Content-Length': Buffer.byteLength(body),
    },
    timeout: 120000,
  });

  apiReq.on('response', (apiRes) => {
    let buf = '';
    apiRes.on('data', c => buf += c.toString());
    apiRes.on('end', () => {
      try {
        const json = JSON.parse(buf);
        const text = json.choices?.[0]?.message?.content || '';
        log(`[${sid.slice(0,8)}] ✓ ${text.length} chars`);
        res.json({ text, sessionId: sid });
      } catch (e) {
        log(`[${sid.slice(0,8)}] parse err: ${e.message}`);
        res.status(500).json({ error: 'API parse error' });
      }
      sessions.delete(sid);
    });
  });

  apiReq.on('error', (e) => {
    log(`[${sid.slice(0,8)}] err: ${e.message}`);
    if (!res.headersSent) res.status(500).json({ error: e.message });
    sessions.delete(sid);
  });

  apiReq.on('timeout', () => {
    apiReq.destroy();
    if (!res.headersSent) res.status(504).json({ error: 'timeout' });
    sessions.delete(sid);
  });

  apiReq.write(body);
  apiReq.end();
});

app.get('/api/sessions', (req, res) => {
  res.json({ active: sessions.size });
});

app.listen(PORT, () => {
  log(`🐾 Ready → http://localhost:${PORT}`);
});
