import { useEffect, useRef, useState } from 'react';
import { Send, Sparkles } from 'lucide-react';
import { api } from '../lib/api.js';
import './assistant.css';

const SUGGESTIONS = [
  'What do I have today?',
  'When am I free this week?',
  'Which deadline should I start first?',
  'Plan my evening for studying',
];

export default function Assistant() {
  const [messages, setMessages] = useState([]);
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  const endRef = useRef(null);

  useEffect(() => { endRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' }); }, [messages, busy]);

  const send = async (content) => {
    content = content.trim();
    if (!content || busy) return;
    const next = [...messages, { role: 'user', content }];
    setMessages(next);
    setText('');
    setBusy(true);
    try {
      const r = await api.post('/chat', { messages: next });
      setMessages((m) => [...m, { role: 'assistant', content: r.reply }]);
    } catch (err) {
      setMessages((m) => [...m, { role: 'assistant', content: err.message, error: true }]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="page chat-page">
      <div className="page-head">
        <div>
          <h1>Assistant</h1>
          <p>Ask about your classes, deadlines and free time.</p>
        </div>
      </div>

      <div className="card chat-card">
        <div className="chat-log" aria-live="polite">
          {messages.length === 0 && (
            <div className="chat-empty">
              <Sparkles size={22} />
              <p className="muted">I can see your next 7 days and upcoming deadlines. Try one of these:</p>
              <div className="chat-chips">
                {SUGGESTIONS.map((s) => <button key={s} className="btn sm" onClick={() => send(s)}>{s}</button>)}
              </div>
            </div>
          )}
          {messages.map((m, i) => (
            <div key={i} className={`chat-msg ${m.role}${m.error ? ' error' : ''}`}>{m.content}</div>
          ))}
          {busy && <div className="chat-msg assistant muted">Thinking…</div>}
          <div ref={endRef} />
        </div>

        <form className="chat-input" onSubmit={(e) => { e.preventDefault(); send(text); }}>
          <input className="input" placeholder="Ask anything about your week…" value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} aria-label="Message" />
          <button className="btn primary" disabled={busy || !text.trim()} aria-label="Send"><Send size={17} /></button>
        </form>
      </div>
    </div>
  );
}
