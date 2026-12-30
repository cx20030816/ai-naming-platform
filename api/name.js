const { resolveModel } = require('../lib/models');
const { getSupabase, TABLE } = require('../lib/supabase');

/** 起名指令：让模型直接输出 3 组「名字 + 寓意」，便于流式展示 */
function buildMessages(requirement, style) {
  const styleLine = style ? `风格偏好：${style}。` : '';
  return [
    {
      role: 'system',
      content:
        '你是一位中文起名顾问。根据用户需求给出 3 组候选名字，' +
        '每组单独一行，格式为「名字：寓意解释（不超过30字）」。' +
        '不要输出开场白、不要输出总结，直接给结果。'
    },
    {
      role: 'user',
      content: `起名需求：${requirement}。${styleLine}`
    }
  ];
}

/** 流式结束后把最终结果写入 Supabase，失败不影响用户看到结果 */
async function saveHistory(row) {
  const sb = getSupabase();
  if (!sb) {
    return { saved: false, reason: '未配置 SUPABASE_URL / SUPABASE_ANON_KEY' };
  }
  const { error } = await sb.from(TABLE).insert(row);
  if (error) {
    return { saved: false, reason: error.message };
  }
  return { saved: true };
}

module.exports = async (req, res) => {
  if (req.method !== 'POST') {
    res.statusCode = 405;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: '只支持 POST 请求' }));
    return;
  }

  const body = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : (req.body || {});
  const requirement = String(body.requirement || '').trim();
  const style = String(body.style || '').trim();
  const modelId = String(body.model || 'doubao').trim();

  if (!requirement) {
    res.statusCode = 400;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ error: '请先填写起名需求' }));
    return;
  }

  // 统一的 SSE 响应头
  res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
  res.setHeader('Cache-Control', 'no-cache, no-transform');
  res.setHeader('Connection', 'keep-alive');
  res.setHeader('X-Accel-Buffering', 'no');

  const send = (payload) => res.write(`data: ${JSON.stringify(payload)}\n\n`);

  const resolved = resolveModel(modelId);
  if (!resolved) {
    send({ type: 'error', message: `未知模型：${modelId}` });
    res.end();
    return;
  }
  if (resolved.missingEnv) {
    send({ type: 'error', message: `模型「${modelId}」缺少密钥，请在 .env 里配置 ${resolved.missingEnv}` });
    res.end();
    return;
  }

  const { cfg, apiKey } = resolved;
  const url = `${cfg.baseURL}/chat/completions`;

  let upstream;
  try {
    upstream = await fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${apiKey}`
      },
      body: JSON.stringify({
        model: cfg.model,
        messages: buildMessages(requirement, style),
        stream: true,
        temperature: 0.8,
        // 模型私有参数（如豆包的 thinking 开关），没有就展开为空
        ...(cfg.extraBody || {})
      })
    });
  } catch (err) {
    send({ type: 'error', message: `请求 ${cfg.label} 失败：${err.message}` });
    res.end();
    return;
  }

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => '');
    send({
      type: 'error',
      message: `${cfg.label} 返回 ${upstream.status}：${detail.slice(0, 300)}`
    });
    res.end();
    return;
  }

  send({ type: 'start', model: modelId, label: cfg.label });

  const reader = upstream.body.getReader();
  const decoder = new TextDecoder('utf-8');
  let buffer = '';
  let fullText = '';

  while (true) {
    const { done, value } = await reader.read();
    if (done) {
      break;
    }
    buffer += decoder.decode(value, { stream: true });
    const lines = buffer.split('\n');
    buffer = lines.pop() || '';
    for (const line of lines) {
      const text = line.trim();
      if (!text.startsWith('data:')) {
        continue;
      }
      const data = text.slice(5).trim();
      if (!data || data === '[DONE]') {
        continue;
      }
      let json;
      try {
        json = JSON.parse(data);
      } catch (e) {
        continue;
      }
      const delta = json.choices && json.choices[0] && json.choices[0].delta
        ? json.choices[0].delta.content || ''
        : '';
      if (delta) {
        fullText += delta;
        send({ type: 'delta', content: delta });
      }
    }
  }

  let save = { saved: false, reason: '未生成内容' };
  if (fullText.trim()) {
    const row = {
      user_requirement: style ? `${requirement}（${style}）` : requirement,
      name_result: fullText.trim(),
      model_name: cfg.label
    };
    save = await saveHistory(row);
  }

  send({ type: 'done', saved: save.saved, reason: save.reason || '', model: modelId });
  res.end();
};
