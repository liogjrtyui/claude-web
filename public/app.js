const messagesEl = document.getElementById('messages');
const promptInput = document.getElementById('prompt-input');
const sendBtn = document.getElementById('send-btn');
const statusText = document.getElementById('status-text');
const clearBtn = document.getElementById('clear-btn');

let sessionId = null;
let isRunning = false;

promptInput.addEventListener('input', () => {
  promptInput.style.height = 'auto';
  promptInput.style.height = Math.min(promptInput.scrollHeight, 200) + 'px';
});

promptInput.addEventListener('keydown', (e) => {
  if (e.ctrlKey && e.key === 'Enter') { e.preventDefault(); sendPrompt(); }
});

document.querySelectorAll('.quick-btn').forEach(btn => {
  btn.addEventListener('click', () => {
    promptInput.value = btn.dataset.prompt;
    sendPrompt();
  });
});

clearBtn.addEventListener('click', () => {
  if (!isRunning) { messagesEl.innerHTML = ''; addMessage('system', '💬 已清空'); }
});

sendBtn.addEventListener('click', sendPrompt);

function addMessage(role, content) {
  const div = document.createElement('div');
  div.className = `message ${role}`;
  if (role === 'assistant') {
    div.innerHTML = renderMarkdown(content);
  } else {
    div.textContent = content;
  }
  messagesEl.appendChild(div);
  messagesEl.scrollTop = messagesEl.scrollHeight;
  return div;
}

function renderMarkdown(text) {
  let html = text
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  html = html.replace(/```(\w*)\n([\s\S]*?)```/g, (_, lang, code) =>
    `<pre><code class="language-${lang}">${code.trim()}</code></pre>`);
  html = html.replace(/`([^`]+)`/g, '<code>$1</code>');
  html = html.replace(/\*\*([^*]+)\*\*/g, '<strong>$1</strong>');
  html = html.replace(/\*([^*]+)\*/g, '<em>$1</em>');
  const lines = html.split('\n');
  let result = '', inList = false;
  for (const line of lines) {
    if (line.startsWith('- ') || line.startsWith('* ')) {
      if (!inList) { result += '<ul>'; inList = true; }
      result += `<li>${line.slice(2)}</li>`;
    } else {
      if (inList) { result += '</ul>'; inList = false; }
      if (!line.trim()) continue;
      if (line.startsWith('### ')) result += `<h3>${line.slice(4)}</h3>`;
      else if (line.startsWith('## ')) result += `<h2>${line.slice(3)}</h2>`;
      else if (line.startsWith('# ')) result += `<h1>${line.slice(2)}</h1>`;
      else result += `<p>${line}</p>`;
    }
  }
  if (inList) result += '</ul>';
  return result;
}

async function sendPrompt() {
  const prompt = promptInput.value.trim();
  if (!prompt || isRunning) return;

  addMessage('user', prompt);
  promptInput.value = '';
  promptInput.style.height = 'auto';

  const typing = document.createElement('div');
  typing.className = 'typing';
  typing.innerHTML = '<span></span><span></span><span></span>';
  messagesEl.appendChild(typing);
  messagesEl.scrollTop = messagesEl.scrollHeight;

  isRunning = true;
  sendBtn.disabled = true;
  statusText.textContent = '思考中...';
  statusText.className = 'running';

  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ prompt, sessionId }),
    });

    typing.remove();

    if (!res.ok) {
      const err = await res.text();
      addMessage('system', `❌ ${err.slice(0,200)}`);
      statusText.textContent = '错误 ✗';
      statusText.className = 'error';
      return;
    }

    const data = await res.json();
    sessionId = data.sessionId || sessionId;

    if (data.error) {
      addMessage('system', `❌ ${data.error}`);
      statusText.textContent = '错误 ✗';
      statusText.className = 'error';
    } else {
      addMessage('assistant', data.text || '（空响应）');
      statusText.textContent = '完成 ✓';
      statusText.className = '';
    }
  } catch (err) {
    typing.remove();
    addMessage('system', `❌ ${err.message}`);
    statusText.textContent = '连接错误 ✗';
    statusText.className = 'error';
  } finally {
    isRunning = false;
    sendBtn.disabled = false;
  }
}

setInterval(() => {
  fetch('/api/sessions').then(r => r.json()).then(d => {
    document.title = d.active > 0 ? `🐾 DeepSeek (${d.active})` : '🐾 DeepSeek Chat';
  }).catch(() => {});
}, 5000);

promptInput.focus();
addMessage('system', '👋 欢迎！输入问题即可与 DeepSeek 对话。');
